// راديو محمود أبو المجد — Service Worker
const VERSION = 'mjd-radio-v1.2.2';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/app.js', './js/api.js', './js/config.js', './js/map.js',
  './js/player.js', './js/store.js', './js/ui.js',
  './data/countries.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/logo-256.png', './icons/station-fallback.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map((url) => cache.add(url).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const isRadioApi = (url) => /radio-browser\.info$/.test(url.hostname);

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return await networkFirst(req, VERSION + '-html');
      } catch (_) {
        const cache = await caches.open(VERSION);
        return (await cache.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  if (url.origin === self.location.origin) {
    const cacheFirstPaths = ['/data/countries.json', '/icons/', '/styles.css'];
    if (cacheFirstPaths.some((p) => url.pathname.includes(p))) {
      event.respondWith(cacheFirst(req, VERSION));
      return;
    }
    event.respondWith(networkFirst(req, VERSION));
    return;
  }

  if (isRadioApi(url)) {
    event.respondWith(networkFirst(req, VERSION + '-api'));
    return;
  }

  if (req.destination === 'image' || /leaflet|fonts\.g/.test(url.hostname)) {
    event.respondWith(cacheFirst(req, VERSION + '-ext'));
  }
});
