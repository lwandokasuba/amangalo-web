/* Amangalo service worker: offline shell + last 10 competitions, network-first for pages. */
const VERSION = 'v3';
const SHELL = `ama-shell-${VERSION}`;
const PAGES = `ama-pages-${VERSION}`;
const STATIC = `ama-static-${VERSION}`;
const MAX_PAGES = 10;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/offline', '/icon.svg'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = [SHELL, PAGES, STATIC];
    for (const key of await caches.keys()) if (!keep.includes(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i += 1) await cache.delete(keys[i]);
}

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Hashed build assets and venue photos never change: cache-first.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || /^\/api\/venues\/[^/]+\/photos\/[^/]+\/(md|lg|th)$/.test(url.pathname)) {
    event.respondWith(caches.open(STATIC).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    }));
    return;
  }

  if (url.pathname.startsWith('/api/')) return;

  // Pages: network first (results must be fresh), fall back to the last copy, then /offline.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await Promise.race([fetch(req), timeout(8000)]);
        if (res.ok && (url.pathname.startsWith('/competitions/') || url.pathname.startsWith('/venues/') || url.pathname.startsWith('/b/'))) {
          const cache = await caches.open(PAGES);
          await cache.put(req, res.clone());
          trim(PAGES, MAX_PAGES);
        }
        return res;
      } catch {
        const cached = await caches.match(req, { ignoreSearch: false });
        return cached || (await caches.match('/offline')) || Response.error();
      }
    })());
  }
});
