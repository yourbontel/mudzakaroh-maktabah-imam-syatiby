const CACHE_SHELL = 'mudzakaroh-shell-v2.1.15';
const CACHE_FONTS = 'mudzakaroh-fonts-v1';

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './version.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './data/library.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_SHELL)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('mudzakaroh-shell-') && k !== CACHE_SHELL)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Cache Google Fonts stylesheets & font files for offline Arabic typography
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(CACHE_FONTS).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // Only handle same-origin app shell & static assets; never cache dynamic API calls
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('mudzakaroh-api')) return;
  if (url.pathname.endsWith('.zip')) return;

  // Navigation / HTML / JSON manifests: network-first with offline cache fallback
  if (
    req.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.json') ||
    url.pathname.endsWith('/')
  ) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_SHELL).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cleanUrl = new URL(req.url);
          cleanUrl.search = '';
          return (
            (await caches.match(req)) ||
            (await caches.match(cleanUrl.toString())) ||
            (req.mode === 'navigate' ? await caches.match('./index.html') : Response.error())
          );
        })
    );
    return;
  }

  // Hashed Vite JS/CSS bundles & icons: cache-first with background update
  event.respondWith(
    caches.open(CACHE_SHELL).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res && res.ok) {
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    })
  );
});
