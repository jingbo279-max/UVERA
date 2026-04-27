/* ═══════════════════════════════════════════════════════════════════════════
   UVERA Service Worker — PWA offline shell + cache strategy
   ───────────────────────────────────────────────────────────────────────────
   Strategy: Network-first for navigation & API, Cache-first for static assets.
   This SW is minimal — it provides just enough for the browser to consider
   the app "installable" and for basic offline resilience.
   ═══════════════════════════════════════════════════════════════════════════ */

const CACHE_NAME = 'uvera-v1';

// Shell files to pre-cache on install (lightweight — just the app shell)
const PRECACHE_URLS = [
  '/',
  '/manifest.json',
  '/favicon.svg',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

/* ── Install: pre-cache shell ─────────────────────────────────────────── */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

/* ── Activate: clean old caches ───────────────────────────────────────── */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

/* ── Fetch: network-first for HTML/API, cache-first for static ──────── */
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Skip non-GET, chrome-extension, etc.
  if (request.method !== 'GET') return;
  if (!request.url.startsWith('http')) return;

  // API / Supabase calls — always network, never cache
  if (request.url.includes('supabase') || request.url.includes('/api/')) return;

  // Navigation requests — network first, fallback to cache
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/'))
    );
    return;
  }

  // Static assets (JS, CSS, images, fonts) — stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request).then((response) => {
        if (response && response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      }).catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
