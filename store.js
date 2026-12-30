// Small IndexedDB key-value store. Always written first; sync.js copies from here.
const open = () => new Promise((ok, no) => {
  const q = indexedDB.open('plate-and-rack', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('kv');
  q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
});
let dbp;
const tx = async (mode, fn) => {
  const db = await (dbp ||= open());
  return new Promise((ok, no) => { const t = db.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); });
};
export async function loadAll() {
  const out = {};
  await tx('readonly', s => { const q = s.openCursor(); q.onsuccess = () => { const c = q.result; if (c) { out[c.key] = c.value; c.continue(); } }; });
  return out;
}
export const put = (k, v) => tx('readwrite', s => s.put(v, k));
export const putMany = o => tx('readwrite', s => { for (const k in o) if (o[k] === undefined) s.delete(k); else s.put(o[k], k); });
export const del = k => tx('readwrite', s => s.delete(k));
export const replaceAll = o => tx('readwrite', s => { s.clear(); for (const k in o) s.put(o[k], k); });
