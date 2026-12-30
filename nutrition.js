// What someone eats, added up and turned into a few plain suggestions. Pure logic, no DOM or network.
// Goals are the US Dietary Guidelines for healthy adults: fiber 14 g per 1,000 calories,
// saturated fat under 10% of calories, sodium under 2,300 mg.
import { addDays, nutrition, staples } from './core.js';
const BUILT = new Map(staples().map(f => [f.id, f]));
// Foods logged before fiber and the rest were tracked: built-in ones can be filled in on the spot.
export const full = f => f?.id && BUILT.has(f.id) && f.n && !('fi' in f.n) ? { ...f, n: { ...BUILT.get(f.id).n, ...f.n } } : f;
export const values = e => { const f = full(e.food); return f?.n && e.por ? { ...nutrition(f, e.por.g, e.qty), k: e.k, p: e.p, c: e.c, f: e.f } : e; };
export const goals = (kcal, macros) => ({ p: macros.p, c: macros.c, f: macros.f, fi: Math.round(kcal * 14 / 1000), sa: Math.round(kcal * 0.1 / 9), na: 2300 });
export const NUTRIENTS = [
  { k: 'p', name: 'Protein', u: 'g' }, { k: 'c', name: 'Carbs', u: 'g' }, { k: 'f', name: 'Fat', u: 'g' },
  { k: 'fi', name: 'Fiber', u: 'g' }, { k: 'su', name: 'Sugar', u: 'g' }, { k: 'sa', name: 'Sat fat', u: 'g', limit: true }, { k: 'na', name: 'Sodium', u: 'mg', limit: true },
];
// Totals, plus how much of the calories came from foods that list each nutrient (1 = all of it).
export function sum(list) {
  const t = { k: 0, p: 0, c: 0, f: 0, fi: 0, su: 0, sa: 0, na: 0 }, seen = {};
  for (const e of list) { const v = values(e); for (const k in t) if (v[k] != null) { t[k] += v[k]; seen[k] = (seen[k] || 0) + v.k; } }
  const known = Object.fromEntries(Object.keys(t).map(k => [k, t.k ? (seen[k] || 0) / t.k : 1]));
  return { ...t, known };
}
const MEAT = /\b(chicken|beef|turkey|pork|bacon|ham|sausages?|steak|salmon|tuna|shrimp|fish|cod|tilapia|lamb|burgers?|hamburgers?|pepperoni|meatballs?|crab|wings?)\b/i;
const SWEET = /\b(cola|coke|pepsi|sprite|soda|root beer|lemonade|juice|sweet tea|energy drink|sports drink|gatorade|frappuccino|milkshake|fruit punch)\b/i;
const FIBER = ['Black beans, cooked', 'Broccoli, cooked', 'Oats, dry', 'Apple', 'Green beans, cooked', 'Avocado', 'Almonds', 'Strawberries', 'Whole wheat bread', 'Sweet potato, baked'];
const PROTEIN = ['Greek yogurt, plain, nonfat', 'Chicken breast, cooked, no skin', 'Cottage cheese, 2%', 'Tuna, canned in water', 'Tofu, firm', 'Egg, whole, cooked', 'Shrimp, cooked', 'Black beans, cooked'];
const and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1);
const fmt = n => Math.round(n).toLocaleString('en-US');

// The foods that add most of one nutrient, biggest first.
function sources(list, k) {
  const m = new Map(); let all = 0;
  for (const e of list) { const v = values(e)[k] || 0; all += v; const o = m.get(e.food.name) || { name: e.food.name, v: 0, n: 0 }; o.v += v; o.n++; m.set(e.food.name, o); }
  return [...m.values()].filter(o => o.v > 0).sort((a, b) => b.v - a.v).map(o => ({ ...o, share: all ? o.v / all : 0 }));
}
function biggest(list, k) {
  const s = sources(list, k).filter(x => x.share >= 0.1).slice(0, 2); if (!s.length) return '';
  const pct = Math.round(s.reduce((a, x) => a + x.share, 0) * 100);
  return `${and(s.map(x => x.name))} ${s.length > 1 ? 'make' : 'makes'} up ${pct}% of it.`;
}
// Foods to add: one they already eat, then common ones, skipping anything they've turned down.
function ideas(list, k, names, skip, meat, good) {
  const own = new Map();
  for (const e of list) { const v = values(e); if (good(v) && !own.has(e.food.name)) own.set(e.food.name, { food: full(e.food), por: e.por.l, qty: e.qty, l: e.qty === 1 ? e.por.l : `${e.qty} × ${e.por.l}`, v: v[k], own: true }); }
  const mine = [...own.values()].filter(x => !skip.includes(x.food.name)).sort((a, b) => b.v - a.v).slice(0, 1);
  const rest = names.map(n => [...BUILT.values()].find(f => f.name === n)).filter(f => f && !skip.includes(f.name) && !mine.some(x => x.food.name === f.name) && (meat || !MEAT.test(f.name)))
    .map(f => ({ food: f, por: f.por[0].l, qty: 1, l: f.por[0].l, v: nutrition(f, f.por[0].g)[k] }));
  return [...mine, ...rest].slice(0, 3);
}

export function analyze(days, { target, macros, today, skip = [] }) {
  const window = Array.from({ length: 14 }, (_, i) => addDays(today, -i - 1)); // today isn't finished, so it doesn't count
  const logged = window.map(d => days[d] || []).filter(l => l.length), fullDays = logged.filter(l => sum(l).k >= target / 2); // half a target or less usually means meals weren't logged
  const need = 3, g = goals(target, macros);
  if (fullDays.length < need) return { ready: false, n: fullDays.length, need, tips: [] };
  const list = fullDays.flat(), n = fullDays.length, t = sum(list), avg = Object.fromEntries(['k', 'p', 'c', 'f', 'fi', 'su', 'sa', 'na'].map(k => [k, t[k] / n])), known = t.known;
  const meat = list.some(e => MEAT.test(e.food.name)), tips = [], wins = [], sure = k => known[k] >= 0.7; // "too low" needs most foods to list it; "too high" doesn't
  if (avg.k < target * 0.75) tips.push({ id: 'under', short: 'Eating under target', title: 'You’re well under your calories', body: `You’re averaging ${fmt(avg.k)} of ${fmt(target)} calories. If that’s everything you ate, try to get closer to your target. Too little makes it harder to keep muscle and energy.` });
  if (sure('fi')) {
    if (avg.fi < g.fi * 0.8) tips.push({ id: 'fi', short: 'Fiber is low', title: `Add about ${fmt(g.fi - avg.fi)} g of fiber a day`, body: 'It helps you stay full. Build up over a week or two and drink water with it.', k: 'fi', add: ideas(list, 'fi', FIBER, skip, meat, v => v.fi >= 3 && v.fi / v.k >= 0.02) });
    else wins.push('fiber');
  }
  if (avg.p < g.p * 0.85) tips.push({ id: 'p', short: 'Protein is low', title: `Add about ${fmt(g.p - avg.p)} g of protein a day`, body: 'It helps you build and keep muscle from your workouts.', k: 'p', add: ideas(list, 'p', PROTEIN, skip, meat, v => v.p >= 12 && v.p * 4 / v.k >= 0.35 && !(v.sa > 6) && !(v.na > 700)) });
  else wins.push('protein');
  if (avg.na > g.na * 1.1) tips.push({ id: 'na', short: 'Sodium is high', title: 'Cut back on sodium', body: `You’re averaging ${fmt(avg.na)} mg, and the limit is ${fmt(g.na)}. ${biggest(list, 'na')} Low-sodium versions or smaller portions help most.` });
  else if (sure('na') && avg.na <= g.na) wins.push('sodium');
  if (avg.sa > g.sa * 1.1) tips.push({ id: 'sa', short: 'Saturated fat is high', title: 'Swap some saturated fat', body: `You’re averaging ${fmt(avg.sa)} g, and the limit is ${g.sa}. ${biggest(list, 'sa')} Try fish, nuts, avocado or olive oil in place of some of it.`.replace(meat ? '' : 'fish, ', '') });
  else if (sure('sa') && avg.sa <= g.sa) wins.push('saturated fat');
  const drinks = list.filter(e => SWEET.test(e.food.name)), ds = sum(drinks).su / n;
  if (ds >= 20) tips.push({ id: 'su', short: 'Sugary drinks add up', title: 'Watch the sugary drinks', body: `They add about ${fmt(ds)} g of sugar and ${fmt(sum(drinks).k / n)} calories a day. Water, sparkling water or a diet version would save nearly all of that.` });
  if (avg.k > target * 1.1) tips.push({ id: 'over', short: 'Over your calories', title: 'You’re over your calorie target', body: `You’re averaging ${fmt(avg.k)}, about ${fmt(avg.k - target)} more than your target. ${biggest(list, 'k')}` });
  return { ready: true, n, avg, known, goals: g, tips: tips.slice(0, 3), wins };
}
