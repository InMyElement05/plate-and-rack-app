// App shell works offline; updates arrive on the next open. Food searches are never cached here.
const V = 'par-11';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'core.js', 'data.js', 'art.js', 'demo.js', 'push.js', 'reminders.js', 'nutrition.js', 'merge.js', 'cloud.js', 'sync.js', 'store.js', 'foods-api.js', 'manifest.webmanifest', 'vendor/zxing.min.js', 'icons/icon-192.png',
  'fonts/instrument-sans.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x.startsWith('par-')).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
// Reminders. A push must always show something, or phones take the permission away.
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch { /* fall through to the plain message */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Plate and Rack', { body: m.body || '', tag: m.tag || 'par', icon: 'icons/icon-192.png', data: { tab: m.tab || 'today' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const tab = e.notification.data?.tab || 'today';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const c = l[0]; if (c) { c.postMessage({ tab }); return c.focus(); } return self.clients.openWindow('./#' + tab); }));
});
