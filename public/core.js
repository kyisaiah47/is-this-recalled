// Shared by the 3D game (game.js) and the plain page (app.js): words, numbers, sound, the live check and the lesson.
export const $ = (s, el = document) => el.querySelector(s);
export const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const num = (n) => Number(n).toLocaleString('en-US');
export const sec = (ms) => (ms < 5 ? '' : (ms < 995 ? (ms / 1000).toFixed(2) : (ms / 1000).toFixed(1)) + ' s'); // the live server cannot time work that needs no network

// ---------- sound: files made with Codex Sound ----------
const SND = { ok: 3, empty: 3, done: 2, lift: 2, stamp: 2, win: 2, miss: 1 }, raw = {}, buf = {}, turn = {};
let ac, last = -1, mute = false;
try { mute = localStorage.getItem('mute') === '1'; } catch {}
export const muted = () => mute;
export const setMute = (on) => { mute = on; try { localStorage.setItem('mute', on ? '1' : '0'); } catch {} };
for (const [k, n] of Object.entries(SND)) raw[k] = Array.from({ length: n }, (_, i) => fetch(`s/${k}-${i + 1}.wav`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
export const wake = () => { try {
  if (!ac) { ac = new AudioContext(); for (const k in raw) { buf[k] = []; raw[k].forEach(async (p, i) => { try { buf[k][i] = await ac.decodeAudioData(await p); } catch {} }); } }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
} catch {} };
export function play(k, wait = 0) {
  if (!ac || mute || ((k === 'ok' || k === 'empty') && ac.currentTime - last < .04)) return; // with reduced motion all lines print at once: one sound, not a pile
  const n = turn[k] = ((turn[k] ?? -1) + 1) % SND[k], b = buf[k]?.[n]; if (!b) return;
  const o = ac.createBufferSource(); o.buffer = b; o.connect(ac.destination); o.start(ac.currentTime + wait); last = ac.currentTime;
}

// ---------- a visitor's own photo, checked live ----------
export async function shrink(file) { // redrawing the photo also drops its location and camera details
  const bmp = await createImageBitmap(file), c = document.createElement('canvas');
  for (let side = 1568, q = .86; ; side *= .82, q -= .04) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height)); c.width = bmp.width * k; c.height = bmp.height * k;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/jpeg', q).split(',')[1]; if (d.length < 1_500_000) return d;
  }
}
export async function liveCheck(mine, { on, stop, active }) { // on(type, data) for each event; stop(title, text) when no answer comes
  let done = false;
  try {
    const res = await fetch('api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ photos: mine.photos.map((data) => ({ type: 'image/jpeg', data })), conversation: mine.conversation }) });
    if (!res.ok) { const e = await res.json().catch(() => ({})); return stop('No live check this time.', e.message || e.error || 'Try again in a moment.'); }
    const rd = res.body.pipeThrough(new TextDecoderStream()).getReader(); let b = '';
    for (;;) {
      const { value, done: end } = await rd.read(); if (end) break; b += value;
      for (let i; (i = b.indexOf('\n\n')) >= 0; b = b.slice(i + 2)) {
        if (!active()) { rd.cancel(); return; }
        const [, type, data] = b.slice(0, i).match(/^event: (\w+)\ndata: (.*)$/s) || []; if (!type) continue; const d = JSON.parse(data);
        if (type === 'failed') { done = true; stop('The check stopped early.', d.message); } else { if (type === 'done') done = true; on(type, d); }
      }
    }
  } catch {}
  if (!done && active()) stop('The line went quiet.', 'The connection dropped before an answer arrived. Nothing was decided about your product.');
}
export const remedy = (t) => { // the notice's own words: the first sentences up front, the rest one tap away
  const parts = String(t || '').split(/(?<=[a-z)]\.)\s+(?=[A-Z])/); let head = parts.shift() || '';
  while (parts.length && head.length + parts[0].length < 230) head += ' ' + parts.shift();
  return `<p>${esc(head)}</p>` + (parts.length ? `<details><summary>Rest of the instructions</summary><p>${esc(parts.join(' '))}</p></details>` : '');
};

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
export function lesson() {
  $('#stubs').innerHTML = V.map(([ok, bad, t, d], i) => `<li><div class="v">V${i + 1}</div><div><b>${t}</b>${d}</div><div><div class="bar"><i style="width:${ok / 78 * 100}%"></i><span>${ok} of 78 right</span></div><div class="bad ${bad ? 'some' : ''}">${bad ? `${bad} times it called a recalled product “not listed”` : 'Never called a recalled product “not listed”'}</div></div></li>`).join('');
  fetch('api/status').then((r) => r.json()).then((s) => { if (s.records) { document.querySelectorAll('.count').forEach((e) => { e.textContent = num(s.records); }); $('#fresh').textContent = `2000 to ${new Date(s.newest + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`; } }).catch(() => {});
}
