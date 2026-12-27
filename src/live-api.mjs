// The official US recall API, used exactly as published: https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information
const BASE = 'https://www.saferproducts.gov/RestWebServices/Recall?format=json';
const PARAM = { title: 'RecallTitle', product_name: 'ProductName', model: 'ProductModel', manufacturer: 'Manufacturer', description: 'RecallDescription' };

export const slim = (r) => ({
  recall_number: r.RecallNumber, date: r.RecallDate.slice(0, 10), title: r.Title.trim(), description: r.Description.replace(/\s+/g, ' ').trim(),
  sold: r.Retailers?.map((x) => x.Name).join(' ') || undefined,
});

async function get(f, query) {
  const r = await f(BASE + query, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`The recall service answered ${r.status}.`);
  return { status: r.status, rows: await r.json() };
}

export async function liveSearch(f, input) {
  const q = Object.entries(PARAM).filter(([k]) => input[k]?.trim()).map(([k, p]) => `&${p}=${encodeURIComponent(input[k].trim())}`).join('');
  if (!q) throw new Error('Give at least one search field.');
  return get(f, q);
}
export const liveGet = (f, number) => get(f, `&RecallNumber=${encodeURIComponent(number)}`);
