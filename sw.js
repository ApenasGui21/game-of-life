const prefix = 'gol:' + self.registration.scope + ':';
const cacheName = prefix + 'v80';
const assets = [
  './', './index.html', './style.css', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
  './icons/apple-touch.png', './src/app.js', './src/view.js', './src/model.js',
  './src/photos.js', './src/config.js', './src/storage.js', './src/titles.js',
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    assets.map(asset => new Request(new URL(asset, self.registration.scope), { cache: 'reload' })),
  )));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const { request } = event;
  const scope = self.registration.scope;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(scope)) return;
  if (request.mode === 'navigate') {
    const path = url.origin + url.pathname;
    if (path !== scope && path !== scope + 'index.html') return;
    event.respondWith(caches.open(cacheName).then(async cache =>
      (await cache.match(new URL('./index.html', scope))) || fetch(request)));
    return;
  }
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(request)) || fetch(request)));
});
