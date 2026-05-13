/* ═══════════════════════════════════════════════════════════════════════════
   UVERA Service Worker — PWA offline shell + cache strategy
   ───────────────────────────────────────────────────────────────────────────
   Strategy: Network-first for navigation & API, Cache-first for static assets.
   Critical: NEVER intercept video/audio/Range requests — browsers issue
   HTTP Range requests for media playback and the server returns 206 Partial
   Content; Cache API rejects 206 responses with TypeError, which then takes
   down the entire FetchEvent. This SW used to do that and broke playback
   for every user-uploaded video on Discover.
   ═══════════════════════════════════════════════════════════════════════════ */

// Bump on each policy change so old SW + caches get evicted.
//   v1 (initial): blanket cache.put(response) — broke media via 206.
//   v2 (2026-05-09): skip Range/media/non-200, defensive put().catch().
//   v3 (2026-05-13): force eviction after profile-data normalization fix
//     (SelfProfilePage / UserProfilePage 卡片 artist UUID → username,
//      auth-state listener re-fetch on user switch); 甲方反馈"自己主页 card
//      数据缓存"实为旧 bundle + 旧 fetch 未归一化造成 — bump 让 PROD 客户端
//      丢弃 v2 静态资产缓存,拿到带新代码的 bundle。
const CACHE_NAME = 'uvera-v3';

// Shell files to pre-cache on install (lightweight — just the app shell)
const PRECACHE_URLS = [
  '/',
  '/manifest.json',
  '/favicon.svg',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

// Hosts that serve video/audio. We pass these straight through to the
// browser without going through the cache layer at all — the browser's
// native HTTP cache handles them more efficiently and supports Range
// requests properly.
const MEDIA_HOSTS = [
  'cloudflarestream.com',     // Stream iframe embeds
  'videodelivery.net',         // Stream HLS / progressive
  'asset.uvera.ai',            // R2 (user-uploaded media)
  'wlpaas.weilitech.cn',       // legacy backwards-compat
];

// Path-extension match for media files served from any host.
const MEDIA_EXT_RE = /\.(mp4|webm|mov|m3u8|ts|mp3|wav|ogg|aac|flac)(\?|$)/i;

const isMediaRequest = (request) => {
  if (request.headers.get('range')) return true;
  try {
    const url = new URL(request.url);
    if (MEDIA_HOSTS.some((h) => url.hostname.includes(h))) return true;
    if (MEDIA_EXT_RE.test(url.pathname)) return true;
  } catch { /* ignore malformed URLs */ }
  // Browser flags media element fetches with destination 'video'/'audio'
  // — most reliable signal across hosts we don't know about.
  if (request.destination === 'video' || request.destination === 'audio') return true;
  return false;
};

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

  // ── Bail out for media requests ──
  // Video/audio playback issues HTTP Range requests; the server returns
  // 206 Partial Content; cache.put() rejects 206 with TypeError. Skip
  // these entirely so the browser's HTTP stack handles streaming +
  // caching natively. This was the actual bug behind the May-9 report.
  if (isMediaRequest(request)) return;

  // API / Supabase calls — always network, never cache
  if (request.url.includes('supabase') || request.url.includes('/api/')) return;

  // Navigation requests — network first, fallback to cache. Wrap in a
  // resolver that ALWAYS yields a valid Response so respondWith() never
  // sees `undefined` (which throws "Failed to convert value to Response").
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .catch(async () => {
          const cached = await caches.match('/');
          return cached || new Response('Offline', { status: 503, statusText: 'Offline' });
        })
    );
    return;
  }

  // Static assets (JS, CSS, images, fonts) — stale-while-revalidate
  event.respondWith(
    (async () => {
      const cached = await caches.match(request);

      const networkPromise = fetch(request)
        .then((response) => {
          // Only cache full 200 responses we actually own. Skip:
          //   - Range / partial (206)
          //   - Errors (404, 5xx)
          //   - Opaque cross-origin (response.type !== 'basic')
          //     because we can't introspect them safely
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, clone))
              .catch(() => { /* swallow — caching is best-effort */ });
          }
          return response;
        })
        .catch(() => cached || null);

      // If we have a cached copy, serve it immediately + revalidate in
      // background. Otherwise wait for network. Either way, fall back to
      // a 503 if both fail so respondWith() always gets a Response.
      const result = cached || (await networkPromise);
      return result || new Response('Offline', { status: 503, statusText: 'Offline' });
    })()
  );
});
