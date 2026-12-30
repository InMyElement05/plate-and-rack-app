import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { timely, message, prefs, localNow } from '../reminders.js';
import { encrypt, newKeys, vapid, allowed } from '../.github/webpush.mjs';
const D = (days = {}, o = {}) => ({ day: d => days[d] || [], weights: {}, workouts: [], pics: [], ...o }), now = { date: '2026-12-30', min: 20 * 60 + 35, dow: 3 };
test('due: right time, right day, once, not hours late', () => {
  const ids = (n, s, a) => timely({ lift: { on: true, time: '20:30', days: [3] } }, { ...now, ...n }, s, a).map(x => x.id);
  assert.deepEqual(ids({}), ['day', 'lift']); assert.deepEqual(ids({ dow: 4 }), ['day']); assert.deepEqual(ids({ min: 1229 }), []); assert.deepEqual(ids({ min: 1225 }, {}, 9), ['day', 'lift']);
  assert.deepEqual(ids({}, { day: '2026-12-30' }), ['lift']); assert.deepEqual(ids({}, { day: '2026-12-29' }), ['day', 'lift']); assert.deepEqual(ids({ min: 1380 }), []);
  assert.deepEqual(timely({ day: { on: false } }, now), []); assert.equal(prefs({ day: { on: true, time: '99:99' } }).day.time, '20:30');
});
test('messages only when something is missing', () => {
  const e = [{ meal: 0 }];
  assert.equal(message('meal0', now, D({ '2026-12-30': e })), null); assert.match(message('meal1', now, D({ '2026-12-30': e })).title, /lunch/);
  assert.equal(message('day', now, D({ '2026-12-30': e })), null); assert.match(message('day', now, D({ '2026-12-29': e, '2026-12-28': e, '2026-12-27': e })).title, /3-day/);
  assert.equal(message('lift', now, D({}, { workouts: [{ date: now.date }] })), null); assert.equal(message('weigh', now, D({}, { weights: { [now.date]: 190 } })), null);
  assert.equal(message('pic', now, D()), null); assert.equal(message('pic', now, D({}, { pics: ['2026-12-10'] })), null); assert.ok(message('pic', now, D({}, { pics: ['2026-12-02'] })));
  assert.match(message('week', now, D({ '2026-12-30': e, '2026-12-24': e, '2026-12-23': e }, { workouts: [{ date: '2026-12-29' }] })).body, /2 of 7 days, 1 workout\./);
});
test('local time follows the phone, across midnight and clock changes', () => {
  assert.deepEqual(localNow('America/Los_Angeles', new Date('2026-12-31T04:30:00Z')), { date: '2026-12-30', min: 1230, dow: 3 });
  assert.equal(localNow('America/Chicago', new Date('2026-03-08T08:30:00Z')).min, 210); assert.throws(() => localNow('Nope/Nope'), RangeError);
});
test('push encryption matches the RFC 8291 example', () => {
  const out = encrypt('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url'), Buffer.from('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', 'base64url'));
  assert.equal(out.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('push signature verifies and addresses are limited to push services', () => {
  const k = newKeys(), v = vapid('https://web.push.apple.com/abc', k, 'https://x.example'), [h, c, s] = v.match(/t=([^,]+)/)[1].split('.'), p = Buffer.from(k.pub, 'base64url');
  const key = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: p.subarray(1, 33).toString('base64url'), y: p.subarray(33).toString('base64url') } });
  assert.ok(crypto.verify('sha256', Buffer.from(h + '.' + c), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))); assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, 'https://web.push.apple.com');
  for (const u of ['https://web.push.apple.com/x', 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/x', 'https://wns2-by3p.notify.windows.com/x']) assert.ok(allowed(u), u);
  for (const u of ['http://fcm.googleapis.com/x', 'https://evilpush.apple.com.evil.com/', 'https://evilpush.apple.com/x', 'https://localhost/', 'https://fcm.googleapis.com:444/', 'nope']) assert.ok(!allowed(u), u);
});
