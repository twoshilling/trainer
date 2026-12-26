/* Keeps a full copy of the Spanish trainer on the device so it opens with no connection.
   Every request is answered from the saved copy first; a fresh copy is fetched in the background when online.
   The lessons come the other way round: from the site, and from the saved copy if that takes over 2 seconds.
   Progress goes to another site and is never saved here. */
var CACHE = 'espanol-v8';
var FILES = ["./", "index.html", "lessons.json", "engine.js", "manifest.webmanifest", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "fonts/source-sans-3-latin-400-normal.woff2", "fonts/source-sans-3-latin-ext-400-normal.woff2", "fonts/source-sans-3-latin-500-normal.woff2", "fonts/source-sans-3-latin-ext-500-normal.woff2", "fonts/source-sans-3-latin-600-normal.woff2", "fonts/source-sans-3-latin-ext-600-normal.woff2", "fonts/source-sans-3-latin-700-normal.woff2", "fonts/source-sans-3-latin-ext-700-normal.woff2", "fonts/bodoni-moda-latin-500-normal.woff2", "fonts/bodoni-moda-latin-700-normal.woff2", "fonts/bodoni-moda-latin-500-italic.woff2", "fonts/bodoni-moda-latin-700-italic.woff2", "fonts/spline-sans-mono-latin-500-normal.woff2", "fonts/spline-sans-mono-latin-600-normal.woff2"];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k.indexOf('espanol-') === 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (/\/trainer\/spanish\/lessons\.json$/.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(CACHE).then(function (c) {
      var fresh = fetch(e.request.url, { cache: 'no-cache' }).then(function (res) { if (!res.ok) throw new Error(res.status); return res.clone().json().then(function () { c.put(e.request, res.clone()); return res; }); });
      var saved = new Promise(function (ok) { setTimeout(ok, 2000); }).then(function () { return c.match(e.request); }).then(function (hit) { return hit || fresh; });
      return Promise.race([fresh, saved]).catch(function () { return c.match(e.request); });
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (hit) {
      var fresh = fetch(e.request).then(function (res) { if (res && res.ok) c.put(e.request, res.clone()); return res; });
      if (hit) { fresh.catch(function () {}); return hit; }
      return fresh;
    });
  }));
});
