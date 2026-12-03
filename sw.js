/* تعليم مصر service worker — offline app shell */
var CACHE = 'talim-v5';
var SHELL = [
  './',
  'index.html',
  'tm-app.js', 'tm-auth.js',
  'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'logo-128.png',
  'cover-1.png', 'cover-2.png', 'cover-3.png', 'cover-4.png', 'cover-5.png', 'cover-6.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })
  );
});
self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      return hit || fetch(e.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        return res;
      }).catch(function () { return hit; });
    })
  );
});
