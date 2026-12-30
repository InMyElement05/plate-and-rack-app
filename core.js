// Pure logic: nutrition maths, food API parsing, workout generation. No DOM, no storage.
import { EXERCISES, STAPLES, FOCUS } from './data.js';

export const ACTIVITY = [
  { id: 'low', label: 'Mostly sitting', f: 1.2 },
  { id: 'light', label: 'Light: 1–3 workouts a week', f: 1.375 },
  { id: 'mod', label: 'Moderate: 3–5 workouts a week', f: 1.55 },
  { id: 'high', label: 'Hard: 6–7 workouts a week', f: 1.725 },
];

const FLOOR = sex => sex === 'm' ? 1500 : 1200;
// Mifflin-St Jeor, 3,500 kcal per lb, with a floor so the app never proposes a crash diet.
export function calorieTarget({ sex, age, lb, inches, activity, rate }) {
  const bmr = 10 * (lb * 0.45359237) + 6.25 * (inches * 2.54) - 5 * age + (sex === 'm' ? 5 : -161);
  const f = (ACTIVITY.find(a => a.id === activity) || ACTIVITY[1]).f;
  const maintain = Math.round(bmr * f);
  const r = age < 18 ? 0 : Number(rate) || 0;
  const raw = maintain + r * 500;
  const floor = FLOOR(sex);
  const kcal = r < 0 ? Math.max(raw, Math.min(floor, maintain)) : raw;
  return { maintain, kcal: Math.round(kcal / 10) * 10, floored: r < 0 && raw < floor, minor: age < 18 };
}

// Weight after `n` days given today's daily surplus or deficit. A lighter body burns less, so change slows down.
export const project = (lb, gap, f, n) => { let w = lb; for (let i = 0; i < n; i++) w += (gap - 10 * 0.45359237 * f * (w - lb)) / 3500; return w; };

// Pounds a day from recent weigh-ins (least squares), or null without two weeks of them.
export function pace(weights, now) {
  const p = Object.keys(weights).filter(d => d <= now && d >= addDays(now, -28)).sort().map(d => [(parseISO(d) - parseISO(now)) / 864e5, weights[d]]);
  if (p.length < 3 || p.at(-1)[0] - p[0][0] < 13.5) return null;
  const mx = p.reduce((s, a) => s + a[0], 0) / p.length, my = p.reduce((s, a) => s + a[1], 0) / p.length;
  return p.reduce((s, a) => s + (a[0] - mx) * (a[1] - my), 0) / p.reduce((s, a) => s + (a[0] - mx) ** 2, 0);
}

// Where weight is heading in 1 and 6 months. intake: calories for recent finished days.
// Gives no forecast, only a reason, when it would mean cheering on too little food or too fast a loss.
export function outlook({ profile, lb, weights, intake, target, now }) {
  const out = { rows: [], notes: [], lb };
  if (!profile || profile.age < 18) return out;
  const { maintain } = calorieTarget({ ...profile, lb }), f = (ACTIVITY.find(a => a.id === profile.activity) || ACTIVITY[1]).f, floor = Math.min(FLOOR(profile.sex), maintain), low = 18.5 * profile.inches ** 2 / 703;
  const add = (id, gap) => {
    if (-gap / 500 > Math.max(2, lb * 0.01)) return out.notes.push('fast');
    const m1 = project(lb, gap, f, 30), m6 = project(lb, gap, f, 182), ok = w => gap >= 0 || w >= low;
    if (!ok(m6)) out.notes.push('light');
    if (ok(m1)) out.rows.push({ id, m1: Math.round(m1), m6: ok(m6) ? Math.round(m6) : null });
  };
  const eaten = intake.filter(k => k >= 500), avg = eaten.reduce((a, b) => a + b, 0) / eaten.length, p = pace(weights, now);
  if (p !== null) add('pace', p * 3500);
  if (eaten.length >= 3) { if (avg < floor) out.notes.push('little'); else add('eat', avg - maintain); }
  if (target >= floor) add('target', target - maintain);
  out.notes = [...new Set(out.notes)];
  return out;
}

// Protein from body weight (0.8 g/lb, capped at 35% of energy), 30% fat, rest carbs.
export function macroTargets(kcal, lb) {
  const p = Math.round(Math.min((lb || 160) * 0.8, kcal * 0.35 / 4));
  const f = Math.round(kcal * 0.3 / 9);
  return { p, f, c: Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4)) };
}

// ---------- dates (always local) ----------
export const iso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
// Runs of dates exactly `step` days apart. The current step isn't over yet, so missing it doesn't end a streak.
export function streak(dates, now, step = 1) {
  const on = new Set(dates); let n = 0, best = 0, d = on.has(now) ? now : addDays(now, -step);
  for (; on.has(d); d = addDays(d, -step)) n++;
  for (const s of on) if (!on.has(addDays(s, -step))) { let k = 0; for (let e = s; on.has(e); e = addDays(e, step)) k++; best = Math.max(best, k); }
  return { n, best };
}
export const weekOf = s => addDays(s, -parseISO(s).getDay()); // the Sunday it starts on

// ---------- foods ----------
// Food shape: { id, src, name, brand, n:{k,p,c,f} per 100 g (or ml), por:[{l, g}], u:'g'|'ml', noG }
const r1 = x => Math.round((Number(x) || 0) * 10) / 10;
const title = s => {
  s = String(s || '').trim();
  return s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : s;
};

// Fiber, sugar, saturated fat (g) and sodium (mg). null means the source doesn't say, which is not the same as none.
export const MORE = ['fi', 'su', 'sa', 'na'];
const some = (v, x = 1) => v == null || v === '' || !(Number(v) >= 0) ? null : r1(Number(v) * x);
export function nutrition(food, grams, qty = 1) {
  const x = grams * qty / 100;
  const o = { k: Math.round(food.n.k * x), p: r1(food.n.p * x), c: r1(food.n.c * x), f: r1(food.n.f * x) };
  for (const k of MORE) if (food.n[k] != null) o[k] = k === 'na' ? Math.round(food.n[k] * x) : r1(food.n[k] * x);
  return o;
}

export function parseUSDA(f) {
  const v = {};
  for (const x of f.foodNutrients || []) v[x.nutrientId ?? x.nutrient?.id] = x.value ?? x.amount;
  const p = v[1003] || 0, c = v[1005] || 0, fat = v[1004] || 0;
  // Foundation foods sometimes report only Atwater energy (2048 specific, 2047 general).
  const k = v[1008] ?? v[2048] ?? v[2047] ?? (p || c || fat ? p * 4 + c * 4 + fat * 9 : null);
  if (k == null) return null;
  const u = /^ml/i.test(f.servingSizeUnit || '') ? 'ml' : 'g';
  const por = [];
  if (f.servingSize > 0) {
    const h = (f.householdServingFullText || '').trim().toLowerCase().replace(/\bonz\b/g, 'oz');
    por.push({ l: h && !/^\d*\.?\d*\s*(g|ml)$/.test(h) ? h : '1 serving', g: r1(f.servingSize) });
  }
  for (const m of f.foodMeasures || [])
    if (m.gramWeight > 0 && m.disseminationText && !/not specified/i.test(m.disseminationText))
      por.push({ l: m.disseminationText, g: r1(m.gramWeight) });
  return {
    id: 'u' + f.fdcId, src: 'USDA', name: title(f.description), brand: title(f.brandName || f.brandOwner),
    type: f.dataType, u, n: { k: r1(k), p: r1(p), c: r1(c), f: r1(fat), fi: some(v[1079]), su: some(v[2000] ?? v[1063]), sa: some(v[1258]), na: some(v[1093]) }, por: por.slice(0, 12),
  };
}

// Household portions from a USDA detail record (search results omit them for generic foods).
export function parsePortions(detail) {
  return (detail.foodPortions || []).filter(p => p.gramWeight > 0).map(p => {
    const unit = p.measureUnit?.name && p.measureUnit.name !== 'undetermined' ? p.measureUnit.name : '';
    const l = p.portionDescription || [p.amount || 1, unit, p.modifier].filter(Boolean).join(' ');
    return { l, g: r1(p.gramWeight) };
  }).slice(0, 12);
}

export function parseOFF(p, code) {
  const n = p?.nutriments || {};
  const k = n['energy-kcal_100g'] ?? (n['energy_100g'] != null ? n['energy_100g'] / 4.184 : null);
  const name = p?.product_name || p?.product_name_en;
  if (k == null || !name) return null;
  const g = Number(p.serving_quantity);
  return {
    id: 'o' + (p.code || code), src: 'Open Food Facts', name: title(name),
    brand: String(Array.isArray(p.brands) ? p.brands[0] || '' : p.brands || '').split(',')[0].trim(),
    u: /\d\s*(ml|cl|fl)/i.test(p.serving_size || '') ? 'ml' : 'g',
    n: { k: r1(k), p: r1(n.proteins_100g), c: r1(n.carbohydrates_100g), f: r1(n.fat_100g), fi: some(n.fiber_100g), su: some(n.sugars_100g), sa: some(n['saturated-fat_100g']), na: some(n.sodium_100g, 1000) },
    por: g > 0 ? [{ l: '1 serving', g: r1(g) }] : [],
  };
}

export const portions = f => f.noG ? f.por : [...f.por, { l: `100 ${f.u || 'g'}`, g: 100 }, { l: f.u === 'ml' ? 'ml' : 'grams', g: 1 }, ...(f.u === 'ml' ? [] : [{ l: 'oz', g: 28.35 }])];

export const staples = () => STAPLES.map(([name, k, p, c, f, l, g, fi, su, sa, na], i) =>
  ({ id: 's' + i, src: 'Built in', name, brand: '', u: 'g', n: { k, p, c, f, fi, su, sa, na }, por: [{ l, g }] }));

export function matchFoods(list, q, max = 12) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list.map(f => {
    const s = `${f.name} ${f.brand || ''}`.toLowerCase();
    if (!words.every(w => s.includes(w))) return null;
    return { f, score: (s.startsWith(words[0]) ? 0 : 10) + s.length / 100 };
  }).filter(Boolean).sort((a, b) => a.score - b.score).slice(0, max).map(x => x.f);
}

// ---------- workouts ----------
export const GOALS = {
  muscle: { label: 'Build muscle', sets: 3, lo: 8, hi: 12, rest: 75, work: 40 },
  strength: { label: 'Get stronger', sets: 4, lo: 4, hi: 6, rest: 150, work: 30 },
  lean: { label: 'Burn fat', sets: 3, lo: 12, hi: 15, rest: 45, work: 45 },
  fit: { label: 'General fitness', sets: 3, lo: 10, hi: 12, rest: 60, work: 40 },
};
export const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
export const byId = Object.fromEntries(EXERCISES.map(e => [e.id, e]));

function candidates(slot, o, used) {
  const ok = l => EXERCISES.filter(e => e.p === slot && e.lvl <= l && !used.has(e.id) && e.eq.every(q => o.equipment.includes(q)));
  return ok(o.level);
}
const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];

function prescribe(ex, o) {
  const g = GOALS[o.goal];
  if (ex.t === 'hold') return { sets: 3, lo: 30, hi: 45, unit: 'sec', rest: 45 };
  const iso = ex.t === 'iso';
  // Heavy low-rep work suits compound lifts; single-joint lifts and beginners stay at 8+ reps.
  const heavy = o.goal === 'strength' && !iso && o.level > 0;
  const base = o.goal === 'strength' && !heavy ? { lo: 8, hi: 10, rest: 90 } : g;
  const bw = ex.eq.length === 0;
  return {
    sets: o.level === 0 ? Math.min(3, g.sets) : iso ? 3 : g.sets,
    lo: bw ? Math.max(8, base.lo) : base.lo, hi: bw ? Math.max(15, base.hi) : base.hi,
    unit: 'reps', rest: iso ? Math.min(60, base.rest) : base.rest,
  };
}
export const minutesFor = (x, goal) => x.sets * ((x.unit === 'sec' ? x.hi : GOALS[goal].work) + x.rest) / 60 + 1;

export function generate(o, rnd = Math.random) {
  const used = new Set(), items = [];
  const cardio = o.equipment.filter(e => FINISH[e]);
  const finish = (o.goal === 'lean' || o.goal === 'fit') && cardio.length ? (o.minutes >= 45 ? 10 : 6) : 0;
  let left = o.minutes - 5 - finish;
  for (const slot of [...FOCUS[o.focus].slots, ...FOCUS[o.focus].slots]) {
    const c = candidates(slot, o, used);
    if (!c.length) continue;
    const ex = pick(c, rnd), rx = prescribe(ex, o);
    if (o.minutes <= 30) { rx.sets = Math.min(3, rx.sets); rx.rest = Math.min(120, rx.rest); }
    if (minutesFor(rx, o.goal) > left + 1) {
      if (items.length >= 2) break;
      rx.sets = 2;
      if (items.length && minutesFor(rx, o.goal) > left + 2) break;
    }
    used.add(ex.id);
    items.push({ ex: ex.id, ...rx });
    left -= minutesFor(rx, o.goal);
    if (items.length >= 9) break;
  }
  const machine = pick(cardio, rnd);
  return {
    name: FOCUS[o.focus].label, goal: o.goal, focus: o.focus,
    warmup: cardio.length ? `5 min easy ${CARDIO[machine]}, then one light set of your first lift` : '5 min of brisk marching, arm circles and bodyweight squats',
    items, finisher: finish ? `${finish} min ${FINISH[machine]}` : '',
    minutes: Math.round(5 + finish + items.reduce((s, x) => s + minutesFor(x, o.goal), 0)),
  };
}
const CARDIO = { tread: 'treadmill walk', bike: 'cycling', row: 'rowing', ellip: 'elliptical', stair: 'stair climber' };
const FINISH = {
  tread: 'treadmill: 1 min brisk incline walk, 1 min easy, repeat', bike: 'bike: 30 sec hard, 60 sec easy, repeat',
  row: 'rower: 1 min strong, 1 min easy, repeat', ellip: 'elliptical: 1 min hard, 1 min easy, repeat',
  stair: 'stair climber: steady pace you can hold',
};

export function swap(item, o, usedIds, rnd = Math.random) {
  const cur = byId[item.ex];
  if (!cur) return item;
  const c = candidates(cur.p, o, new Set([...usedIds, item.ex]));
  if (!c.length) return null;
  const ex = pick(c, rnd);
  return { ex: ex.id, ...prescribe(ex, o) };
}

// Least recently trained area, so pressing Generate alternates sensibly.
export function suggestFocus(history) {
  const order = ['full', 'push', 'pull', 'legs'];
  const last = {};
  history.forEach(w => { if (w.focus) last[w.focus] = Math.max(last[w.focus] || 0, w.at); });
  if (!Object.keys(last).length) return 'full';
  return order.slice(1).sort((a, b) => (last[a] || 0) - (last[b] || 0))[0];
}

export function lastSets(history, exId) {
  for (const w of [...history].sort((a, b) => b.at - a.at)) {
    const it = (w.items || []).find(i => i.ex === exId && i.log?.some(s => s.done));
    if (it) return it.log.filter(s => s.done);
  }
  return null;
}
// Double progression: once every set reaches the top of the rep range, add weight.
export function suggestLoad(history, item) {
  const prev = lastSets(history, item.ex);
  if (!prev || item.unit === 'sec') return null;
  const w = Math.max(...prev.map(s => Number(s.w) || 0));
  if (!w) return null;
  const up = prev.every(s => Number(s.r) >= item.hi && Number(s.w) >= w);
  return { w: w + (up ? (byId[item.ex]?.lower ? 10 : 5) : 0), up, prev };
}
export const e1rm = (w, r) => r > 0 && w > 0 ? Math.round(r === 1 ? w : w * (1 + Math.min(r, 12) / 30)) : 0;
export const volume = w => (w.items || []).reduce((s, i) => i.unit === 'sec' ? s : s + (i.log || []).reduce((t, x) => t + (x.done ? (Number(x.w) || 0) * (Number(x.r) || 0) : 0), 0), 0);
export const burn = (met, lb, min) => Math.round(met * (lb || 160) * 0.45359237 * min / 60);
