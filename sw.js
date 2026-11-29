/* CalTrack service worker — app shell works offline.
 * API calls (Open Food Facts, AI) always go to the network. */
const CACHE = "caltrack-v1";
const SHELL = [
  "./",
  "./index.html",
  "./css/style.css",
  "./js/foods.js",
  "./js/parser.js",
  "./js/off.js",
  "./js/app.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  if (url.hostname === "world.openfoodfacts.org" || url.hostname === "api.mistral.ai" || url.hostname === "api.openai.com") {
    return; /* always live network */
  }
  if (url.origin === self.location.origin || url.hostname === "unpkg.com") {
    /* stale-while-revalidate for the shell and CDN assets */
    event.respondWith(
      caches.open(CACHE).then(function (cache) {
        return cache.match(event.request).then(function (cached) {
          const fetched = fetch(event.request).then(function (response) {
            if (response && response.ok) cache.put(event.request, response.clone());
            return response;
          }).catch(function () { return cached; });
          return cached || fetched;
        });
      })
    );
  }
});
