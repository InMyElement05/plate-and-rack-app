import test from 'node:test';
import assert from 'node:assert/strict';
import { merge, mergePic, toDocs, fromDoc, pack } from '../merge.js';
const e = (id, k = 1) => ({ id, k }), ids = a => a.map(x => x.id).join('');
test('both devices add: both kept', () => assert.equal(ids(merge('day-2026-01-01', [e('a')], [e('a'), e('b')], [e('a'), e('c')])), 'acb'));
test('delete on one side sticks, edit beats delete', () => {
  assert.equal(ids(merge('day-2026-01-01', [e('a'), e('b')], [e('b')], [e('a'), e('b'), e('c')])), 'bc');
  assert.equal(merge('day-2026-01-01', [e('a')], [], [e('a', 9)])[0].k, 9);
});
test('weights and settings merge by field; first sign-in takes the cloud settings unless only this device changed them', () => {
  assert.deepEqual(merge('weights', { a: 1 }, { a: 1, b: 2 }, { a: 3 }), { a: 3, b: 2 });
  const d = { target: 2000, key: '' };
  assert.deepEqual(merge('settings', d, { target: 1800, key: '' }, { target: 2000, key: 'x' }, true), { target: 1800, key: 'x' });
  assert.equal(merge('settings', d, { target: 1800 }, { target: 1900 }, true).target, 1900);
});
test('recent foods keep the newest first and stay capped', () => {
  const f = n => Array.from({ length: n }, (_, i) => ({ food: { id: 'x' + i } }));
  assert.equal(merge('recent', [], f(50), [{ food: { id: 'z' } }, ...f(20)]).length, 51);
});
test('documents round trip and ignore which sections are open', () => {
  const s = { settings: { target: 1, open: { a: 1 } }, custom: [], recent: [], weights: {}, days: { '2026-01-02': [e('q')] }, workouts: [{ id: 'w', date: '2026-01-05' }, { id: 'v', date: '2026-02-05' }] };
  const d = toDocs(s); assert.equal('open' in d.settings, false); assert.deepEqual(Object.keys(d).slice(4), ['day-2026-01-02', 'wk-2026-01', 'wk-2026-02']);
  fromDoc(s, 'wk-2026-01', []); assert.equal(ids(s.workouts), 'v'); fromDoc(s, 'settings', { target: 5 }); assert.equal(s.settings.open.a, 1);
  assert.equal(pack({ b: 1, a: undefined, c: [{ z: 1, y: 2 }] }), '{"b":1,"c":[{"y":2,"z":1}]}');
});
test('pictures: deletes stick, edits beat deletes, restores survive', () => {
  assert.equal(mergePic('a', '', 'a'), ''); assert.equal(mergePic('a', 'a', ''), ''); // deleted on one side
  assert.equal(mergePic('a', 'b', ''), 'b'); assert.equal(mergePic('a', '', 'b'), 'b'); // edited elsewhere
  assert.equal(mergePic(undefined, 'a', ''), 'a'); assert.equal(mergePic(undefined, '', 'a'), 'a'); // no history
  assert.equal(mergePic('a', 'b', 'c'), 'b');
});
