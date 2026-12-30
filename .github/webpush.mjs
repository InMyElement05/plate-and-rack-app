// Web Push without dependencies: payload encryption (RFC 8291, aes128gcm) and VAPID (RFC 8292).
import crypto from 'node:crypto';
const b64 = b => Buffer.from(b).toString('base64url'), un = s => Buffer.from(s, 'base64url');
const hkdf = (salt, key, info, n) => Buffer.from(crypto.hkdfSync('sha256', key, salt, info, n));

export function encrypt(text, { p256dh, auth }, salt = crypto.randomBytes(16), priv) {
  const me = crypto.createECDH('prime256v1'); if (priv) me.setPrivateKey(priv); else me.generateKeys();
  const them = un(p256dh), mine = me.getPublicKey();
  const ikm = hkdf(un(auth), me.computeSecret(them), Buffer.concat([Buffer.from('WebPush: info\0'), them, mine]), 32);
  const c = crypto.createCipheriv('aes-128-gcm', hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12));
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([mine.length]), mine, body]);
}
export function newKeys() { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { pub: b64(e.getPublicKey()), priv: b64(Buffer.concat([Buffer.alloc(32), e.getPrivateKey()]).subarray(-32)) }; }
export function jwt(header, claims, key, opts = {}) {
  const head = `${b64(JSON.stringify(header))}.${b64(JSON.stringify(claims))}`;
  return `${head}.${b64(crypto.sign('sha256', Buffer.from(head), { key, ...opts }))}`;
}
export function vapid(endpoint, { pub, priv }, sub, now = Date.now()) {
  const p = un(pub), key = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(p.subarray(1, 33)), y: b64(p.subarray(33)), d: priv } });
  return `vapid t=${jwt({ typ: 'JWT', alg: 'ES256' }, { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 43200, sub }, key, { dsaEncoding: 'ieee-p1363' })}, k=${pub}`;
}
// Only real push services, so a stored address can't point this job anywhere else.
export const allowed = url => { try { const u = new URL(url); return u.protocol === 'https:' && !u.port && /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)+notify\.windows\.com)$/.test(u.hostname); } catch { return false; } };
export const send = (sub, msg, keys, from) => fetch(sub.endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000), body: encrypt(JSON.stringify(msg), sub), headers: { authorization: vapid(sub.endpoint, keys, from), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '3600', urgency: 'normal' } }).then(r => r.status);
