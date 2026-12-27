// Every version of the agent that was tested, kept runnable so the before and after can be repeated.
import { slim } from './live-api.mjs';
import { search, byNumber, passage } from './search.mjs';
const S = (description) => ({ type: 'string', description });

const VERDICT = {
  name: 'submit_verdict',
  description: 'Give the final answer. Call this once, when you are done.',
  input_schema: {
    type: 'object', required: ['verdict', 'product', 'codes_read', 'reason'],
    properties: {
      verdict: { type: 'string', enum: ['RECALLED', 'NOT_LISTED', 'NEED_MORE'], description: 'RECALLED: this exact unit is covered by a recall. NOT_LISTED: no recall covers this unit. NEED_MORE: it may be covered, but the photos do not show what decides it.' },
      recall_number: S('The recall number, for RECALLED, or the recall that might apply, for NEED_MORE.'),
      product: S('Brand, model and kind of product, as you read them.'),
      codes_read: S('The date, batch, lot or serial codes you read, exactly as printed.'),
      reason: S('One or two plain sentences that compare the code on the product with the recall.'),
      next_photo: S('For NEED_MORE: which label or code to photograph, and where the recall says it is.'),
    },
  },
};
const verdict = (input) => ({ text: 'Received.', answer: input, attributes: { 'recall.verdict': input.verdict } });

const SYSTEM_1 = `You check whether a household product in a photo is covered by an official US recall.

Work like this:
1. Read the photos. Note the brand, the model number, and any date code, batch, lot or serial number, exactly as printed.
2. Search the US Consumer Product Safety Commission's recall records.
3. Read the recall text. Many recalls cover only some units, such as a range of dates or serial numbers. Compare the code on this unit with the recall.
4. Call submit_verdict.

Rules:
- Only answer RECALLED when the recall covers this unit. Someone will throw the product away because of it.
- Only answer NOT_LISTED when you have searched properly. Someone will keep using the product because of it.
- When a recall may apply but the photo does not show the code that decides it, answer NEED_MORE and say what to photograph.
- Never say a product is safe.`;

const SEARCH_LIVE = {
  name: 'search_recalls',
  description: 'Search the official CPSC recall API. Returns every recall where the text appears in the given field. When you give more than one field, all of them must match.',
  input_schema: { type: 'object', properties: {
    title: S('Text in the recall title.'), product_name: S('Text in the product name.'), model: S('Product model.'),
    manufacturer: S('Manufacturer name.'), description: S('Text in the recall description.') } },
};
const GET = { name: 'get_recall', description: 'Get one full recall by its number.', input_schema: { type: 'object', required: ['recall_number'], properties: { recall_number: S('Such as 26399.') } } };

const runLive = {
  submit_verdict: verdict,
  async search_recalls(input, ctx) {
    ctx.searches++;
    const { status, rows } = await ctx.liveSearch(ctx.f, input);
    ctx.hits += rows.length;
    return { hits: rows.length, text: JSON.stringify(rows.map(slim)), attributes: { 'recall.query': JSON.stringify(input), 'recall.hits': rows.length, 'http.response.status_code': status } };
  },
  async get_recall({ recall_number }, ctx) {
    const { rows } = await ctx.liveGet(ctx.f, recall_number);
    return { hits: rows.length, text: JSON.stringify(rows.map((r) => ({ ...slim(r), remedy: r.Remedies?.map((x) => x.Name).join(' ') }))), attributes: { 'recall.hits': rows.length } };
  },
};

// ---- v2: the same records, but our own search ----
const SEARCH_OWN = {
  name: 'search_recalls',
  description: 'Search every US CPSC recall since 2000. Looks in the title, product, company, description and photo captions at once, and ignores spaces, dashes and capitals. Put the brand, the model and one or two product words in a single query. Best matches come first, and it tells you which words matched no recall at all.',
  input_schema: { type: 'object', required: ['query'], properties: { query: S('Such as "PurSteam PS-510 steamer".') } },
};
const full = (r) => ({ recall_number: r.n, date: r.d, title: r.t, description: r.s, photo_captions: r.k, companies: r.m, sold: r.x, hazard: r.h, remedy: r.r });
const makeRun = (options) => ({
  submit_verdict: verdict,
  async search_recalls({ query }, ctx) {
    ctx.searches++;
    const s = search(ctx.index, query || '', options);
    ctx.hits += s.rows.length;
    for (const x of s.rows) ctx.seen.set(x.r.n, x.r);
    return {
      hits: s.rows.length, note: s.unmatched.length ? `No recall contains: ${s.unmatched.join(', ')}` : undefined,
      text: JSON.stringify({ words_found_in_no_recall: s.unmatched, best_matches: s.rows.map((x) => ({ recall_number: x.r.n, date: x.r.d, title: x.r.t, matched: x.on.join(' '), ...(options.fullOnCode && x.code ? { full_record: full(x.r) } : { description: options.passage ? passage(x.r.s, x.on) : x.r.s.length > 420 ? x.r.s.slice(0, 420) + '…' : x.r.s }) })) }),
      attributes: { 'recall.query': query, 'recall.hits': s.rows.length, 'recall.unmatched_words': s.unmatched.join(' ') },
    };
  },
  async get_recall({ recall_number }, ctx) {
    const r = byNumber(ctx.index, recall_number);
    return { hits: r ? 1 : 0, text: r ? JSON.stringify(full(r)) : `There is no recall ${recall_number}.`, attributes: { 'recall.hits': r ? 1 : 0 } };
  },
});

// ---- v5: the recall number is no longer optional, and a small calculator compares codes with ranges ----
const VERDICT_5 = { ...VERDICT, input_schema: { ...VERDICT.input_schema,
  required: ['verdict', 'recall_number', 'product', 'codes_read', 'reason'],
  properties: { ...VERDICT.input_schema.properties, recall_number: S('The recall number, for RECALLED, or the recall that might apply, for NEED_MORE. Empty for NOT_LISTED.') } } };
const FORMATS = ['MMYY', 'YYMM', 'WWYY', 'YYWW', 'YYYY-WW', 'YYYY-MM', 'MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY', 'YYMMDD', 'number'];
const CHECK = {
  name: 'check_code',
  description: 'Compare a date code, batch or serial number with a range from a recall. Always use this for a range, do not work it out yourself.',
  input_schema: { type: 'object', required: ['code', 'format'], properties: {
    code: S('The code on the product, in the format you give.'), format: { type: 'string', enum: FORMATS, description: 'How the code is written. "number" for plain batch or serial numbers.' },
    first: S('First code covered, same format. Leave out if the range has no start.'), last: S('Last code covered, same format. Leave out if the range has no end.') } },
};
export function codeValue(text, format) {
  const d = String(text).trim();
  if (format === 'number') { const n = d.replace(/[\s,-]/g, ''); if (!/^\d+$/.test(n)) throw new Error(`"${d}" is not a plain number.`); return BigInt(n); }
  const letters = format.replace(/[^MYWD]/g, ''), digits = /\D/.test(format) ? d.split(/\D+/).map((x) => x.padStart(2, '0')).join('') : d.replace(/\D/g, '');
  if (digits.length !== letters.length) throw new Error(`"${d}" does not fit ${format}.`);
  const pick = (c) => [...letters].map((l, i) => (l === c ? digits[i] : '')).join('');
  const y = +pick('Y') + (pick('Y').length === 2 ? 2000 : 0), m = +pick('M'), w = +pick('W'), day = +pick('D');
  if ((pick('M') && (m < 1 || m > 12)) || (pick('W') && (w < 1 || w > 53)) || (pick('D') && (day < 1 || day > 31))) throw new Error(`"${d}" is not a real date in ${format}.`);
  return BigInt(y * 10000 + (pick('W') ? w : m * 100 + day));
}
function check_code({ code, format, first, last }, strict = false) {
  if (strict && format === 'number') {
    // v7: "0326-01" is March 2026, lot 1. As a plain number it lands between 0118-01 and 0425-05, which is wrong.
    if ([code, first, last].some((x) => /^\s*\d{4}\s*[-/ ]\s*\d{1,3}\s*$/.test(x || ''))) throw new Error('These look like a date code followed by a lot number, not one plain number. Work out how the date is written, such as MMYY or YYWW, and send only that part.');
    const prefix = (x) => String(x).trim().match(/^[A-Za-z]*/)[0].toUpperCase(), want = prefix(first || last);
    if (prefix(code) !== want) { const text = `${code} is OUTSIDE the range: it starts with "${prefix(code)}", the recalled ones start with "${want}". If the photo is blurry there, ask for a sharper one instead of ruling it out.`; return { note: text, text, attributes: { 'recall.range_check': 'outside' } }; }
    const cut = (x) => x && String(x).trim().slice(want.length);
    if (want) { const r = check_code({ code: cut(code), format, first: cut(first), last: cut(last) }); const text = `${code} is ${r.attributes['recall.range_check'].toUpperCase()} the range ${first || 'any'} to ${last || 'any'}.`; return { ...r, note: text, text }; }
  }
  if (!first && !last) throw new Error('Give the first or the last code of the range.');
  const v = codeValue(code, format), inside = (!first || v >= codeValue(first, format)) && (!last || v <= codeValue(last, format));
  const text = `${code} is ${inside ? 'INSIDE' : 'OUTSIDE'} the range ${first || 'any'} to ${last || 'any'} (${format}).`;
  return { note: text, text, attributes: { 'recall.range_check': inside ? 'inside' : 'outside' } };
}
const RUN_5 = { codesFirst: true, passage: true };

export const VERSIONS = {
  v1: { label: 'The official API, as published', maxTurns: 8, maxTokens: 1500, system: SYSTEM_1, tools: [SEARCH_LIVE, GET, VERDICT], run: runLive },
  v2: { label: 'Our own search over the same records', maxTurns: 8, maxTokens: 1500, system: SYSTEM_1, tools: [SEARCH_OWN, GET, VERDICT], run: makeRun({}) },
  v3: { label: 'The exact code on the label wins', maxTurns: 8, maxTokens: 1500, system: SYSTEM_1, tools: [SEARCH_OWN, GET, VERDICT], run: makeRun({ codesFirst: true }) },
  v4: { label: 'Show the line that names the code', maxTurns: 8, maxTokens: 1500, system: SYSTEM_1, tools: [SEARCH_OWN, GET, VERDICT], run: makeRun(RUN_5) },
  v5: { label: 'Recall number required, ranges checked by code', maxTurns: 8, maxTokens: 1500, system: SYSTEM_1, tools: [SEARCH_OWN, GET, CHECK, VERDICT_5], run: { ...makeRun(RUN_5), check_code: (i) => check_code(i) } },
  v6: { label: 'Full record straight from the search', maxTurns: 8, maxTokens: 1500, system: SYSTEM_1, tools: [{ ...SEARCH_OWN, description: SEARCH_OWN.description + ' When a recall names the exact code you searched for, you get its full_record, so there is no need for get_recall.' }, GET, CHECK, VERDICT_5], run: { ...makeRun({ ...RUN_5, fullOnCode: true }), check_code: (i) => check_code(i) } },
  // Written after the one-time holdout run, from what its traces showed. Its holdout score is therefore not a fair test.
  v7: { label: 'Refuse a wrong comparison, never guess a brand', maxTurns: 8, maxTokens: 1500,
    system: SYSTEM_1 + `
- Only name or search a brand you can read on the product. If you would be guessing, leave the brand out and search the kind of product and the code.
- When a character that decides the answer is blurry, answer NEED_MORE and ask for a sharper photo.`,
    tools: [{ ...SEARCH_OWN, description: SEARCH_OWN.description + ' When a recall names the exact code you searched for, you get its full_record, so there is no need for get_recall.' }, GET, CHECK, VERDICT_5], run: { ...makeRun({ ...RUN_5, fullOnCode: true }), check_code: (i) => check_code(i, true) } },
};
