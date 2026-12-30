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
