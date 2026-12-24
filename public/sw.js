// Keeps the app shell and voice previews available offline. Generating audio always needs the network.
const V = 'ttv-2';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(V).then((c) => c.addAll(['/']).catch(() => {}))); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request; const u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (r.mode === 'navigate') { e.respondWith(fetch(r).then((x) => { const c = x.clone(); caches.open(V).then((k) => k.put('/', c)); return x; }).catch(() => caches.match('/'))); return; }
  if (/^\/(samples|screenshots|_next\/static|icon)/.test(u.pathname) || u.pathname === '/manifest.webmanifest') {
    e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((x) => { if (x.ok && r.headers.get('range') === null) { const c = x.clone(); caches.open(V).then((k) => k.put(r, c)); } return x; })));
  }
});
