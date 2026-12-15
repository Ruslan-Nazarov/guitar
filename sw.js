const CACHE_NAME = 'guitar-textbook-v2-20261215';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/main.css',
  './assets/icon.svg',
  './engine/app.js',
  './engine/audio.js',
  './engine/markdown.js',
  './engine/glossary.js',
  './engine/math.js',
  './engine/models.js',
  './engine/storage.js',
  './engine/practice.js',
  './engine/extra-practice.js',
  './content/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('guitar-textbook-') && k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Revalidate online so a newly published revision is not hidden by a cached copy.
  // The existing cache remains available when reading offline.
  if (!url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) {
        try { await cache.put(req, res.clone()); } catch { /* Storage unavailable */ }
        return res;
      }
      if (res.status < 500) return res;
      return (await cache.match(req)) || res;
    } catch {
      return (await cache.match(req)) || new Response('Offline', { status: 503 });
    }
  })());
});
