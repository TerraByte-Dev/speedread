// revision and assets are prepended by the web build. Cache only this reader's static files.
const prefix='velocireader:'+self.registration.scope+':';
const cacheName=prefix+revision;
const urls=assets.map(file => new URL(file,self.registration.scope).href);
self.addEventListener('install',event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(urls)));
});
self.addEventListener('activate',event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key!==cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event => {
  if (event.request.method!=='GET') return;
  const url=event.request.url===self.registration.scope ? self.registration.scope+'index.html' : event.request.url;
  if (urls.includes(url)) event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(url)) || fetch(event.request)));
});
