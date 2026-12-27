import test from 'node:test';
import assert from 'node:assert/strict';
import { searchUSDA } from '../foods-api.js';
test('USDA search retries without the Survey dataset after a 400', async () => {
  const urls = [];
  globalThis.fetch = async u => { urls.push(u); return u.includes('Survey') ? { ok: false, status: 400 } : { ok: true, json: async () => ({ foods: [{ fdcId: 1, description: 'Kale', foodNutrients: [{ nutrientId: 1008, value: 35 }] }] }) }; };
  assert.equal((await searchUSDA('kale', '')).length, 1); assert.equal(urls.length, 2);
});
