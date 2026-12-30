// This device's side of reminders: permission, the push address, and the message for the settings screen.
import * as Sync from './sync.js';
export const push = { on: false, busy: false, note: '', last: 0 };
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const why = () => ios && !installed() ? 'home' : !able() ? 'no' : Notification.permission === 'denied' ? 'denied' : !Sync.status.auth ? 'sync' : '';
// Not serviceWorker.ready: that waits forever if the worker never started.
const sub = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;
const nameOf = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s.endpoint)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
const register = async s => { const { endpoint, keys } = s.toJSON(); await Sync.setDoc('devices/' + await nameOf(s), { endpoint, p256dh: keys.p256dh, auth: keys.auth, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, at: Date.now() }); };

export async function turnOn() {
  // Ask first: phones only allow the question straight after a tap.
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications weren’t allowed, so reminders are still off.');
  const key = (await Sync.getDoc('server/push'))?.pub;
  if (!key) { await Sync.setDoc('server/ask', { at: Date.now() }); throw new Error('The reminder sender isn’t set up yet.'); } // the note lets the sender find someone with nothing logged yet
  const reg = await navigator.serviceWorker.getRegistration(); if (!reg?.active) throw new Error('The app is still getting ready. Close it, open it again and try once more.');
  const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  let s = await reg.pushManager.getSubscription();
  if (s && s.options.applicationServerKey && String(new Uint8Array(s.options.applicationServerKey)) !== String(raw)) { await s.unsubscribe(); s = null; }
  s ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
  try { await register(s); } catch (e) { await s.unsubscribe().catch(() => {}); throw e; }
  push.on = true;
}
export async function turnOff() {
  if (!able()) return; const s = await sub(); push.on = false; if (!s) return;
  const id = await nameOf(s); await s.unsubscribe(); await Sync.delDoc('devices/' + id).catch(() => {}); // the sender also drops dead addresses
}
// On opening: is this device still signed up, and is the sender still running?
export async function check() {
  if (!able() || !Sync.status.auth) { push.on = false; return; }
  const s = Notification.permission === 'granted' ? await sub() : null; push.on = !!s; if (!s) return;
  await register(s); push.last = (await Sync.getDoc('server/status'))?.at || 0;
}
export const stalled = () => push.on && push.last > 0 && Date.now() - push.last > 864e5;
