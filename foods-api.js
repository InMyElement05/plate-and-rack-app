// Open Food Facts limits text search to signed-in users, so it is used for barcodes only.
import { parseUSDA, parseOFF, parsePortions } from './core.js';
const USDA = 'https://api.nal.usda.gov/fdc/v1/', OFF = 'https://world.openfoodfacts.org/';
const cache = new Map();
async function get(url) {
  if (cache.has(url)) return cache.get(url);
  const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
    const j = await r.json(); cache.set(url, j); return j;
  } finally { clearTimeout(t); }
}
const GENERIC = 'Foundation,SR Legacy,Survey (FNDDS)';
const usda = async (q, key, dataType, pageSize) => {
  const ask = dt => get(`${USDA}foods/search?${new URLSearchParams({ api_key: key || 'DEMO_KEY', query: q, pageSize, dataType: dt })}`);
  let j;
  try { j = await ask(dataType); } catch (e) {
    // Some USDA servers answer 400 to the parentheses in "Survey (FNDDS)", so ask again without it.
    if (e.status !== 400 || !dataType.includes('(')) throw e;
    j = await ask(dataType.replace(',Survey (FNDDS)', ''));
  }
  return (j.foods || []).map(parseUSDA).filter(Boolean);
};
// Brands crowd out plain foods in a mixed search. With a personal key we ask for each separately;
// the shared key allows only about 10 requests an hour, so it gets one mixed request.
export async function searchUSDA(q, key) {
  return key ? (await Promise.all([usda(q, key, GENERIC, 12), usda(q, key, 'Branded', 30)])).flat() : usda(q, key, GENERIC + ',Branded', 50);
}
export async function usdaPortions(food, key) {
  return parsePortions(await get(`${USDA}food/${food.id.slice(1)}?${new URLSearchParams({ api_key: key || 'DEMO_KEY' })}`));
}
const FIELDS = 'code,product_name,product_name_en,brands,serving_size,serving_quantity,nutriments';
const bare = s => String(s || '').replace(/\D/g, '').replace(/^0+/, '');
// Open Food Facts first, then USDA's branded foods. null = neither lists it; throws only if neither could be asked.
export async function byBarcode(code, key) {
  let err, asked = 0;
  try { const j = await get(`${OFF}api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`); asked++; const f = j.product && parseOFF(j.product, code); if (f) return f; }
  catch (e) { if (e.status === 404) asked++; else err = e; }
  try { const j = await get(`${USDA}foods/search?${new URLSearchParams({ api_key: key || 'DEMO_KEY', query: code, pageSize: 10, dataType: 'Branded' })}`); asked++; const m = (j.foods || []).find(f => bare(f.gtinUpc) === bare(code)); if (m) return parseUSDA(m); }
  catch (e) { err ||= e; }
  if (!asked) throw err;
  return null;
}
// Fiber and the rest for foods saved before the app kept them: up to 20 USDA foods in one request, and a few barcodes.
export async function refill(ids, key) {
  const out = new Map(), u = ids.filter(i => /^u\d+$/.test(i)).slice(0, 20), o = ids.filter(i => /^o\d+$/.test(i)).slice(0, 8);
  await Promise.allSettled([
    u.length && get(`${USDA}foods?${new URLSearchParams({ api_key: key || 'DEMO_KEY', fdcIds: u.map(i => i.slice(1)).join(',') })}`).then(l => l.forEach(x => { const f = parseUSDA(x); if (f) out.set(f.id, f.n); })),
    ...o.map(i => get(`${OFF}api/v2/product/${i.slice(1)}.json?fields=${FIELDS}`).then(j => { const f = j.product && parseOFF(j.product, i.slice(1)); if (f) out.set(i, f.n); })),
  ]);
  return out;
}
export const explain = e => e?.status === 429 || e?.status === 403
  ? 'The shared USDA key has hit its limit, or your key was refused. Add your own free key in Settings. Barcodes, common foods and your own foods still work.'
  : navigator.onLine === false ? 'You are offline. Built-in and recent foods still work.' : 'The food database did not answer. Try again in a moment.';
