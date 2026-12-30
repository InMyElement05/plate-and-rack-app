// Firebase over its plain web API: email sign-in and one Firestore collection per user.
// These values identify the project and are public by design; firestore.rules protects the data.
export const PROJECT = { key: 'AIzaSyCgBG5XOg-4oQVlipbhlr4gUUXBXBMmGL4', id: 'plat-and-rack' };
const ID = 'https://identitytoolkit.googleapis.com/v1/accounts', TOKEN = 'https://securetoken.googleapis.com/v1/token';
const ROOT = `projects/${PROJECT.id}/databases/(default)/documents`, DB = 'https://firestore.googleapis.com/v1/' + ROOT;

async function call(url, body, token, ms = 20000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms), form = typeof body === 'string';
  try {
    const r = await fetch(url, { method: 'POST', signal: c.signal, body: form ? body : JSON.stringify(body), headers: { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json', ...(token && { authorization: 'Bearer ' + token }) } });
    const j = await r.json().catch(() => ({})), e = (Array.isArray(j) ? j[0] : j)?.error;
    if (!r.ok || e) throw Object.assign(new Error(e?.message || 'HTTP ' + r.status), { code: e?.status || r.status, http: r.status });
    return j;
  } finally { clearTimeout(t); }
}
export async function signIn(email, password) {
  const j = await call(`${ID}:signInWithPassword?key=${PROJECT.key}`, { email, password, returnSecureToken: true });
  return { uid: j.localId, email: j.email, refresh: j.refreshToken, token: j.idToken, until: Date.now() + j.expiresIn * 1000 };
}
export const resetPassword = email => call(`${ID}:sendOobCode?key=${PROJECT.key}`, { requestType: 'PASSWORD_RESET', email });
export async function fresh(a) {
  if (a.token && a.until - Date.now() > 120000) return a;
  const j = await call(`${TOKEN}?key=${PROJECT.key}`, new URLSearchParams({ grant_type: 'refresh_token', refresh_token: a.refresh }).toString());
  return { ...a, refresh: j.refresh_token, token: j.id_token, until: Date.now() + j.expires_in * 1000 };
}
// Documents changed since the cursor, oldest first.
export async function pull(a, cursor) {
  const rows = await call(`${DB}/users/${a.uid}:runQuery`, { structuredQuery: { from: [{ collectionId: 'log' }], where: since(cursor), orderBy: [{ field: { fieldPath: 'u' } }] } }, a.token);
  return rows.filter(r => r.document).map(({ document: d }) => ({ id: d.name.split('/').pop(), json: d.fields.j.stringValue, u: d.fields.u.timestampValue, v: d.updateTime }));
}
// All or nothing. Refused if another device changed any of these documents first.
export async function push(a, docs) {
  const j = await call(`${DB}:commit`, { writes: docs.map(d => ({ update: { name: `${ROOT}/users/${a.uid}/log/${d.id}`, fields: { j: { stringValue: d.json } } }, updateTransforms: [{ fieldPath: 'u', setToServerValue: 'REQUEST_TIME' }], currentDocument: d.v ? { updateTime: d.v } : { exists: false } })) }, a.token);
  return j.writeResults.map((w, i) => ({ ...docs[i], v: w.updateTime || j.commitTime }));
}
// Pictures: one document each, details in m ('' once deleted) and the JPEG in b.
const since = c => ({ fieldFilter: { field: { fieldPath: 'u' }, op: 'GREATER_THAN', value: { timestampValue: c || '1970-01-01T00:00:00Z' } } });
export async function pullPics(a, cursor) {
  const rows = await call(`${DB}/users/${a.uid}:runQuery`, { structuredQuery: { select: { fields: [{ fieldPath: 'm' }, { fieldPath: 'u' }] }, from: [{ collectionId: 'pics' }], where: since(cursor), orderBy: [{ field: { fieldPath: 'u' } }] } }, a.token);
  return rows.filter(r => r.document).map(({ document: d }) => ({ id: d.name.split('/').pop(), m: d.fields.m.stringValue, u: d.fields.u.timestampValue, v: d.updateTime }));
}
export async function getPic(a, id) {
  const [r] = await call(DB + ':batchGet', { documents: [`${ROOT}/users/${a.uid}/pics/${id}`], mask: { fieldPaths: ['b'] } }, a.token, 90000);
  const b = r.found?.fields?.b?.bytesValue;
  return b && new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'image/jpeg' });
}
const base64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(b); });
// Pass a blob for a new picture, null to change only the details. Empty details remove the image too.
export async function putPic(a, { id, m, v }, blob) {
  const fields = { m: { stringValue: m } }; if (blob) fields.b = { bytesValue: await base64(blob) };
  const j = await call(DB + ':commit', { writes: [{ update: { name: `${ROOT}/users/${a.uid}/pics/${id}`, fields }, ...(m && !blob && { updateMask: { fieldPaths: ['m'] } }), updateTransforms: [{ fieldPath: 'u', setToServerValue: 'REQUEST_TIME' }], currentDocument: v ? { updateTime: v } : { exists: false } }] }, a.token, 90000);
  return j.writeResults[0].updateTime || j.commitTime;
}
// Small one-off documents under this person's own space, such as devices/… and server/….
export const getDoc = async (a, path) => { const [r] = await call(DB + ':batchGet', { documents: [`${ROOT}/users/${a.uid}/${path}`] }, a.token); return r.found ? JSON.parse(r.found.fields.j.stringValue) : null; };
export const setDoc = (a, path, v) => call(DB + ':commit', { writes: [{ update: { name: `${ROOT}/users/${a.uid}/${path}`, fields: { j: { stringValue: JSON.stringify(v) } } } }] }, a.token);
export const delDoc = (a, path) => call(DB + ':commit', { writes: [{ delete: `${ROOT}/users/${a.uid}/${path}` }] }, a.token);
export const isConflict = e => ['ABORTED', 'FAILED_PRECONDITION', 'ALREADY_EXISTS', 'NOT_FOUND'].includes(e.code);
export const isSignedOut = e => e.http === 401 || /TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN|INVALID_GRANT/.test(e.message);
export const explain = e => /INVALID_LOGIN|INVALID_PASSWORD|EMAIL_NOT_FOUND|INVALID_EMAIL/.test(e.message) ? 'That email and password don’t match.'
  : /TOO_MANY/.test(e.message) ? 'Too many tries. Wait a few minutes and try again.' : e.code === 'RESOURCE_EXHAUSTED' ? 'The free daily limit is used up. Syncing picks up again tomorrow.'
  : e.name === 'QuotaExceededError' ? 'This device is out of space.' : isSignedOut(e) ? 'Please sign in again.' : e.http ? 'The cloud refused the request. Try again later.' : 'No connection. Your changes are saved here and will sync later.';
