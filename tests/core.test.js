import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../core.js';
import { EXERCISES, EQUIPMENT, FOCUS } from '../data.js';

const all = EQUIPMENT.map(e => e[0]);
test('calorie target matches Mifflin-St Jeor and respects the floor', () => {
  const t = C.calorieTarget({ sex: 'm', age: 30, lb: 180, inches: 70, activity: 'light', rate: -1 });
  assert.equal(t.maintain, 2451); assert.equal(t.kcal, 1950);
  const s = C.calorieTarget({ sex: 'f', age: 60, lb: 120, inches: 62, activity: 'low', rate: -2 });
  assert.ok(s.kcal >= 1190 && s.floored);
  assert.equal(C.calorieTarget({ sex: 'f', age: 16, lb: 120, inches: 62, activity: 'low', rate: -2 }).minor, true);
});
test('macros add up to the calorie target', () => {
  const m = C.macroTargets(2000, 180);
  assert.ok(Math.abs(m.p * 4 + m.c * 4 + m.f * 9 - 2000) < 10);
});
test('USDA parsing: branded, ml, Atwater fallback, kJ ignored', () => {
  const f = C.parseUSDA({ fdcId: 1, description: 'GREEK YOGURT', brandOwner: 'ACME', dataType: 'Branded', servingSize: 170, servingSizeUnit: 'GRM', householdServingFullText: '1 container',
    foodNutrients: [{ nutrientId: 1062, value: 247 }, { nutrientId: 1008, value: 59 }, { nutrientId: 1003, value: 10.2 }] });
  assert.equal(f.name, 'Greek Yogurt'); assert.equal(C.nutrition(f, 170).k, 100); assert.equal(f.por[0].l, '1 container');
  assert.equal(C.parseUSDA({ fdcId: 2, description: 'x', foodNutrients: [{ nutrientId: 2047, value: 50 }] }).n.k, 50);
  assert.equal(C.parseUSDA({ fdcId: 3, description: 'x', foodNutrients: [] }), null);
  assert.equal(C.parseUSDA({ fdcId: 4, description: 'x', servingSizeUnit: 'MLT', foodNutrients: [{ nutrientId: 1008, value: 0 }] }).u, 'ml');
});
test('Open Food Facts parsing converts kJ and skips products with no energy', () => {
  assert.equal(C.parseOFF({ code: '1', product_name: 'Bar', brands: 'A,B', nutriments: { energy_100g: 418.4 } }).n.k, 100);
  assert.equal(C.parseOFF({ code: '1', product_name: 'Bar', nutriments: {} }), null);
});
test('generator: every option gives a workout that fits time, equipment and level', () => {
  const kits = [all, [], ['db'], ['machine', 'cable', 'tread'], ['bar', 'bench']];
  for (const goal of Object.keys(C.GOALS)) for (const focus of Object.keys(FOCUS)) for (const minutes of [20, 30, 45, 60, 75])
    for (const level of [0, 1, 2]) for (const equipment of kits) for (let i = 0; i < 4; i++) {
      const w = C.generate({ goal, focus, minutes, level, equipment }), tag = JSON.stringify({ goal, focus, minutes, level, equipment, w });
      assert.ok(w.items.length >= 1, tag); assert.ok(w.minutes <= minutes + 3, tag);
      assert.equal(new Set(w.items.map(x => x.ex)).size, w.items.length, tag);
      for (const x of w.items) { const e = C.byId[x.ex]; assert.ok(e.lvl <= level && e.eq.every(q => equipment.includes(q)), tag); }
    }
});
test('exercise ids are unique and use known equipment', () => {
  assert.equal(new Set(EXERCISES.map(e => e.id)).size, EXERCISES.length);
  EXERCISES.forEach(e => e.eq.forEach(q => assert.ok(all.includes(q), e.id)));
});
test('progression adds weight only when all sets hit the top of the range', () => {
  const h = r => [{ at: 1, items: [{ ex: 'bsquat', log: [{ w: 135, r, done: true }, { w: 135, r: 12, done: true }] }] }];
  const it = { ex: 'bsquat', hi: 12, unit: 'reps' };
  assert.equal(C.suggestLoad(h(12), it).w, 145); assert.equal(C.suggestLoad(h(10), it).w, 135);
});
test('dates stay local across daylight saving', () => { assert.equal(C.addDays('2026-03-08', 1), '2026-03-09'); assert.equal(C.addDays('2026-12-31', 1), '2027-01-01'); });

test('streaks: today can still be pending, gaps end them, best is kept, weeks work across a new year', () => {
  assert.deepEqual(C.streak(['2026-12-28', '2026-12-29'], '2026-12-30'), { n: 2, best: 2 });
  assert.deepEqual(C.streak(['2026-12-28', '2026-12-29', '2026-12-30'], '2026-12-30'), { n: 3, best: 3 });
  assert.deepEqual(C.streak(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-28'], '2026-12-30'), { n: 0, best: 3 });
  assert.deepEqual(C.streak([], '2026-12-30'), { n: 0, best: 0 });
  assert.deepEqual(C.streak(['2026-12-22', '2027-01-01', '2027-01-02', '2027-01-05'].map(C.weekOf), C.weekOf('2027-01-05'), 7), { n: 3, best: 3 });
  assert.deepEqual(C.streak(['2026-03-07', '2026-03-08', '2026-03-09'], '2026-03-09'), { n: 3, best: 3 }); // clock change
});

const me = { sex: 'm', age: 35, inches: 71, activity: 'light', rate: -1 }, now = '2026-12-30', at = o => C.outlook({ profile: me, lb: 190, weights: {}, intake: [], target: 2000, now, ...o });
test('outlook: change slows down, both sources agree, and history is required', () => {
  const m = C.calorieTarget({ ...me, lb: 190 }).maintain, [r] = at({ intake: [m - 500, m - 500, m - 500] }).rows;
  assert.equal(r.id, 'eat'); assert.equal(r.m1, 186); assert.ok(r.m6 > 164 && r.m6 < 171, String(r.m6)); // a straight line would say 164
  const w = Object.fromEntries([0, 7, 14, 21].map(d => [C.addDays(now, -d), 190 + d / 7])), p = at({ weights: w }).rows[0];
  assert.deepEqual([p.id, p.m1, p.m6], ['pace', r.m1, r.m6]);
  assert.deepEqual(at({ intake: [1900, 1900] }).rows.map(x => x.id), ['target']);
  assert.equal(C.pace({ '2026-12-28': 190, '2026-12-29': 189, '2026-12-30': 188 }, now), null);
  assert.equal(at({ intake: [m, m, m, 90] }).rows[0].m6, 190); // a barely logged day is ignored
});
test('outlook never cheers on too little food, too fast a loss, or an unhealthy weight', () => {
  assert.deepEqual(at({ intake: [900, 900, 900] }).notes, ['little']); assert.equal(at({ intake: [900, 900, 900] }).rows.some(r => r.id === 'eat'), false);
  assert.deepEqual(at({ weights: { '2026-12-09': 205, '2026-12-20': 197, '2026-12-30': 190 } }).notes, ['fast']);
  const thin = at({ lb: 140, target: 1500 }); assert.deepEqual(thin.notes, ['light']); assert.equal(thin.rows[0]?.m6 ?? null, null);
  assert.equal(at({ profile: { ...me, age: 16 } }).rows.length, 0); assert.equal(at({ profile: null }).rows.length, 0);
});
