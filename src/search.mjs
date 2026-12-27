// Our own search over the official records. It ignores spaces, dashes and capitals, looks in every field,
// ranks by how rare each word is, and always says which words matched nothing.
const plain = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const words = (s) => ` ${plain(s).replace(/[^a-z0-9]+/g, ' ').trim()} `;
const squash = (s) => plain(s).replace(/[^a-z0-9]+/g, '');
const SKIP = new Set('the a an of for and or with in on to by from made model type recall recalled item no number serial date code brand product inc ltd llc co company corp'.split(' '));

const enc = new TextEncoder(), dec = new TextDecoder();
const small = (s) => dec.decode(enc.encode(s)); // a fresh one-byte copy that does not keep the original text alive
// The Worker has 128 MB, so a record is kept as bytes and only opened when it is needed.
class Row {
  constructor(r) {
    const head = `${r.t} ${r.p || ''} ${r.m || ''}`, all = `${head} ${r.s || ''} ${r.k || ''}`;
    // Recalls often write a batch as "24025xx". Keep the fixed part, so 24025310 can find it.
    const masks = [...new Set((all.match(/\b[A-Z0-9-]*\d[A-Z0-9-]*?(?:x{2,}|X{2,}|\*{2,})/g) || []).map((m) => squash(m.replace(/[xX*]+$/, ''))).filter((m) => m.length >= 4))].map(small);
    this.n = small(r.n); this.d = small(r.d); this.bytes = enc.encode(JSON.stringify(r));
    // The heading is the start of the full text, so its length is enough to know if a word is in it.
    this.all = small(words(all)); this.headTo = words(head).length; this.sq = small(squash(all)); this.headSqTo = squash(head).length;
    if (masks.length) this.masks = masks;
  }
  get r() { return JSON.parse(dec.decode(this.bytes)); }
}
export const buildIndex = (records) => records.map((r) => new Row(r));

// "PS-510" also finds "PS 510", and "BioIonic" also finds "Bio Ionic".
const isCode = (t) => /\d/.test(t.sq) && t.sq.length >= 5;
function hit(x, t, masks) {
  const at = x.all.indexOf(t.word);
  if (at >= 0) return at + t.word.length <= x.headTo ? 1.6 : 1;
  if (t.sq.length >= 5 || (t.sq.length >= 4 && /\d/.test(t.sq))) { const i = x.sq.indexOf(t.sq); if (i >= 0) return i + t.sq.length <= x.headSqTo ? 1.4 : 0.9; }
  if (masks && x.masks && isCode(t) && x.masks.some((m) => t.sq.startsWith(m))) return 1;
  return 0;
}

// codesFirst: a recall that names the exact code on the label goes above any number of ordinary word matches.
export function search(index, query, { limit = 6, codesFirst = false } = {}) {
  const terms = [...new Map(String(query).split(/[\s,;()"]+/).map((w) => ({ raw: w, sq: squash(w), word: words(w).trimEnd() }))
    .filter((t) => t.sq && !SKIP.has(t.sq) && (t.sq.length > 1)).map((t) => [t.sq, t])).values()].slice(0, 12);
  const found = new Map();
  const unmatched = [];
  for (const t of terms) {
    const m = [];
    index.forEach((x, i) => { const w = hit(x, t, codesFirst); if (w) m.push([i, w]); });
    if (!m.length) { unmatched.push(t.raw); continue; }
    const rare = Math.log(1 + index.length / m.length);
    for (const [i, w] of m) { const f = found.get(i) || { score: 0, on: [] }; f.score += rare * w; f.on.push(t.raw); if (codesFirst && isCode(t) && m.length <= 12) f.code = (f.code || 0) + 1; found.set(i, f); }
  }
  const ranked = [...found].map(([i, f]) => ({ x: index[i], ...f })).sort((a, b) => (b.code || 0) - (a.code || 0) || b.score - a.score || (a.x.d < b.x.d ? 1 : -1));
  const top = Math.max(0, ...ranked.slice(0, 50).map((x) => x.score));
  return { total: ranked.length, terms: terms.map((t) => t.raw), unmatched, rows: ranked.filter((x) => x.code || x.score >= top * 0.45).slice(0, limit).map(({ x, ...f }) => ({ r: x.r, ...f })) };
}
export const byNumber = (index, n) => index.find((x) => x.n === String(n).trim() || x.n.replace(/\D/g, '') === String(n).replace(/\D/g, ''))?.r;

// The part of a long description that names the code we searched for, instead of its first lines.
export function passage(text, terms, size = 420) {
  if (text.length <= size) return text;
  const codes = terms.map(squash).filter((t) => isCode({ sq: t })).sort((a, b) => b.length - a.length);
  // Map every letter and digit of the squashed text back to its place in the original.
  let flat = ''; const at = [];
  for (let i = 0; i < text.length; i++) { const c = text[i].toLowerCase(); if (/[a-z0-9]/.test(c)) { flat += c; at.push(i); } }
  for (const c of codes) {
    const i = flat.indexOf(c);
    if (i < 0) continue;
    const mid = at[i], from = Math.max(0, mid - size + 160), to = Math.min(text.length, mid + 160);
    return `${from ? text.slice(0, 120) + ' … ' : ''}${text.slice(from ? from + 120 : 0, to)}${to < text.length ? '…' : ''}`;
  }
  return text.slice(0, size) + '…';
}
