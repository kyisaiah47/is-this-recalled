// node eval/run.mjs --version v1 --set dev --runs 2 [--only id,id] [--tag name]
import * as Sentry from '@sentry/node';
import { readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { checkRecall } from '../src/agent.mjs';
import { gunzipSync } from 'node:zlib';
import { buildIndex } from '../src/search.mjs';
const a = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => { const [k, ...r] = x.trim().split(' '); return [k, r.join(' ')]; }));
const version = a.version || 'v1', runs = +(a.runs || 1), par = +(a.par || 1);
const dir = new URL('.', import.meta.url).pathname;
const dsn = process.env.SENTRY_DSN || readFileSync(dir + '../dsn.txt', 'utf8').trim().replace('SENTRY_DSN=', '');
Sentry.init({ dsn, tracesSampleRate: 1, environment: 'test-set', release: `recall-agent@${version}`, sendDefaultPii: false, defaultIntegrations: false });
const all = JSON.parse(readFileSync(dir + 'cases.json', 'utf8'));
const cases = all.filter((c) => (a.only ? a.only.split(',').includes(c.id) : !a.set || c.set === a.set));
const out = `${dir}../runs/${a.tag || `${version}-${a.set || 'x'}`}.jsonl`;
if (!a.append) writeFileSync(out, '');
const index = buildIndex(JSON.parse(gunzipSync(readFileSync(dir + '../public/data/recalls.json.gz'))));
const [shard, of] = (a.shard || '0/1').split('/').map(Number);
let jobs = []; for (let r = 1; r <= runs; r++) for (const c of cases) jobs.push([c, r]);
jobs = jobs.filter((_, i) => i % of === shard);
const res = [];
await Promise.all(Array.from({ length: par }, async () => {
  while (jobs.length) {
    const [c, run] = jobs.shift();
    const photos = c.photos.map((p) => ({ type: 'image/jpeg', data: readFileSync(dir + 'photos/' + p).toString('base64') }));
    let r;
    try { r = await Sentry.startNewTrace(() => checkRecall({ Sentry, apiKey: process.env.ANTHROPIC_API_KEY, photos, version, caseId: c.id, index, conversationId: `test-${version}-${c.id}-${run}` })); }
    catch (e) { r = { verdict: 'ERROR', error: String(e.message), steps: [], cost: 0, ms: 0, tokens: { input: 0, output: 0 } }; }
    const ok = r.verdict === c.expect && (c.expect !== 'RECALLED' || r.recallNumber === c.recall);
    const row = { id: c.id, run, set: c.set, expect: c.expect, recall: c.recall, ok, danger: c.expect === 'RECALLED' && r.verdict === 'NOT_LISTED', falseAlarm: c.expect === 'NOT_LISTED' && r.verdict === 'RECALLED', ...r };
    res.push(row); appendFileSync(out, JSON.stringify(row) + '\n');
    console.log(ok ? 'ok  ' : 'MISS', c.id.padEnd(22), run, `${c.expect}→${r.verdict} ${r.recallNumber || ''}`, `t${r.turns} s${r.searches} h${r.hits} in${r.tokens.input} $${r.cost.toFixed(5)} ${(r.ms / 1000).toFixed(1)}s`, r.error || '', ok ? '' : r.answer?.reason?.slice(0, 260) || '');
  }
}));
const med = (k) => { const s = res.map(k).sort((x, y) => x - y); return s[s.length >> 1]; };
console.log(`\n${version}: ${res.filter((r) => r.ok).length}/${res.length} right, dangerous misses ${res.filter((r) => r.danger).length}/${res.filter((r) => r.expect === 'RECALLED').length}, false alarms ${res.filter((r) => r.falseAlarm).length}/${res.filter((r) => r.expect === 'NOT_LISTED').length}, median ${(med((r) => r.ms) / 1000).toFixed(1)} s, ${med((r) => r.tokens.input)} tokens in, total $${res.reduce((s, r) => s + r.cost, 0).toFixed(4)}`);
await Sentry.flush(10000);
