import test from 'node:test';
import assert from 'node:assert/strict';
import { ids, frames, demo } from '../demo.js';
import { EXERCISES } from '../data.js';
test('every exercise has a demo that moves, loops and stays in the picture', () => {
  assert.deepEqual(EXERCISES.map(e => e.id).filter(i => !ids.includes(i)), []);
  assert.deepEqual(ids.filter(i => !EXERCISES.some(e => e.id === i)), []);
  for (const id of ids) {
    const f = frames(id), h = demo(id, 'x'), box = h.match(/viewBox="([^"]+)/)[1].split(' ').map(Number);
    assert.ok(!/NaN|undefined/.test(h), id); assert.notDeepEqual(f[0], f[8], id); assert.deepEqual(f[0], f.at(-1), id);
    for (const [i, [c]] of f[0].entries()) assert.ok(f.every(x => x[i][0] === c && x[i][1].replace(/[^A-Za-z]/g, '') === f[0][i][1].replace(/[^A-Za-z]/g, '')), id + ' keeps its shape');
    for (const [, d] of f.flat()) for (const m of d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) assert.ok(+m[1] >= 0 && +m[1] <= 122 && +m[2] >= box[1] && +m[2] <= box[1] + box[3], `${id} off the edge: ${m[0]}`);
  }
});
