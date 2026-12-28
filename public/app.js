const $ = (s) => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WORD = { RECALLED: 'Recalled', NOT_LISTED: 'Not listed', NEED_MORE: 'Show me more', NO_ANSWER: 'No answer' };
const TICK = { RECALLED: '!', NOT_LISTED: '–', NEED_MORE: '?' };
const sec = (ms) => (ms < 5 ? "" : (ms < 995 ? (ms / 1000).toFixed(2) : (ms / 1000).toFixed(1)) + " s"); // the live server cannot time work that needs no network
const num = (n) => Number(n).toLocaleString('en-US');
let items = [], now = null, run = 0, status = {}, score = { you: 0, agent: 0, of: 0 }, mine = null, roll = 0;

// ---------- the receipt: one line for each span in the trace ----------
function lineFor(s, i, all) {
  if (s.kind === 'model') {
    const name = s.turn === 1 ? 'READ THE PHOTO' : s.calls?.includes('submit_verdict') ? 'DECIDE' : 'READ RESULTS';
    return `<div class="l"><b>${name}</b><span>${sec(s.ms)}</span></div><div class="d"><span>Claude Haiku 5.5</span><span>${num(s.input + s.output)} tokens</span></div>`;
  }
  if (s.name === 'submit_verdict') return s.error ? `<div class="l"><b>ANSWER SENT BACK</b><span>${sec(s.ms)}</span></div><div class="d"><span>${esc(s.error)}</span></div>` : '';
  const a = s.args || {};
  const [name, what] = s.name === 'search_recalls' ? ['SEARCH', Object.values(a).join(', ')]
    : s.name === 'get_recall' ? ['OPEN RECALL', a.recall_number]
    : s.name === 'check_code' ? ['CHECK CODE', s.note || `${a.code} in ${a.first} to ${a.last}?`] : [s.name.toUpperCase(), ''];
  const right = s.error ? 'error' : s.name === 'check_code' ? '' : s.hits === 0 ? '0 records, “OK”' : `${num(s.hits)} ${s.hits === 1 ? 'record' : 'records'}`;
  const zero = s.error || (s.hits === 0 && s.name !== 'check_code');
  return `<div class="${zero ? 'zero' : ''}"><div class="l"><b>${name}</b><span>${sec(s.ms)}</span></div><div class="d"><span>${esc(what)}</span><span class="n">${right}</span></div>${s.error ? `<div class="d"><span>${esc(s.error)}</span></div>` : ''}</div>`;
}
function bars(id) { // the barcode is drawn from the trace id itself
  let x = 0, out = '';
  for (const c of id) { const n = parseInt(c, 16), w = 1 + (n & 3), g = 1 + (n >> 2); out += `<rect x="${x}" width="${w}" height="46"/>`; x += w + g; }
  return `<svg viewBox="0 0 ${x} 46" preserveAspectRatio="none" aria-hidden="true">${out}</svg>`;
}
const li = (html, cls = '') => { if (!html) return; const e = document.createElement('li'); e.className = cls; e.innerHTML = html; $('#receipt .wait')?.remove(); $('#receipt').append(e); return e; };
const waiting = () => li('', 'wait') || $('#receipt').insertAdjacentHTML('beforeend', '<li class="wait"></li>');
function head(version, sub) { $('#receipt').innerHTML = ''; li('IS THIS THING RECALLED?', 'top'); li(`Agent version ${version.slice(1)}<br>${sub}`, 'sub'); }
function foot(r, verdict) {
  li(`<div class="l"><span>TOTAL</span><span>${sec(r.ms)}</span></div><div class="d"><span>${num(r.tokens.input + r.tokens.output)} tokens</span><span>$${r.cost.toFixed(4)}</span></div>`, 'tot');
  li(`<span>${WORD[verdict].toUpperCase()}</span>`, `stamp ${verdict}`);
  li(`${bars(r.traceId)}Sentry trace ${r.traceId.slice(0, 8)}…`, 'code');
}
const nap = (ms) => new Promise((ok) => setTimeout(ok, still ? 0 : ms));
async function replay(r, version, my) {
  const speed = version === 'v1' ? 3 : 1;
  head(version, `Recorded run, Dec 27${speed > 1 && !still ? `<br>Played at ${speed}× speed` : ''}`);
  let at = 0;
  for (const s of r.steps) {
    waiting(); await nap(Math.max(60, (s.at - at) / speed)); if (my !== run) return false;
    at = s.at; if (li(lineFor(s))) play(s.hits === 0 ? 'empty' : 'ok');
  }
  $('#receipt .wait')?.remove(); foot(r, r.verdict); play('done', .09); return true;
}
// ---------- sound: files made with Codex Sound, one for each printed line and one when the receipt is done ----------
const SND = { ok: [1, 2, 3], empty: [1, 2, 3], done: [1, 2] }, raw = {}, buf = {}, turn = {};
let ac, last = -1;
for (const [k, l] of Object.entries(SND)) raw[k] = l.map((n) => fetch(`s/${k}-${n}.wav`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
const wake = () => { try {
  if (!ac) { ac = new AudioContext(); for (const k in raw) { buf[k] = []; raw[k].forEach(async (p, i) => { try { buf[k][i] = await ac.decodeAudioData(await p); } catch {} }); } }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
} catch {} };
function play(k, wait = 0) {
  if (!ac || (k !== 'done' && ac.currentTime - last < .04)) return; // with reduced motion all lines print at once: one sound, not a pile
  const n = turn[k] = ((turn[k] ?? -1) + 1) % SND[k].length, b = buf[k]?.[n]; if (!b) return;
  const o = ac.createBufferSource(); o.buffer = b; o.connect(ac.destination); o.start(ac.currentTime + wait); last = ac.currentTime;
}

// ---------- the plate and the questions ----------
function show(srcs) { $('#photos').className = 'photos' + (srcs.length > 1 ? ' two' : ''); $('#photos').innerHTML = srcs.map((s) => `<img src="${s}" alt="">`).join('');
  const f = $('#photos img'); f.onload = () => $('#photos').classList.toggle('tall', srcs.length > 1 && f.naturalWidth > f.naturalHeight * 1.2); }
const scan = (on) => $('#plate').classList.toggle('scan', on);
function move() { roll -= 122; $('.belt').style.setProperty('--roll', roll + 'px'); }
const resetFace = () => { $('#vers').innerHTML = '<p>One line for every step in the Sentry trace</p>'; };
const press = (el) => document.querySelectorAll('.item').forEach((b) => b.setAttribute('aria-pressed', b === el));

function pick(it, quiet) {
  now = it; mine = null; run++; scan(false); press(document.querySelector(`[data-id="${it.id}"]`)); move();
  show(it.photos.map((p) => 'items/' + p)); resetFace();
  head('v7', 'Waiting for your guess'); waiting();
  $('#ask').innerHTML = `<h2>${esc(it.name)}. What’s your guess?</h2><div class="opts">
    <button class="key" data-g="RECALLED">Recalled</button><button class="key" data-g="NOT_LISTED">Not on the recall list</button><button class="key" data-g="NEED_MORE">Can’t tell from this photo</button></div>${it.drawn ? '<p class="note">The official photo has no readable label, so I drew this one from the numbers in the notice.</p>' : ''}`;
  $('#ask').querySelectorAll('[data-g]').forEach((b) => b.onclick = () => guess(it, b.dataset.g));
  if (!quiet && innerWidth <= 940) $('#plate').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
}
async function guess(it, g) {
  wake(); const my = ++run, r = it.runs.v7; scan(true);
  $('#ask').innerHTML = `<h2>You said “${g === 'NEED_MORE' ? 'can’t tell' : WORD[g].toLowerCase()}”. The agent is checking.</h2><p>Each line on the receipt is one step from its Sentry trace, at the speed it really ran.</p>`;
  if (innerWidth <= 940) $('.print').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
  if (!await replay(r, 'v7', my)) return;
  scan(false);
  if (!it.done) { it.done = true; score.of++; if (g === it.expect) score.you++; if (r.verdict === it.expect) score.agent++;
    document.querySelector(`[data-id="${it.id}"]`).insertAdjacentHTML('beforeend', `<span class="tick ${r.verdict}">${TICK[r.verdict]}</span>`); }
  result(r, it.record, `${g === it.expect ? 'You got it.' : 'Not this time.'} Score: you ${score.you}, agent ${score.agent}, out of ${score.of}.`, it);
  versions(it);
}
const remedy = (t) => { // the notice's own words: the first sentences up front, the rest one tap away
  const parts = String(t || '').split(/(?<=[a-z)]\.)\s+(?=[A-Z])/); let head = parts.shift() || '';
  while (parts.length && head.length + parts[0].length < 230) head += ' ' + parts.shift();
  return `<p>${esc(head)}</p>` + (parts.length ? `<details><summary>Rest of the instructions</summary><p>${esc(parts.join(' '))}</p></details>` : '');
};
const label = { RECALLED: 'What the recall notice says to do', NEED_MORE: 'The recall it might be' };
function result(r, rec, line, it) {
  const v = r.verdict, a = r.answer || {};
  const next = it && items[(items.indexOf(it) + 1) % items.length];
  $('#ask').innerHTML = `<div class="verdict ${v}">${WORD[v]}</div>${line ? `<p class="you">${line}</p>` : ''}
    ${a.codes_read ? `<p><b>It read:</b> ${esc(a.codes_read)}</p>` : ''}
    ${rec && label[v] ? `<div class="do"><b>${label[v]}</b>${v === 'RECALLED' ? remedy(rec.r || rec.o) : `<p>${esc(rec.t)}</p>`}<p><a href="${esc(rec.u)}" target="_blank" rel="noopener">Official notice, ${esc(rec.d)}</a></p></div>`
      : v === 'NOT_LISTED' ? '<div class="do"><b>This is not a “safe” sign</b><p>It found no recall for what it could read. Check the notice yourself at <a href="https://www.cpsc.gov/Recalls" target="_blank" rel="noopener">cpsc.gov/Recalls</a>.</p></div>' : ''}
    ${v === 'NEED_MORE' ? `<div class="do"><b>What it still needs</b><p>${esc(a.next_photo || a.reason || 'A clear photo of the label.')}</p></div>` : `<div class="do"><details><summary>Why it said that</summary><p>${esc(a.reason || 'The agent stopped without an answer.')}</p></details></div>`}
    <div class="row">${it ? `<button class="key go" id="next">Next: ${esc(next.name.toLowerCase())}</button>` : v === 'NEED_MORE' && mine.photos.length < 3 ? '<button class="key go" id="more">Add another photo</button>' : '<button class="key go" id="again">Check another thing</button>'}</div>`;
  if ($('#next')) $('#next').onclick = () => pick(next);
  if ($('#more')) $('#more').onclick = () => choose(true);
  if ($('#again')) $('#again').onclick = () => choose(false);
  if (innerWidth <= 940) $('#ask').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
}
function versions(it, on = 'v7') {
  const box = $('#vers');
  box.innerHTML = ['v1', 'v7'].map((v) => `<button data-v="${v}" aria-pressed="${v === on}">${v === 'v1' ? 'Version 1' : 'Version 7'}<small>${WORD[it.runs[v].verdict]}, ${it.runs[v].verdict === it.expect ? 'right' : 'wrong'}</small></button>`).join('');
  box.querySelectorAll('button').forEach((b) => b.onclick = async () => {
    const v = b.dataset.v, my = ++run, r = it.runs[v]; versions(it, v); scan(true);
    if (innerWidth <= 940) $('.print').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!await replay(r, v, my)) return; scan(false);
    if (v === 'v1') {
      const z = r.steps.filter((s) => s.name === 'search_recalls'), n = z.filter((s) => s.hits === 0).length, k = r.right.filter(Boolean).length;
      result(r, null, `Version 1, same photo: ${k === 2 ? 'right in both test runs' : k ? 'wrong in one of two test runs, and this is the wrong one' : 'wrong in both test runs'}. ${n} of ${z.length} searches found nothing, and every one reported OK.`, it);
    } else result(r, it.record, '', it);
  });
}

// ---------- a visitor's own photo, checked live ----------
const pic = '<svg viewBox="0 0 48 40" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"><path d="M3 10h10l4-7h14l4 7h10v27H3z"/><circle cx="24" cy="23" r="8"/></svg>';
function choose(more) { if (!more) mine = null; $('#file').value = ''; $('#file').click(); }
$('#file').onchange = async () => {
  const f = $('#file').files[0]; if (!f) return; wake();
  try { const p = await shrink(f); mine ||= { photos: [], conversation: crypto.randomUUID() }; mine.photos.push(p); live(); }
  catch { $('#ask').innerHTML = '<h2>That file would not open.</h2><p>Try a JPEG or PNG photo.</p>'; }
};
async function shrink(file) { // redrawing the photo also drops its location and camera details
  const bmp = await createImageBitmap(file), c = document.createElement('canvas');
  for (let side = 1568, q = .86; ; side *= .82, q -= .04) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height)); c.width = bmp.width * k; c.height = bmp.height * k;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/jpeg', q).split(',')[1]; if (d.length < 1_500_000) return d;
  }
}
async function live() {
  now = null; const my = ++run; press($('.mine')); move(); resetFace(); show(mine.photos.map((d) => 'data:image/jpeg;base64,' + d)); scan(true);
  head('v7', 'Live check'); waiting();
  $('#ask').innerHTML = '<h2>Checking your photo now.</h2><p>This usually takes 4 to 8 seconds. Each line on the receipt is one step in the agent’s Sentry trace.</p>';
  if (innerWidth <= 940) $('.print').scrollIntoView({ behavior: 'smooth', block: 'start' });
  const stop = (h, p) => { if (my !== run) return; scan(false); $('#receipt .wait')?.remove(); $('#ask').innerHTML = `<h2>${h}</h2><p>${esc(p)}</p><div class="row"><button class="key go" id="again">Try a photo again</button></div>`; $('#again').onclick = () => choose(false); };
  let done = false;
  try {
    const res = await fetch('api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ photos: mine.photos.map((data) => ({ type: 'image/jpeg', data })), conversation: mine.conversation }) });
    if (!res.ok) { const e = await res.json().catch(() => ({})); return stop('No live check this time.', e.message || e.error || 'Try again in a moment.'); }
    const rd = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '';
    for (;;) {
      const { value, done: end } = await rd.read(); if (end) break; buf += value;
      for (let i; (i = buf.indexOf('\n\n')) >= 0; buf = buf.slice(i + 2)) {
        if (my !== run) { rd.cancel(); return; }
        const [, type, data] = buf.slice(0, i).match(/^event: (\w+)\ndata: (.*)$/s) || []; if (!type) continue; const d = JSON.parse(data);
        if (type === 'step') { if (li(lineFor(d))) play(d.hits === 0 ? 'empty' : 'ok'); waiting(); }
        if (type === 'failed') { done = true; stop('The check stopped early.', d.message); }
        if (type === 'done') { done = true; scan(false); $('#receipt .wait')?.remove(); foot(d, d.verdict); play('done', .09); result(d, d.record, `${d.left} live ${d.left === 1 ? 'check' : 'checks'} left for you today.`); }
      }
    }
  } catch {}
  if (!done) stop('The line went quiet.', 'The connection dropped before an answer arrived. Nothing was decided about your product.');
}

// ---------- what each version changed ----------
const V = [
  [68, 3, 'The official recall search', 'The traces were all green. 64% of the searches had found nothing.'],
  [65, 2, 'My own search over the same records', 'The score went down. The trace showed the text was cut off just before the model number.'],
  [62, 0, 'An exact code on the label wins', 'The right recall now comes first, but the agent asks for more photos too often.'],
  [68, 0, 'Show the text around the matching code', 'The part that matters is no longer cut off.'],
  [76, 0, 'A required recall number and a date code checker', 'In version 2 the agent had left the number out of 9 of 42 answers.'],
  [75, 0, 'The full record straight from the search', 'One trip fewer. Then 31 unseen products turned up 3 bad misses, and a false alarm from my own code checker.'],
  [72, 0, 'It refuses codes it does not understand', 'It asks for another photo more often. I took the lower score on purpose.'],
];
$('#stubs').innerHTML = V.map(([ok, bad, t, d], i) => `<li><div class="v">V${i + 1}</div><div><b>${t}</b>${d}</div><div><div class="bar"><i style="width:${ok / 78 * 100}%"></i><span>${ok} of 78 right</span></div><div class="bad ${bad ? 'some' : ''}">${bad ? `${bad} times it called a recalled product “not listed”` : 'Never called a recalled product “not listed”'}</div></div></li>`).join('');

items = await (await fetch('samples.json')).json();
$('#rail').innerHTML = `<button class="item mine">${pic}Check my own thing</button>` + items.map((it) => `<button class="item" data-id="${it.id}"><img src="items/${it.photos[0]}" alt="" loading="lazy">${esc(it.name)}</button>`).join('');
$('.mine').onclick = () => choose(false);
$('#rail').querySelectorAll('[data-id]').forEach((b) => b.onclick = () => { wake(); pick(items.find((i) => i.id === b.dataset.id)); });
pick(items[0], true);
fetch('api/status').then((r) => r.json()).then((s) => { status = s; if (s.records) { $('#count').textContent = num(s.records); $('#fresh').textContent = `2000 to ${new Date(s.newest + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`; } }).catch(() => {});
