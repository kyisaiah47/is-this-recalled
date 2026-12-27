// One Durable Object holds the recall records in memory, keeps the spending limits and runs the agent.
import * as Sentry from '@sentry/cloudflare';
import { DurableObject } from 'cloudflare:workers';
import { checkRecall } from '../src/agent.mjs';
import { buildIndex, byNumber } from '../src/search.mjs';
import { compact } from '../src/records.mjs';

const day = () => new Date().toISOString().slice(0, 10);
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const HOLD = 0.02; // set aside before a check starts, so checks that run together cannot pass the daily limit

export class TillBase extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS spend (day TEXT PRIMARY KEY, usd REAL NOT NULL, checks INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS visitor (day TEXT, who TEXT, checks INTEGER NOT NULL, PRIMARY KEY (day, who))');
    this.running = 0;
  }

  async records() {
    this.loading ??= (async () => {
      const r = await this.env.ASSETS.fetch('https://assets/data/recalls.json.gz');
      if (!r.ok) throw new Error('The recall records did not load.');
      // The file has one record on each line, so it is read line by line and never held in memory whole.
      const index = [], rd = r.body.pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream()).getReader();
      let rest = '';
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        const lines = (rest + value).split('\n'); rest = lines.pop();
        index.push(...buildIndex(lines.filter((l) => l.startsWith('{')).map((l) => JSON.parse(l.replace(/,$/, '')))));
      }
      this.newest = index.reduce((a, x) => (x.d > a ? x.d : a), '');
      this.index = index;
      this.count = index.length;
    })().catch((e) => { this.loading = null; throw e; });
    await this.loading;
    if (this.freshOn !== day()) { this.freshOn = day(); await this.addNew().catch(() => {}); }
    return this.index;
  }

  // Once a day, add the recalls that were published after the bundled file was made.
  async addNew() {
    const r = await fetch(`https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=${this.newest}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return;
    const have = new Set(this.index.map((x) => x.n)), add = (await r.json()).filter((x) => x.RecallNumber && !have.has(x.RecallNumber)).map(compact);
    this.index.push(...buildIndex(add));
    this.count += add.length;
    for (const x of add) if (x.d > this.newest) this.newest = x.d;
  }

  spent() { return this.sql.exec('SELECT usd, checks FROM spend WHERE day = ?', day()).toArray()[0] || { usd: 0, checks: 0 }; }
  add(usd, checks) { this.sql.exec('INSERT INTO spend VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET usd = usd + excluded.usd, checks = checks + excluded.checks', day(), usd, checks); }

  async who(ip) {
    // The address itself is never kept, only a scrambled form that changes every day.
    let salt = await this.ctx.storage.get('salt');
    if (!salt) { salt = crypto.randomUUID(); await this.ctx.storage.put('salt', salt); }
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + day() + ip));
    return [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  open() { return this.env.LIVE === 'on' && !!this.env.ANTHROPIC_API_KEY && this.spent().usd + HOLD <= +this.env.DAY_USD; }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/status') { await this.records(); return json({ live: this.open(), records: this.count, newest: this.newest, perVisitor: +this.env.VISITOR_CHECKS, checksToday: this.spent().checks }); }
    if (path !== '/check') return json({ error: 'Not found.' }, 404);
    let body;
    try { body = await request.json(); } catch { return json({ error: 'That did not arrive in one piece. Try again.' }, 400); }
    const photos = Array.isArray(body.photos) ? body.photos.slice(0, 3) : [];
    if (!photos.length || !photos.every((p) => p && p.type === 'image/jpeg' && typeof p.data === 'string' && p.data.length < 1_600_000 && /^\/9j\/[A-Za-z0-9+/=]+$/.test(p.data))) return json({ error: 'Send one to three JPEG photos.' }, 400);
    if (!this.open()) return json({ error: 'closed', message: 'Live checks have used up today’s budget. The recorded ones still work, and live checks open again at midnight UTC.' }, 429);
    if (this.running >= 8) return json({ error: 'busy', message: 'The queue is long right now. Try again in half a minute.' }, 429);
    this.sql.exec('DELETE FROM visitor WHERE day <> ?', day());
    const who = await this.who(request.headers.get('x-visitor') || '');
    const used = this.sql.exec('SELECT checks FROM visitor WHERE day = ? AND who = ?', day(), who).toArray()[0]?.checks || 0;
    if (used >= +this.env.VISITOR_CHECKS) return json({ error: 'visitor', message: `That was your ${this.env.VISITOR_CHECKS} live checks for today. Thank you for trying it.` }, 429);
    this.sql.exec('INSERT INTO visitor VALUES (?, ?, 1) ON CONFLICT(day, who) DO UPDATE SET checks = checks + 1', day(), who);
    this.add(HOLD, 1);

    // A second photo of the same product carries the same conversation id, so Sentry shows both checks as one conversation.
    const conversationId = /^[0-9a-f-]{36}$/.test(body.conversation || '') ? body.conversation : crypto.randomUUID();
    const { readable, writable } = new TransformStream();
    const w = writable.getWriter(), enc = new TextEncoder();
    const send = (type, data) => w.write(enc.encode(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)).catch(() => {});
    this.running++;
    let cost = 0;
    const job = (async () => {
      try {
        send('start', { conversation: conversationId });
        const index = await this.records();
        const r = await Sentry.startNewTrace(() => checkRecall({
          Sentry, apiKey: this.env.ANTHROPIC_API_KEY, photos, version: this.env.AGENT_VERSION, caseId: 'visitor', conversationId, index,
          onStep: (s) => { cost += s.cost || 0; send('step', s); },
        }));
        cost = r.cost;
        const rec = r.answer?.recall_number ? byNumber(index, r.answer.recall_number) : null;
        send('done', { ...r, steps: undefined, conversation: conversationId, record: rec && { n: rec.n, d: rec.d, t: rec.t, r: rec.r, h: rec.h, c: rec.c, u: rec.u, o: rec.o }, left: +this.env.VISITOR_CHECKS - used - 1 });
      } catch (e) {
        Sentry.captureException(e);
        send('failed', { message: 'The check stopped before it had an answer. Nothing was decided about your product. Try again.' });
      } finally {
        this.running--;
        this.add(cost - HOLD, 0);
        await w.close().catch(() => {});
        await Sentry.flush(3000);
      }
    })();
    this.ctx.waitUntil(job);
    return new Response(readable, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
  }
}
