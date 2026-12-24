// Cache the production shell and its content-hashed bundles, never API responses.
const cacheName = 'resiliencehub-shell-v2';
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const response = await fetch('/index.html', { cache: 'no-store' });
      if (!response.ok) throw new Error('App shell unavailable');
      const html = await response.clone().text();
      const assets = [...html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
      const cache = await caches.open(cacheName);
      await cache.addAll([...new Set(assets), '/manifest.json', '/icon-192.png', '/icon-512.png']);
      await cache.put('/index.html', response);
      await self.skipWaiting();
    })()
  )
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('resiliencehub-') && name !== cacheName) await caches.delete(name);
      }
      await self.clients.claim();
    })()
  )
);
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    url.origin !== self.location.origin ||
    event.request.method !== 'GET' ||
    url.pathname.startsWith('/api/')
  )
    return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/index.html')));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(event.request).then((hit) => hit || fetch(event.request)));
  }
});
