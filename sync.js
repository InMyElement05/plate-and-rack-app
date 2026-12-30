// Keeps this device and the cloud in step. The device copy is always written first.
import * as Cloud from './cloud.js';
import { merge, mergePic, pack, toDocs, fromDoc, localKey, known, empty } from './merge.js';
import { put, putMany, del } from './store.js';

export const status = { auth: null, busy: false, error: '', at: 0, left: 0 };
let app, meta = { cursor: '', auth: null, at: 0 }, base = {}, timer, again = false, first = {}, pics = { cursor: '', base: {} };
const PAUSE = new Error('paused');
const stored = () => ({ ...meta, auth: meta.auth && { ...meta.auth, token: '', until: 0 } });
const saveMeta = () => put('sync', stored());

// app: { state(), apply(state, localKeys) -> records to store, changed(), status(), blocked(), defaults,
//   pics() -> [{ id, blob, ... }], picMeta(p) -> text, okPic(id, text), applyPic(id, text, blob) -> record to store, fit(blob) -> blob under 1 MB }
export function start(a, saved) {
  app = a; first = JSON.parse(pack(toDocs({ ...a.defaults, days: {}, workouts: [] }).settings));
  if (saved.sync) meta = saved.sync;
  if (saved.pics) pics = saved.pics;
  for (const k in saved) if (k.startsWith('base:')) base[k.slice(5)] = saved[k];
  status.auth = meta.auth; status.at = meta.at;
  addEventListener('online', () => soon(500));
  document.addEventListener('visibilitychange', () => soon(document.hidden ? 0 : 300));
  setInterval(() => { if (!document.hidden) soon(0); }, 60000);
  soon(300);
}
export function soon(ms = 2500) { if (!meta.auth) return; clearTimeout(timer); timer = setTimeout(() => run(), ms); }

const dirty = () => {
  const docs = toDocs(app.state()), out = [];
  for (const id of new Set([...Object.keys(docs), ...Object.keys(base)])) {
    const json = pack(docs[id] ?? empty(id)), b = base[id];
    if (b ? b.s === json : json === pack(id === 'settings' ? first : empty(id))) continue;
    out.push({ id, json, v: b?.v });
  }
  return out;
};
export const unsynced = () => meta.auth ? dirty().length + dirtyPics().length : 0;

// Look back a minute: a slower write from another device can land with a slightly older time.
const back = c => c && new Date(Date.parse(c) - 60000).toISOString();
// Everything between reading the app's state and handing it back runs without a pause, so an edit
// can't slip in between. One transaction stores the merged data and its history together.
async function pullAll() {
  const rows = await Cloud.pull(meta.auth, back(meta.cursor));
  if (app.blocked()) throw PAUSE;
  const touched = new Set(), state = app.state(), docs = toDocs(state), out = {};
  for (const r of rows) {
    if (r.u > meta.cursor) meta.cursor = r.u;
    if (!known(r.id) || base[r.id]?.v === r.v) continue;
    const b = base[r.id], remote = JSON.parse(r.json), local = docs[r.id] ?? empty(r.id);
    const merged = merge(r.id, b ? JSON.parse(b.s) : r.id === 'settings' ? first : empty(r.id), local, remote, r.id === 'settings' && !b);
    if (pack(merged) !== pack(local)) { fromDoc(state, r.id, merged); touched.add(localKey(r.id)); }
    out['base:' + r.id] = base[r.id] = { s: pack(remote), v: r.v };
  }
  if (touched.size) Object.assign(out, app.apply(state, [...touched]));
  if (Object.keys(out).length) await putMany({ ...out, sync: stored() });
  return touched.size > 0;
}
async function pushAll() {
  const list = dirty();
  while (list.length) {
    let n = 0, size = 0; while (n < list.length && n < 200 && (size += list[n].json.length) < 4e6 || !n) n++;
    for (const d of await Cloud.push(meta.auth, list.splice(0, n))) { base[d.id] = { s: d.json, v: d.v }; await put('base:' + d.id, base[d.id]); }
  }
}
const localPics = () => new Map(app.pics().map(p => [p.id, p]));
const dirtyPics = () => {
  const mine = localPics();
  return [...new Set([...mine.keys(), ...Object.keys(pics.base)])].map(id => ({ id, p: mine.get(id), m: mine.has(id) ? app.picMeta(mine.get(id)) : '', b: pics.base[id] })).filter(x => x.m !== (x.b?.s ?? ''));
};
// One picture at a time, so a dropped connection keeps what already arrived. Steps aside when the log has news.
async function syncPics() {
  let changed = false;
  const rows = (await Cloud.pullPics(meta.auth, back(pics.cursor))).filter(r => pics.base[r.id]?.v !== r.v && app.okPic(r.id, r.m));
  for (const [i, r] of rows.entries()) {
    const want = () => { const p = localPics().get(r.id), l = p ? app.picMeta(p) : ''; return { p, l, m: mergePic(pics.base[r.id]?.s, l, r.m) }; };
    let w = want(), blob;
    status.left = rows.length - i;
    if (w.m && !w.p) { app.status(); blob = await Cloud.getPic(meta.auth, r.id); w = want(); if (w.m && !w.p && !blob) continue; }
    if (app.blocked()) { status.left = 0; throw PAUSE; }
    const out = {};
    if (w.m !== w.l) { out['photo:' + r.id] = app.applyPic(r.id, w.m, blob); changed = true; }
    pics.base[r.id] = { s: r.m, v: r.v }; if (r.u > pics.cursor) pics.cursor = r.u;
    await putMany({ ...out, pics });
    if (again) break;
  }
  for (let list = again ? [] : dirtyPics(); list.length; list = dirtyPics()) {
    if (app.blocked()) { status.left = 0; throw PAUSE; }
    const { id, p, m, b } = list[0]; status.left = list.length; app.status();
    const v = await Cloud.putPic(meta.auth, { id, m, v: b?.v }, m && !b?.s ? await app.fit(p.blob) : null);
    pics.base[id] = { s: m, v }; await put('pics', pics);
    if (again) break;
  }
  status.left = dirtyPics().length;
  return changed;
}
export async function run(withPics = true) {
  clearTimeout(timer);
  if (!meta.auth) return false;
  if (status.busy) { again = true; return false; }
  if (app.blocked()) { soon(3000); return false; }
  status.busy = true; let changed = false, ok = false; const uid = meta.auth.uid;
  try {
    const a = await Cloud.fresh(meta.auth); if (meta.auth?.uid !== uid) return false;
    if (a.refresh !== meta.auth.refresh) { meta.auth = a; await saveMeta(); } meta.auth = a;
    for (let i = 0; ; i++) {
      changed = await pullAll() || changed;
      try { await pushAll(); break; } catch (e) { if (!Cloud.isConflict(e) || i > 3) throw e; if (i) meta.cursor = ''; }
    }
    if (withPics) for (let i = 0; ; i++) {
      try { changed = await syncPics() || changed; break; } catch (e) { if (!Cloud.isConflict(e) || i > 2) throw e; pics.cursor = ''; }
    } else again = true;
    status.error = ''; status.at = meta.at = Date.now(); await saveMeta(); ok = !status.left;
  } catch (e) {
    if (e === PAUSE) soon(3000); else status.error = Cloud.explain(e);
    if (meta.auth && Cloud.isSignedOut(e)) { meta.auth = null; status.auth = null; await saveMeta().catch(() => {}); }
  } finally { status.busy = false; if (changed) app.changed(); app.status(); if (again) { again = false; soon(500); } }
  return ok;
}
export async function signIn(email, password) {
  const a = await Cloud.signIn(email, password);
  if (meta.uid && meta.uid !== a.uid) { for (const id in base) await del('base:' + id); base = {}; meta.cursor = ''; pics = { cursor: '', base: {} }; await del('pics'); }
  meta.auth = a; meta.uid = a.uid; status.auth = a; status.error = ''; await saveMeta();
  return run(false); // pictures follow in the background
}
export async function signOut() { clearTimeout(timer); meta.auth = null; status.auth = null; status.error = ''; status.left = 0; await saveMeta(); }
// After a restore or a wipe the history no longer matches, so the next sync combines both copies.
export const forgetHistory = () => ({ sync: { ...stored(), cursor: '' } });
const signed = async () => { if (!meta.auth) throw new Error('Sign in to sync first.'); const uid = meta.auth.uid, a = await Cloud.fresh(meta.auth); if (meta.auth?.uid === uid) { meta.auth = a; await saveMeta(); } return a; };
export const getDoc = async path => Cloud.getDoc(await signed(), path);
export const setDoc = async (path, v) => Cloud.setDoc(await signed(), path, v);
export const delDoc = async path => Cloud.delDoc(await signed(), path);
export { resetPassword, explain } from './cloud.js';
