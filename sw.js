// App shell works offline; updates arrive on the next open. Food searches are never cached here.
const V = 'par-9';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'core.js', 'data.js', 'art.js', 'demo.js', 'merge.js', 'cloud.js', 'sync.js', 'store.js', 'foods-api.js', 'manifest.webmanifest', 'vendor/zxing.min.js', 'icons/icon-192.png',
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
