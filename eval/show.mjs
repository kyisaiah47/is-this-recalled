// node eval/show.mjs runs/x.jsonl [id]  -> table, or every step of one case
import { readFileSync } from 'node:fs';
const rows = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse), id = process.argv[3];
for (const r of rows.sort((a, b) => a.id.localeCompare(b.id))) {
  if (id && r.id !== id) continue;
  console.log(r.ok ? 'ok  ' : r.danger ? 'DANG' : 'miss', r.id.padEnd(20), r.expect, '→', r.verdict, r.recallNumber || '', `t${r.turns} s${r.searches} h${r.hits} in${r.tokens.input} out${r.tokens.output} ${(r.ms / 1000).toFixed(0)}s ${r.traceId}`, r.error || '');
  if (id) { for (const s of r.steps) console.log('   ', s.kind === 'model' ? `model ${s.ms}ms in${s.input} out${s.output} ${s.stop} ${s.text.slice(0, 300)}` : `${s.name} ${JSON.stringify(s.args).slice(0, 260)} hits=${s.hits} ${s.chars}ch ${s.ms}ms ${s.error || ''}`); console.log('    =>', r.answer?.reason); }
}
