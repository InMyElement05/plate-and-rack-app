// Runs every 15 minutes or so. Reads each person's reminder settings and log from Firestore and sends what's due.
// This repository is public, so its run logs are too: print counts only, never ids, addresses or anything logged.
import { timely, message, localNow } from '../reminders.js';
import { newKeys, jwt, allowed, send } from './webpush.mjs';

const APP = 'https://inmyelement05.github.io/plate-and-rack-app/', AHEAD = 9;
if (!process.env.FIREBASE_KEY) { console.log('No FIREBASE_KEY secret yet, so there is nothing to do.'); process.exit(0); }
process.on('unhandledRejection', () => { console.log('Stopped by an unexpected error.'); process.exit(1); });
let acct; try { acct = JSON.parse(process.env.FIREBASE_KEY); if (!acct.private_key || !acct.project_id) throw 0; } catch { console.log('FIREBASE_KEY is not a complete service account file. Paste the whole file, braces included.'); process.exit(1); }
const HOST = process.env.FIRESTORE_URL || 'https://firestore.googleapis.com', ROOT = `projects/${acct.project_id}/databases/(default)/documents`, DB = `${HOST}/v1/${ROOT}`;

let token = 'owner';
async function api(url, body, method) {
  const r = await fetch(url, { method: method || (body ? 'POST' : 'GET'), body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token } });
  if (r.status === 404) return null; if (!r.ok) throw Object.assign(new Error('Firestore ' + r.status), { http: r.status }); return r.json();
}
async function login() {
  if (process.env.FIRESTORE_URL) return;
  const now = Math.floor(Date.now() / 1000), assertion = jwt({ alg: 'RS256', typ: 'JWT' }, { iss: acct.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }, acct.private_key);
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(20000), body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  if (!r.ok) throw new Error('Google refused the service account'); token = (await r.json()).access_token;
}
const get = async path => { const d = await api(`${DB}/${path}`); return d && JSON.parse(d.fields?.j?.stringValue || 'null'); };
const set = (path, v) => api(`${DB}/${path}`, { fields: { j: { stringValue: JSON.stringify(v) } } }, 'PATCH');
const list = async (path, q = '') => { const out = []; let page = ''; do { const r = await api(`${DB}/${path}?pageSize=100${q}${page && '&pageToken=' + page}`); out.push(...(r?.documents || [])); page = encodeURIComponent(r?.nextPageToken || ''); } while (page && out.length < 1000); return out; };
const idOf = d => d.name.split('/').pop();

async function person(uid, keys, count) {
  const me = 'users/' + uid;
  if ((await get(me + '/server/push'))?.pub !== keys.pub) await set(me + '/server/push', { pub: keys.pub });
  const devices = (await list(me + '/devices')).map(d => { try { return { id: idOf(d), ...JSON.parse(d.fields.j.stringValue) }; } catch { return null; } }).filter(d => d && allowed(d.endpoint) && d.p256dh && d.auth).slice(0, 10);
  if (!devices.length) return;
  const status = await get(me + '/server/status') || {}, sent = status.sent || {}, hello = status.hello || {};
  const out = async (list, msg) => { let ok = 0; for (const d of list) { let code = 0; try { code = await send(d, msg, keys, APP); } catch { /* counted below */ }
    if (code === 404 || code === 410) { await api(`${DB}/${me}/devices/${d.id}`, null, 'DELETE'); count.gone++; } else if (code >= 200 && code < 300) { ok++; count.sent++; } else { count.failed++; count.codes.push(code); } } return ok; };
  for (const d of devices) if (!hello[d.id] && await out([d], { title: 'Reminders are on', body: 'This is what they’ll look like.', tab: 'settings', tag: 'hello' })) hello[d.id] = 1;
  const save = () => set(me + '/server/status', { at: Date.now(), sent, hello: Object.fromEntries(devices.filter(d => hello[d.id]).map(d => [d.id, 1])) });
  await save();

  const tz = devices.sort((a, b) => (b.at || 0) - (a.at || 0))[0].tz; // the device used most recently
  const read = async () => { try { return { now: localNow(tz), notify: (await get(me + '/log/settings'))?.notify }; } catch (e) { if (e instanceof RangeError) return null; throw e; } };
  const first = await read(); if (!first) return;
  for (const { id, wait } of timely(first.notify, first.now, sent, AHEAD).sort((a, b) => a.wait - b.wait)) {
    const c = localNow(tz), r = timely(first.notify, c, sent, AHEAD).find(x => x.id === id); if (!r) continue;
    if (r.wait) await new Promise(ok => setTimeout(ok, r.wait * 60000 - new Date().getSeconds() * 1000));
    const { now, notify } = await read(); // things may have been logged, or switched off, while waiting
    if (!timely(notify, now, sent).some(x => x.id === id)) continue;
    const log = new Map(), days = async (n) => { for (let i = 0; i <= n; i++) { const d = new Date(Date.parse(now.date + 'T12:00:00Z') - i * 864e5).toISOString().slice(0, 10); if (!log.has(d)) log.set(d, await get(`${me}/log/day-${d}`) || []); if (id === 'day' && i && !log.get(d).length) break; } };
    await days(id === 'week' ? 6 : id === 'day' ? 400 : 0);
    const month = now.date.slice(0, 7), prev = new Date(Date.parse(month + '-01T12:00:00Z') - 864e5).toISOString().slice(0, 7);
    const data = { day: d => log.get(d) || [], weights: id === 'weigh' ? await get(me + '/log/weights') || {} : {},
      workouts: ['lift', 'week'].includes(id) ? [...await get(`${me}/log/wk-${month}`) || [], ...await get(`${me}/log/wk-${prev}`) || []] : [],
      pics: id === 'pic' ? (await list(me + '/pics', '&mask.fieldPaths=m')).map(d => d.fields?.m?.stringValue).filter(Boolean).map(m => JSON.parse(m).date) : [] };
    const msg = message(id, now, data);
    sent[id] = now.date; await save(); // recorded first, so a crash can't send the same reminder twice
    if (msg) await out(devices, { ...msg, tag: id });
  }
}

try {
  await login();
  let keys = await get('server/push'); if (!keys?.priv) { keys = newKeys(); await set('server/push', keys); }
  const people = (await list('users', '&showMissing=true&mask.fieldPaths=j')).slice(0, 20), count = { sent: 0, failed: 0, gone: 0, codes: [] };
  const done = await Promise.allSettled(people.map(p => person(idOf(p), keys, count)));
  const bad = done.filter(d => d.status === 'rejected').length;
  console.log(`Checked ${people.length}, sent ${count.sent}, failed ${count.failed}${count.codes.length ? ` (${[...new Set(count.codes)].join(', ')})` : ''}, removed ${count.gone}${bad ? `, errors ${bad}` : ''}.`);
  process.exit(bad ? 1 : 0);
} catch (e) { console.log(e.http || /refused/.test(e.message) ? e.message : 'Could not reach Firebase.'); process.exit(1); }
