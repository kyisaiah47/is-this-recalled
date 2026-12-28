// You against the AI: the rounds, the race, the points, and everything written on the screen. The 3D scene is in stage.js.
import { $, still, esc, num, sec, play, wake, muted, setMute, shrink, liveCheck, remedy } from './core.js';
import { ROUNDS } from './rounds.js';
import { createStage } from './stage.js';

const SAY = { RECALLED: 'Recalled', NOT_LISTED: 'Not on the list', NEED_MORE: 'Can’t tell', NO_ANSWER: 'No answer' };
const COLOR = { RECALLED: '#C9281A', NOT_LISTED: '#2C4A86', NEED_MORE: '#8A5200', NO_ANSWER: '#1B1A17' };
const root = $('#game'), hold = $('#hold'), tell = $('#tell'), loupe = $('#loupe'), act = $('#act');
const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
const q = new URLSearchParams(location.search);
let stage, items, order, at = 0, shift = 0, me, ai, log = [], phase = 'cover', run = 0, sealed = false, turned = false, zoomed = false, mine = null, rush = null;
const setPhase = (p) => { phase = p; root.dataset.phase = p; lock(); };
const lock = () => { const on = ['deal', 'ready', 'play', 'told'].includes(phase) && root.offsetHeight <= innerHeight + 1; if (on && !document.documentElement.classList.contains('round')) scrollTo(0, 0); document.documentElement.classList.toggle('round', on); }; // the page holds still during a round
const now = () => items[order[at].id];
const slowOf = (r) => (shift === 0 ? r.slow : shift === 1 ? 3 : 2);
const speedWord = (n) => (n === 1 ? 'its real speed' : `1/${n} speed`);

// ---------- the paper: a picture the 3D printer feeds out, newest line at the slot ----------
const pc = document.createElement('canvas'), px = pc.getContext('2d'); pc.width = 640; pc.height = 1900;
let lines = [], stops = [];
const clean = () => { lines = []; $('#spoken').innerHTML = ''; stage.tear(); };
function wrap(text, width) { const out = []; let l = '';
  for (let w of String(text).split(' ')) { while (px.measureText(w).width > width) { let n = w.length; while (px.measureText(w.slice(0, n)).width > width) n--; if (l) { out.push(l); l = ''; } out.push(w.slice(0, n)); w = w.slice(n); }
    if (l && px.measureText(l + ' ' + w).width > width) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; }
  if (l) out.push(l); return out; }
function drawPaper() {
  const w = $('#slip').getBoundingClientRect().width || 320, f = Math.min(56, Math.max(29, 14.5 * 640 / w)), small = Math.min(48, Math.max(26, 13 * 640 / w)), pad = 36; let y = 40; stops = []; // where a whole line ends, so the paper can stop there
  px.fillStyle = '#FFFEFA'; px.fillRect(0, 0, 640, pc.height); px.textBaseline = 'top';
  for (const e of [...lines].reverse()) {
    if (y > pc.height - 260) break;
    if (e.stamp) { const s = f * 2.1; px.save(); px.font = `900 ${s}px Archivo`; px.fontStretch = 'condensed'; const t = SAY[e.stamp].toUpperCase(), k = Math.min(1, 470 / px.measureText(t).width);
      px.translate(320, y + s * .9 + (e.by ? small : 0)); if (e.by) { px.save(); px.font = `800 ${small}px Martian`; px.fillStyle = '#1B1A17'; px.textAlign = 'center'; px.fillText(e.by, 0, -s * .9 - small * .9); px.restore(); }
      px.rotate(-.06); px.scale(k, k); px.textAlign = 'center'; px.textBaseline = 'middle'; px.fillStyle = px.strokeStyle = COLOR[e.stamp]; px.lineWidth = 7; const tw = px.measureText(t).width;
      px.beginPath(); px.roundRect(-tw / 2 - 26, -s * .66, tw + 52, s * 1.28, 14); px.stroke(); px.fillText(t, 0, s * .04); px.restore(); y += s * 1.9 + (e.by ? small * 1.3 : 0); stops.push(y - s * .2); continue; }
    if (e.mark) { const k = Math.min(50, Math.max(30, 13 * 640 / w)); let q = k; do px.font = `750 ${q}px Archivo`; while (px.measureText(`${e.l}  ${e.mark}`).width > 568 && --q > 20); // one line for each product
      if (e.zero) { px.fillStyle = '#FFD9D3'; px.fillRect(14, y - k * .16, 612, k * 1.24); } px.fillStyle = e.zero ? '#A81608' : '#1B1A17'; px.fillText(e.l, pad, y); px.textAlign = 'right'; px.fillText(e.mark, 640 - pad, y); px.textAlign = 'left'; y += k * 1.3; stops.push(y); continue; }
    if (e.code) { let x = 0; const all = [...e.code].map((c) => { const n = parseInt(c, 16); return [1 + (n & 3), 1 + (n >> 2)]; }), k = 540 / all.reduce((a, b) => a + b[0] + b[1], 0);
      px.fillStyle = '#1B1A17'; for (const [a, b] of all) { px.fillRect(50 + x * k, y, a * k, 70); x += a + b; } px.font = `500 ${small}px Martian`; px.textAlign = 'center'; px.fillText(`Trace ${e.code.slice(0, 8)}`, 320, y + 84); px.textAlign = 'left'; y += 100 + small * 1.5; stops.push(y); continue; }
    px.font = `800 ${f}px Martian`; const lw = px.measureText(e.l).width; px.font = `500 ${small}px Martian`; const tight = e.r && lw + px.measureText(e.r).width > 640 - pad * 2 - 20;
    const sub = [...(tight ? [e.r] : []), ...(e.sub ? wrap(e.sub, 640 - pad * 2) : [])], h = f * 1.35 + sub.length * small * 1.32 + 22;
    if (e.zero) { px.fillStyle = '#FFD9D3'; px.beginPath(); px.roundRect(14, y - 10, 612, h, 12); px.fill(); }
    px.fillStyle = '#1B1A17'; px.font = `800 ${f}px Martian`; px.textAlign = e.mid ? 'center' : 'left'; px.fillText(e.l, e.mid ? 320 : pad, y);
    if (e.r && !tight) { px.textAlign = 'right'; px.font = `500 ${small}px Martian`; px.fillText(e.r, 640 - pad, y + (f - small) * .7); }
    px.font = `500 ${small}px Martian`; px.textAlign = e.mid ? 'center' : 'left'; px.fillStyle = e.zero ? '#A81608' : '#1B1A17';
    sub.forEach((t, i) => px.fillText(t, e.mid ? 320 : pad, y + f * 1.32 + i * small * 1.32)); px.textAlign = 'left'; if (sub.length > 2) sub.forEach((t, i) => stops.push(y + f * 1.32 + (i + 1) * small * 1.32)); y += h + 10; stops.push(y - 14);
  }
  return Math.min(pc.height, y + 50);
}
const feed = () => { const n = drawPaper(); stage.paper(pc, phase === 'end' && root.offsetHeight > root.offsetWidth ? 0 : n, undefined, stops); }; // on upright phones the final card covers the paper, so none shows
function print(e, cue) {
  if (!e) return; lines.push(e); feed(); if (cue) play(cue);
  const li = document.createElement('li'); li.textContent = e.stamp ? `${e.by || ''} ${SAY[e.stamp]}` : e.code ? `Sentry trace ${e.code.slice(0, 8)}` : [e.l, e.sub, e.r, e.mark].filter(Boolean).join('. '); $('#spoken').append(li);
}
function lineFor(s, open) { // one line for each span in the trace. Until you stamp, a checked code prints as the question, never as its answer.
  if (s.kind === 'model') return { l: s.turn === 1 ? 'READ THE PHOTO' : s.calls?.includes('submit_verdict') ? 'DECIDE' : 'READ RESULTS', r: sec(s.ms) };
  if (s.name === 'submit_verdict') return s.error ? { l: 'ANSWER SENT BACK', r: sec(s.ms), sub: s.error } : null;
  const a = s.args || {}, zero = s.error || (s.hits === 0 && s.name !== 'check_code');
  if (s.name === 'check_code') return { l: 'CHECK CODE', r: sec(s.ms), sub: open && s.note ? s.note : `Is ${a.code} in ${a.first} to ${a.last}?` };
  const n = s.error ? 'error: ' + s.error : s.hits === 0 ? '0 records, “OK”' : `${num(s.hits)} ${s.hits === 1 ? 'record' : 'records'}`;
  return s.name === 'search_recalls' ? { l: 'SEARCH', r: sec(s.ms), sub: `${Object.values(a).join(', ')}: ${n}`, zero } : { l: 'OPEN RECALL', r: sec(s.ms), sub: String(a.recall_number ?? ''), zero };
}
async function replay(r, slow, my, open) { // slow above 1 plays slower than it ran, below 1 faster
  let t = 0; const wait = (ms) => Promise.race([nap(ms), new Promise((ok) => { rush = ok; })]);
  for (const s of r.steps) {
    const ms = Math.max(60, (s.at - t) * slow); await (rushed ? nap(110) : wait(ms)); if (my !== run) return false;
    t = s.at; print(lineFor(s, open), s.hits === 0 ? 'empty' : 'ok');
  }
  return true;
}
let rushed = false;
function inked(k) { // the word the rubber stamp leaves on the card
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 640; c.height = 320; g.font = '900 150px Archivo'; g.fontStretch = 'condensed'; const t = SAY[k].toUpperCase(), w = g.measureText(t).width, z = Math.min(1, 500 / w);
  g.translate(320, 160); g.scale(z, z); g.fillStyle = g.strokeStyle = COLOR[k]; g.lineWidth = 13 / z; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 8); g.beginPath(); g.roundRect(-w / 2 - 44 / z, -95 / z, w + 88 / z, 190 / z, 26 / z); g.stroke();
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.globalAlpha = .25 + (i * 37 % 50) / 100; g.beginPath(); g.arc(((i * 7919) % 640 - 320) / z, ((i * 5227) % 320 - 160) / z, (1 + (i * 31 % 5)) / z, 0, 7); g.fill(); } // worn ink
  return c;
}

// ---------- where things sit ----------
function layout(ease = 0) {
  const o = root.getBoundingClientRect(), b = (e) => { const r = e.getBoundingClientRect(); return { x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height }; };
  const card = () => { const r = b(tell), w = tell.offsetWidth, t = tell.offsetHeight; return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - t) / 2, w }; }; // its final place, also while it still grows in
  stage.resize(); const h = b(hold), s = b($('#slip')); if (h.w > 40 && s.w > 40) { const cap = b($('#cap')), st = b($('#stamps')), under = b(act).y - 12; // on upright phones the caption has its own line above the stamps
    const upright = o.height > o.width, sheet = phase === 'told' && upright ? card().y - 12 : 0, top = b($('#tally')).y + b($('#tally')).h + 12; // after the stamp the answer rises from below on phones, so the scene moves up
    if (sheet) { s.h = sheet - top; h.h = s.h * .86; h.y = s.y = top; } else if (upright && phase !== 'own') h.h = s.h = under - 10 - h.y; if (!upright && phase === 'told') { const x = card().x + card().w + 14; if (x > h.x) { const by = x - h.x + (o.height <= 480 ? 8 : 0); h.w -= by; h.x += by; } } // the product stays clear of the card
    if (!upright && phase === 'end' && o.height <= 480) s.h = o.height - s.y - 14; stage.frame({ ...h, paper: s, floor: phase === 'end' && !upright && o.height <= 480 ? o.height - 14 : sheet || under }, { ease }); }
}

// ---------- the score ----------
function tally(flash) {
  for (const [w, p] of [['you', me], ['ai', ai]]) { const e = $(`.who.${w}`); $('.pts', e).textContent = num(p.pts); $('.run', e).textContent = p.streak > 1 ? `${p.streak} in a row` : ''; if (flash) { e.classList.remove('up'); void e.offsetWidth; if (flash[w]) e.classList.add('up'); } }
  $('.pips').innerHTML = order.map((_, i) => { const l = log[i]; return `<li class="${l ? (l.ok ? (l.first ? 'first' : 'ok') : 'no') : i === at ? 'now' : ''}"><span class="srt">Round ${i + 1}${l ? (l.ok ? ', right' : ', wrong') : ''}</span></li>`; }).join('');
}
const bar = (ms) => { const b = $('.bar2 i'); b.style.transition = 'none'; b.style.width = '0'; void b.offsetWidth; if (ms) { b.style.transition = `width ${ms}ms linear`; b.style.width = '100%'; } };
const barFull = () => { const b = $('.bar2 i'); b.style.transition = 'width .3s'; b.style.width = '100%'; };
function points(p, ok, first) { if (!ok) { p.streak = 0; return 0; } p.streak++; p.best = Math.max(p.best, p.streak); const n = 100 + (first ? 100 : 0) + (p.streak - 1) * 20; p.pts += n; return n; }

// ---------- one round ----------
const doing = (html) => { act.innerHTML = html; };
async function round() {
  const my = ++run, r = order[at], it = now(); setPhase('deal'); sealed = rushed = turned = false; close(true); tell.hidden = true; doing(''); bar(0); side = 0;
  // the notice keeps its place on the page and is shown once you pick the product up
  $('#notice').className = 'notice wait'; $('#notice').innerHTML = `<h2>${esc(r.of)}</h2><p>${esc(r.quote)}</p><small>From official recall notice ${r.n}</small>`; $('#cap').innerHTML = '&nbsp;'; $('#query').innerHTML = `Is this ${r.name} <em>recalled?</em>${at === 0 && !shift ? `<small>The AI starts when you do. Its run was recorded and plays at ${speedWord(slowOf(r))}, so you can race it.</small>` : ''}`; clean(); tally(); layout();
  const line = order.slice(at + 1, at + 4).map((x) => x.model); stage.load(line[0] || r.model).catch(() => {});
  await stage.load(r.model); if (my !== run) return; const rolled = stage.deal(r.model); stage.queue?.(line); await rolled; if (my !== run) return;
  setPhase('ready'); doing('<button class="big" id="lift">Pick it up</button>'); $('#lift').onclick = lift; $('#lift').focus({ preventScroll: true });
}
async function lift() {
  if (phase !== 'ready') return; wake(); play('lift'); const my = run, r = order[at], it = now(), v = it.runs.v7, slow = slowOf(r); setPhase('play'); hint(); hold.focus({ preventScroll: true });
  $('#notice').classList.remove('wait');
  $('#cap').textContent = `Recorded run, Dec 27. Played at ${speedWord(slow)}.`;
  stage.scan(true); stage.pick().then(() => { if (my === run) stage.glint(true); }); bar(v.ms * slow);
  print({ l: 'AI, VERSION 7', sub: `Recorded run, Dec 27. Played at ${speedWord(slow)}`, mid: true });
  if (!await replay(v, slow, my, false)) return;
  stage.scan(false); barFull(); if (phase === 'play') { sealed = true; $('.who.ai').classList.add('sealed'); print({ l: 'ANSWER SEALED', sub: 'It opens when you stamp', mid: true }, 'done'); }
  sealedNow?.();
}
let sealedNow = null;
function hint() {
  if (phase !== 'play') return doing('');
  const l = stage.label(), sees = l && l.facing > .55;
  const mode = zoomed ? 'none' : sees ? 'zoom' : !l && turned ? 'photo' : 'turn'; if (act.dataset.mode === mode && act.firstChild) return; act.dataset.mode = mode;
  doing(mode === 'none' ? '' : mode === 'photo' ? '<button class="look" data-do="zoom">See the photo</button>' : mode === 'zoom' ? '<button class="look" data-do="zoom">Look closer</button>' : `<button class="look" data-do="turn">Turn it over${turned || at > 1 ? '' : '<small>or drag it</small>'}</button>`);
}
act.addEventListener('click', (e) => { const d = e.target.closest('[data-do]')?.dataset.do; if (d === 'zoom') open(); if (d === 'turn') spin(); });
const SIDES = ['back', 'bottom', 'front']; let side = 0;
async function spin() { // one press shows the next side, for people who cannot drag
  turned = true; const my = run; await stage.face(SIDES[side++ % 3]); if (my === run) { act.dataset.mode = ''; hint(); }
}

// ---------- looking closer: always the real photo ----------
async function open() {
  if (phase !== 'play' || zoomed) return; zoomed = true; doing(''); const my = run, it = now(), r = order[at]; await stage.zoom(true); if (my !== run || !zoomed || phase !== 'play') return;
  lens(it.photos.map((p, i) => ({ src: 'items/' + p, alt: r.alt[i] })), it.drawn ? 'Example label I made. The batch number is invented. The official photo has no readable one.' : 'Real photo, official notice. Tap to zoom.');
}
function lens(photos, note) {
  let i = photos.length - 1; loupe.hidden = false;
  const paint = () => {
    loupe.innerHTML = `<div class="glass"><img src="${photos[i].src}" alt="${esc(photos[i].alt)}" draggable="false"></div><div class="under"><span>${esc(note)}</span>${photos.length > 1 ? `<button data-l="flip">${mine ? 'Other photo' : i ? 'Whole product' : 'Label'}</button>` : ''}${mine ? '' : '<button data-l="close">Put it back</button>'}</div>`;
    const g = $('.glass', loupe), im = $('img', g); let k = 1, x = 0, y = 0, d = null, moved = 0;
    const put = () => { const mx = g.clientWidth * (k - 1) / 2, my = g.clientHeight * (k - 1) / 2; x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); im.style.transform = `translate(${x}px,${y}px) scale(${k})`; g.classList.toggle('in', k > 1); };
    const at = (e) => { const b = g.getBoundingClientRect(); return [e.clientX - b.x - b.width / 2, e.clientY - b.y - b.height / 2]; };
    const fit = () => { if (!im.naturalWidth || !im.isConnected) return; const w = loupe.clientWidth - (innerWidth < 760 ? 40 : 22), top = loupe.clientHeight - $('.under', loupe).offsetHeight - 26 - parseFloat(getComputedStyle(loupe).paddingTop), ar = im.naturalWidth / im.naturalHeight, h = Math.min(top, w / ar); g.style.height = h + 'px'; g.style.width = h * ar + 'px'; };
    im.onload = fit; fit(); // the frame hugs the photo
    g.onpointerdown = (e) => { d = [e.clientX - x, e.clientY - y]; moved = 0; g.setPointerCapture(e.pointerId); };
    g.onpointermove = (e) => { if (!d) return; moved += Math.abs(e.movementX) + Math.abs(e.movementY); if (k > 1) { x = e.clientX - d[0]; y = e.clientY - d[1]; put(); } };
    g.onpointerup = (e) => { d = null; if (moved > 8) return; const [a, b] = at(e); if (k > 1) k = 1; else { k = 2.2; x = -a * 1.2; y = -b * 1.2; } put(); };
    g.onwheel = (e) => { e.preventDefault(); const n = Math.max(1, Math.min(4, k * Math.exp(-e.deltaY / 300))), [a, b] = at(e); x = a - (a - x) * n / k; y = b - (b - y) * n / k; k = n; put(); };
  };
  paint(); loupe.onclick = (e) => { const l = e.target.dataset.l; if (l === 'flip') { i = i ? 0 : photos.length - 1; paint(); } if (l === 'close') close(); };
}
function close(quiet) { loupe.hidden = true; loupe.innerHTML = ''; if (zoomed) { zoomed = false; stage.zoom(false); if (!quiet) { act.dataset.mode = ''; hint(); hold.focus({ preventScroll: true }); } } }

// ---------- the stamp ----------
$('#stamps').onclick = (e) => { const k = e.target.closest('[data-k]')?.dataset.k; if (k) stampIt(k); };
async function stampIt(k) {
  if (phase !== 'play') return; wake(); const my = run, r = order[at], it = now(), v = it.runs.v7, first = !sealed; setPhase('stamped'); close(true); tell.hidden = true; doing(''); stage.glint(false);
  $(`[data-k="${k}"]`).classList.add('hit'); setTimeout(() => $(`[data-k="${k}"]`).classList.remove('hit'), 500);
  const down = stage.stamp(k, { on: 'tag', mark: inked(k), onhit: () => { play('stamp'); print({ stamp: k, by: 'YOU' }); } });
  if (first) { $('#cap').textContent = `You were first, with the AI at ${speedWord(slowOf(r))}. The rest prints fast.`; barFull(); const end = new Promise((ok) => { sealedNow = ok; }); rushed = true; rush?.(); await end; }
  sealedNow = null; await down; if (my !== run) return; await nap(still ? 0 : 750); if (my !== run) return;
  print({ stamp: v.verdict, by: 'AI, VERSION 7' }); print({ code: v.traceId }); $('.who.ai').classList.remove('sealed');
  const ok = k === it.expect, aok = v.verdict === it.expect, won = points(me, ok, first), awon = points(ai, aok, !first);
  log[at] = { ok, first, k, id: it.id }; tally({ you: won, ai: awon }); play(ok && first ? 'win' : ok ? 'done' : 'miss', .05); reveal(k, first, won, awon);
}
const mark = (k) => `<span class="mark ${k}">${SAY[k]}</span>`;
function notice(it, v, u) {
  const rec = it.record;
  return rec && v === 'RECALLED' ? `<div>${remedy(rec.r || rec.o)}<p><a href="${esc(rec.u)}" target="_blank" rel="noopener">Official notice, ${esc(rec.d)}</a></p></div>`
    : rec ? `<p><a href="${esc(rec.u)}" target="_blank" rel="noopener">The recall it might be, ${esc(rec.d)}</a></p>`
    : v !== 'NOT_LISTED' ? '' : `<p>“Not on the list” does not mean safe. ${u ? `<a href="${u}" target="_blank" rel="noopener">Read the official notice</a>` : 'Check the notice yourself at <a href="https://www.cpsc.gov/Recalls" target="_blank" rel="noopener">cpsc.gov/Recalls</a>'}.</p>`;
}
function reveal(k, first, won, awon) {
  const r = order[at], it = now(), ok = k === it.expect, v = it.runs.v7, o = it.runs.v1, n = o.right.filter(Boolean).length, last = at === order.length - 1;
  setPhase('told'); tell.hidden = false; tell.scrollTop = 0;
  tell.innerHTML = `<h2>${ok ? (first ? 'Right, and first.' : 'Right, but second.') : 'Not this time.'}</h2>
    <div class="both"><div><b>You</b>${mark(k)}<i>${won ? '+' + won : '0'}</i>${me.streak > 1 ? `<small>${me.streak} in a row</small>` : ''}</div><div><b>AI</b>${mark(v.verdict)}<i>${awon ? '+' + awon : '0'}</i>${ai.streak > 1 ? `<small>${ai.streak} in a row</small>` : ''}</div></div>
    <p class="why">${esc(r.decided)}</p>
    ${it.expect === 'NOT_LISTED' ? '<p>“Not on the list” does not mean safe.</p>' : ''}
    <button class="big" data-t="next">${last ? 'Final score' : 'Next product'}</button>
    <details class="more"><summary>${it.expect === 'RECALLED' ? 'What to do, and version 1' : 'The notice, and version 1'}</summary>${notice(it, it.expect, r.u)}
    <p class="v1"><b>Version 1, same photo:</b> ${SAY[o.verdict].toLowerCase()}. ${n === 2 ? 'Right in both test runs.' : n ? 'Wrong in one of two test runs.' : 'Wrong in both test runs.'} <button data-t="v1">Print its run</button></p></details>`; layout(420);
  $('[data-t=next]').focus({ preventScroll: true });
}
tell.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-t]')?.dataset.t; if (!t) return; wake();
  if (t === 'next') { setPhase('deal'); tell.hidden = true; const w = { RECALLED: 'bin', NOT_LISTED: 'bag', NEED_MORE: 'aside' }[now().expect], my = ++run; await stage.clear(w); if (my !== run) return; if (at === order.length - 1) return finish(); at++; round(); }
  if (t === 'v1' || t === 'v7') { const my = ++run, v = now().runs[t]; rushed = false; clean(); const old = t === 'v1'; print({ l: old ? 'AI, VERSION 1' : 'AI, VERSION 7', sub: `Recorded run, Dec 27. Played at ${old ? '3× speed' : 'its real speed'}`, mid: true }); $('#cap').textContent = `Recorded run, Dec 27. Played at ${old ? '3× speed' : 'its real speed'}.`;
    e.target.textContent = old ? 'Print version 7’s run' : 'Print version 1’s run'; e.target.dataset.t = old ? 'v7' : 'v1';
    if (await replay(v, old ? 1 / 3 : 1, my, true)) { print({ stamp: v.verdict }, 'done'); print({ code: v.traceId }); } }
  if (t === 'again') { shift = Math.min(2, shift + 1); begin(shift > 0); }
  if (t === 'own') choose(false); if (t === 'more') choose(true); if (t === 'back') back();
});
function finish() {
  setPhase('end'); layout(); $('#notice').innerHTML = ''; clean(); const n = log.filter((l) => l.ok).length, f = log.filter((l) => l.ok && l.first).length, won = me.pts > ai.pts, tie = me.pts === ai.pts, old = order.filter((r) => items[r.id].runs.v1.verdict === items[r.id].expect).length;
  $('#cap').textContent = ''; for (const l of [...log].reverse()) print({ l: items[l.id].name, mark: l.ok ? (l.first ? 'right, first' : 'right') : 'wrong', zero: !l.ok });
  print({ l: 'FINAL SCORE', sub: root.offsetHeight > 480 ? `You ${num(me.pts)}, AI ${num(ai.pts)}` : '', mid: true }, 'done'); if (won) play('win', .3);
  tell.hidden = false; tell.scrollTop = 0;
  tell.innerHTML = `<h2>${won ? 'You beat the AI.' : tie ? 'A tie with the AI.' : 'The AI wins this shift.'}</h2>
    <div class="both total"><div><b>You</b><strong>${num(me.pts)}</strong></div><div><b>AI</b><strong>${num(ai.pts)}</strong></div></div>
    <p class="why">${n} of ${order.length} right, ${f} before the AI. Longest streak: ${me.best}.</p>
    <p>You raced slowed recordings. At its real speed the AI needs about ${Math.round(order.reduce((a, r) => a + items[r.id].runs.v7.ms, 0) / order.length / 1000)} seconds a product.</p>
    <p>Version 7 got all eight right in these recorded runs: seven official photos and one example label I made (the steam cleaner). It had to find each notice among <b>${$('.count').textContent}</b> first. Version 1 got ${old} of 8. On products it had never seen, the AI does worse. <a href="#lesson">See the fair test</a></p>
    <button class="big" data-t="again">${shift ? 'Play again' : 'Rematch, faster AI'}</button><button class="plainkey" data-t="own">Check my own thing</button>`;
  $('[data-t=again]').focus({ preventScroll: true });
}
async function begin(mix) {
  order = [...ROUNDS]; if (mix) for (let i = order.length - 1; i; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  at = 0; log = []; me = { pts: 0, streak: 0, best: 0 }; ai = { pts: 0, streak: 0, best: 0 }; mine = null; setPhase('deal'); layout(); stage.view('play'); round();
}

// ---------- a visitor's own photo, checked live ----------
let from = 'cover';
function choose(more) { if (!more) mine = null; $('#file').value = ''; $('#file').click(); }
$('#file').onchange = async () => {
  const f = $('#file').files[0]; if (!f) return; wake(); if (!order) begin.quiet = true; if (phase !== 'own') from = phase;
  try { const p = await shrink(f); mine ||= { photos: [], conversation: crypto.randomUUID() }; mine.photos.push(p); own(); } catch { ownStop('That file would not open.', 'Try a JPEG or PNG photo.'); }
};
const ownStop = (h, p) => { setPhase('own'); stage.scan(false); tell.hidden = false; tell.innerHTML = `<h2>${esc(h)}</h2><p>${esc(p)}</p><button class="big" data-t="own">Try a photo again</button><button class="plainkey" data-t="back">Back to the game</button>`; };
async function own() {
  const my = ++run; close(true); setPhase('own'); doing(''); $('#notice').innerHTML = ''; layout(); stage.view('play'); stage.clear('aside'); clean(); $('#cap').textContent = 'Live check';
  tell.hidden = false; tell.innerHTML = '<h2>Checking your photo now.</h2><p>This usually takes 4 to 8 seconds. Each line on the paper is one step in the agent’s Sentry trace.</p>';
  lens(mine.photos.map((d, i) => ({ src: 'data:image/jpeg;base64,' + d, alt: `Your photo ${i + 1}` })), 'Your photo'); stage.scan(true); print({ l: 'AI, VERSION 7', sub: 'Live check', mid: true });
  await liveCheck(mine, { active: () => my === run, stop: (h, p) => my === run && ownStop(h, p), on(type, d) {
    if (type === 'step') print(lineFor(d, true), d.hits === 0 ? 'empty' : 'ok');
    if (type === 'done') { stage.scan(false); print({ l: 'TOTAL', r: sec(d.ms), sub: `${num(d.tokens.input + d.tokens.output)} tokens, $${d.cost.toFixed(4)}` }); print({ stamp: d.verdict }, 'done'); print({ code: d.traceId });
      const a = d.answer || {}, v = d.verdict;
      tell.innerHTML = `<h2>${v === 'NEED_MORE' ? 'Show me more.' : 'The AI says:'}</h2>${v === 'NEED_MORE' ? '' : `<p>${mark(v)}</p>`}${a.codes_read ? `<p class="why"><b>It read:</b> ${esc(a.codes_read)}</p>` : ''}${v === 'NEED_MORE' ? `<p>${esc(a.next_photo || a.reason || 'A clear photo of the label.')}</p>` : `<details><summary>Why it said that</summary><p>${esc(a.reason || 'The agent stopped without an answer.')}</p></details>`}${v === 'NO_ANSWER' ? '' : notice({ record: v === 'NOT_LISTED' ? null : d.record }, v)}
        <p>${d.left} live ${d.left === 1 ? 'check' : 'checks'} left for you today. The AI can be wrong.</p>${v === 'NEED_MORE' && mine.photos.length < 3 ? '<button class="big" data-t="more">Add another photo</button>' : '<button class="big" data-t="own">Check another thing</button>'}<button class="plainkey" data-t="back">Back to the game</button>`; }
  } });
}
function back() { run++; mine = null; close(true); loupe.hidden = true; loupe.innerHTML = ''; stage.scan(false); if (from === 'cover' || !order) { clean(); setPhase('cover'); tell.hidden = true; stage.view('cover'); } else if (from === 'end') finish(); else if (log[at]) { at++; at < order.length ? round() : finish(); } else round(); }

// ---------- hands: mouse, touch and keyboard ----------
let grab = null;
hold.addEventListener('pointerdown', (e) => { wake(); if (phase === 'ready') return lift(); if (phase !== 'play' || zoomed) return; grab = { x: e.clientX, y: e.clientY, t: e.timeStamp, vx: 0, vy: 0, far: 0 }; hold.setPointerCapture(e.pointerId); hold.classList.add('grab'); });
hold.addEventListener('pointermove', (e) => { if (!grab) return; const dx = e.clientX - grab.x, dy = e.clientY - grab.y, dt = Math.max(1, e.timeStamp - grab.t); stage.turn(dx, dy); grab.vx = grab.vx * .6 + dx / dt * .4; grab.vy = grab.vy * .6 + dy / dt * .4; grab.x = e.clientX; grab.y = e.clientY; grab.t = e.timeStamp; grab.far += Math.abs(dx) + Math.abs(dy); if (grab.far > 40) turned = true; });
const drop = (e) => { if (!grab) return; const g = grab; grab = null; hold.classList.remove('grab'); const o = root.getBoundingClientRect(); if (g.far < 8) { const h = stage.hit(e.clientX - o.x, e.clientY - o.y); if (h === 'label') open(); return; } if (e.timeStamp - g.t < 80) stage.release(g.vx, g.vy); };
hold.addEventListener('pointerup', drop); hold.addEventListener('pointercancel', () => { grab = null; hold.classList.remove('grab'); });
addEventListener('keydown', (e) => {
  if (phase !== 'play' || e.metaKey || e.ctrlKey || e.altKey) return; const s = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[e.key];
  if (s && !zoomed) { e.preventDefault(); turned = true; stage.turn(...s); }
  else if ('123'.includes(e.key)) stampIt(['RECALLED', 'NOT_LISTED', 'NEED_MORE'][e.key - 1]);
  else if (e.key === 'Escape') close();
  else if (e.key === 'Enter' && document.activeElement === hold) { const l = stage.label(); if (zoomed) close(); else if (!l || l.facing > .55) open(); else stage.face('label'); }
});
const ear = () => { $('#ear').setAttribute('aria-pressed', !muted()); $('#ear').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.500V5.500L7.500 9.500z" fill="currentColor"/>${muted() ? '<path d="M16 9.500l5 5M21 9.500l-5 5"/>' : '<path d="M15.500 9.200a4 4 0 010 5.600M18.300 6.500a8 8 0 010 11"/>'}</svg>`; };
$('#ear').onclick = () => { setMute(!muted()); wake(); ear(); };

export async function start(plain) {
  ear(); const small = innerWidth < 760 || innerHeight < 480, low = q.has('low') || (small && ((navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4));
  items = Object.fromEntries((await (await fetch('samples.json')).json()).map((i) => [i.id, i]));
  await Promise.all([document.fonts.load('800 30px Martian'), document.fonts.load('900 60px Archivo')]);
  stage = await createStage($('#scene'), { low, still, assets: 'm/' });
  stage.on('lost', () => plain('context lost')); document.querySelectorAll('[data-own]').forEach((b) => b.onclick = () => { from = 'cover'; choose(false); });
  stage.view('cover'); layout(); addEventListener('scroll', () => { if (scrollY && document.documentElement.classList.contains('round')) scrollTo(0, 0); }); $('.skip').addEventListener('click', () => document.documentElement.classList.remove('round')); new ResizeObserver(() => { lock(); layout(); if (lines.length) feed(); }).observe(root);
  new IntersectionObserver(([e]) => stage.pause(!e.isIntersecting)).observe(root); document.addEventListener('visibilitychange', () => stage.pause(document.hidden));
  setInterval(() => { if (phase === 'play') hint(); }, 180);
  $('#begin').disabled = false; $('#begin').onclick = () => { wake(); shift = 0; begin(false); };
  if (q.has('test')) window.__g = { get s() { return { phase, at, sealed, zoomed, me, ai, log, shift, lines: lines.length }; }, stage }; // read-only state for the tests
}
