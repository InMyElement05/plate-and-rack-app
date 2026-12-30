import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../core.js';
import * as N from '../nutrition.js';
import { refill } from '../foods-api.js';
const F = n => C.staples().find(f => f.name.startsWith(n)), E = (n, qty = 1) => { const f = F(n); return { id: n, meal: 0, food: f, por: f.por[0], qty, ...C.nutrition(f, f.por[0].g, qty) }; };
const o = { target: 2000, macros: { p: 150, c: 200, f: 67 }, today: '2026-12-30' }, week = l => Object.fromEntries(['29', '28', '27', '26'].map(d => ['2026-12-' + d, l]));
test('parsers keep unknown apart from zero, and sodium in mg', () => {
  const u = C.parseUSDA({ fdcId: 1, description: 'x', foodNutrients: [{ nutrientId: 1008, value: 50 }, { nutrientId: 1079, value: 0 }, { nutrientId: 1093, value: 120 }] }).n;
  assert.deepEqual([u.fi, u.su, u.na], [0, null, 120]);
  const f = C.parseOFF({ code: '1', product_name: 'Bar', nutriments: { 'energy-kcal_100g': 100, sodium_100g: 0.4, fiber_100g: '3.5' } }).n; assert.deepEqual([f.na, f.fi, f.sa], [400, 3.5, null]);
  assert.ok(!('su' in C.nutrition({ n: u }, 100)));
});
test('every built-in food has believable numbers', () => { for (const f of C.staples()) { const { c, f: fat, fi, su, sa, na } = f.n; assert.ok(fi <= c + 0.1 && (su ?? 0) <= c + 1.7 && sa <= fat + 0.1 && na < 2500 && [fi, sa, na].every(Number.isFinite), f.name); } });
test('older entries of built-in foods are filled in; others count as unknown', () => {
  const e = E('Black beans'), { fi, su, sa, na, ...n } = e.food.n, old = { ...e, food: { ...e.food, n } }; assert.equal(N.sum([old]).fi, 7.5);
  const s = N.sum([e, { ...e, food: { ...e.food, id: 'u5', n } }]); assert.equal(s.known.fi, 0.5); assert.equal(s.known.p, 1);
});
test('needs three full days and leaves today out', () => {
  assert.equal(N.analyze({ '2026-12-30': [E('Pizza', 6)], '2026-12-29': [E('Pizza', 6)], '2026-12-28': [E('Pizza', 6)], '2026-12-27': [E('Apple')] }, o).ready, false);
});
test('finds low fiber, high sodium and sugary drinks from what was eaten', () => {
  const a = N.analyze(week([E('Bacon', 6), E('Pizza', 4), E('Cola', 2)]), o), ids = a.tips.map(t => t.id); assert.ok(ids.includes('fi') && ids.includes('na') && ids.length === 3, ids.join());
  assert.match(a.tips.find(t => t.id === 'na').body, /Pizza, cheese and Bacon, cooked make up \d+%/);
  assert.ok(N.analyze(week([E('Cola', 3), E('Pasta', 6), E('Chicken breast', 4), E('Broccoli', 4)]), o).tips.some(t => t.id === 'su'));
});
test('no meat logged means no meat suggested, and turned-down foods stay out', () => {
  const l = week([E('Pasta', 6), E('Olive oil', 3)]), p = x => N.analyze(l, { ...o, ...x }).tips.find(t => t.id === 'p').add.map(i => i.food.name);
  assert.ok(!p({}).some(n => /Chicken|Tuna|Shrimp/.test(n))); assert.ok(!p({ skip: ['Tofu, firm'] }).includes('Tofu, firm'));
});
test('unknown fiber is never called low, and a good diet gets no tips', () => {
  const x = week([E('Pizza', 6)].map(e => ({ ...e, food: { ...e.food, id: 'u1', n: { ...e.food.n, fi: null } } }))); assert.ok(!N.analyze(x, o).tips.some(t => t.id === 'fi'));
  const a = N.analyze(week([E('Chicken breast', 4), E('Black beans', 3), E('Brown rice', 2), E('Apple', 2), E('Almonds', 1)]), o); assert.deepEqual(a.tips, []); assert.ok(a.wins.includes('fiber'));
});
test('eating far too little is said first and kindly', () => assert.equal(N.analyze(week([E('Pasta', 5)]), o).tips[0].id, 'under'));
test('old foods are looked up in one USDA request', async () => {
  const urls = []; globalThis.fetch = async u => { urls.push(u); return { ok: true, json: async () => [{ fdcId: 7, description: 'x', foodNutrients: [{ nutrient: { id: 1008 }, amount: 50 }, { nutrient: { id: 1079 }, amount: 4 }] }] }; };
  assert.equal((await refill(['u7', 'u8', 'c1'], '')).get('u7').fi, 4); assert.equal(urls.length, 1);
});
test('just over a limit is neither a tip nor on track', () => { const a = N.analyze(week([E('Cheddar', 3), E('Chicken breast', 4), E('Brown rice', 4)]), o); assert.ok(a.avg.sa > a.goals.sa && a.avg.sa < a.goals.sa * 1.1, String(a.avg.sa)); assert.ok(!a.wins.includes('saturated fat') && !a.tips.some(t => t.id === 'sa')); });
