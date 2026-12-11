// Offline support. Bump CACHE whenever app files change.
const CACHE = 'mrs-parts-v12';
const CORE = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/ask.js', 'js/bg.js', 'js/catalog.js', 'js/cloud.js', 'js/db.js', 'js/data.js', 'js/icons.js', 'js/prices.js', 'js/quick.js', 'js/search.js', 'js/tools.js', 'js/ui.js',
  'manifest.webmanifest', 'img/logo-mark.png', 'img/icon-192.png', 'img/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin;
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !isFont) return;
  // photos & fonts: cache first. app code: network first so updates arrive.
  if (isFont || url.pathname.includes('/img/')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') caches.open(CACHE).then(c => c.put(req, res.clone()));
      return res;
    })));
    return;
  }
  // 'no-cache' = always ask the server for a newer copy first (never a stale browser copy)
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok) caches.open(CACHE).then(c => c.put(req, res.clone()));
    return res;
  }).catch(() => caches.match(req).then(hit => hit || caches.match('index.html'))));
});
