// One CPSC record in the short form the search uses. scripts/build_index.py does the same for the yearly files.
const sq = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const names = (xs) => (xs || []).map((x) => x.Name?.trim()).filter(Boolean).join('; ');
export function compact(r) {
  const o = {
    n: r.RecallNumber, d: r.RecallDate.slice(0, 10), t: sq(r.Title), s: sq(r.Description), p: sq(names(r.Products)),
    q: sq((r.Products || []).map((x) => x.NumberOfUnits || '').join('; ')), m: sq([names(r.Manufacturers), names(r.Importers), names(r.Distributors)].filter(Boolean).join('; ')),
    h: sq(names(r.Hazards)), r: sq(names(r.Remedies)), o: (r.RemedyOptions || []).map((x) => x.Option).filter(Boolean).join(', '), c: sq(r.ConsumerContact),
    x: sq(names(r.Retailers)), u: r.URL, k: sq([...new Set((r.Images || []).map((i) => i.Caption || ''))].join('; ')), i: r.Images?.[0]?.URL || '',
  };
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v));
}
