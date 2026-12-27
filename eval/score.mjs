// node eval/score.mjs runs/a.jsonl [runs/b.jsonl ...]
import { readFileSync } from 'node:fs';
const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// One call above 100,000 tokens is billed at five times the normal price, so cost is worked out call by call.
const cost = (r) => r.steps.filter((s) => s.kind === 'model').reduce((t, s) => t + (s.input > 1e5 ? 5 : 1) * (s.input * 0.1 + s.output * 0.5) / 1e6, 0);
const table = [];
for (const f of process.argv.slice(2)) {
  const R = readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse), n = (p) => R.filter(p).length;
  const tools = R.flatMap((r) => r.steps.filter((s) => s.kind === 'tool' && s.name === 'search_recalls')), P = (e) => `${n((r) => r.expect === e && r.ok)}/${n((r) => r.expect === e)}`;
  table.push({ run: f.split('/').pop().replace('.jsonl', ''), right: `${n((r) => r.ok)}/${R.length}`, recalled: P('RECALLED'), not_listed: P('NOT_LISTED'), need_more: P('NEED_MORE'), danger: n((r) => r.danger), false_alarm: n((r) => r.falseAlarm), no_answer: n((r) => r.verdict === 'NO_ANSWER' || r.verdict === 'ERROR'),
    'empty/searches': `${tools.filter((t) => t.hits === 0).length}/${tools.length}`, tool_err: tools.filter((t) => t.error).length, turns: med(R.map((r) => r.turns)), 's median': +(med(R.map((r) => r.ms)) / 1000).toFixed(1), 's worst': +(Math.max(...R.map((r) => r.ms)) / 1000).toFixed(1), 'tokens in': med(R.map((r) => r.tokens.input)), 'max in': Math.max(...R.map((r) => r.tokens.input)), '$/1000': +(R.reduce((s, r) => s + cost(r), 0) / R.length * 1000).toFixed(2) });
}
console.table(table);
