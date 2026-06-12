/* ============================================================
   TESTIFY — SERVICE WORKER
   Caches all assets for full offline support
   ============================================================ */

const CACHE_NAME = 'testify-v2';

const STATIC_ASSETS = [
  './',
  './index.html',
  './css/theme.css',
  './css/main.css',
  './css/components.css',
  './css/animations.css',
  './js/i18n.js',
  './js/store.js',
  './js/audio.js',
  './js/parser.js',
  './js/validator.js',
  './js/export.js',
  './js/router.js',
  './js/upload-page.js',
  './js/validation-page.js',
  './js/settings-page.js',
  './js/section-page.js',
  './js/quiz-page.js',
  './js/results-page.js',
  './js/about-page.js',
  './js/app.js',
];

const EXTERNAL_ASSETS = [
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js',
];

// ── Install: cache all assets ──────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      // Cache local assets (must all succeed)
      await cache.addAll(STATIC_ASSETS);
      // Cache external assets best-effort
      const externalFetches = EXTERNAL_ASSETS.map(url =>
        fetch(url, { mode: 'cors' })
          .then(res => { if (res.ok) cache.put(url, res); })
          .catch(() => {}) // fail silently — will use network if uncached
      );
      await Promise.all(externalFetches);
    })
  );
  self.skipWaiting();
});

// ── Activate: clean old caches ─────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// ── Fetch: cache-first, network fallback ──────────────────
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Don't intercept non-GET or chrome-extension requests
  if (request.method !== 'GET') return;
  if (url.protocol === 'chrome-extension:') return;

  // For navigation requests (HTML pages) use network-first so updates propagate
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(res => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(request, clone));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // For all other requests: cache-first, network fallback
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(res => {
        if (!res || !res.ok || res.type === 'opaque') return res;
        const clone = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(request, clone));
        return res;
      }).catch(() => cached || new Response('Offline', { status: 503 }));
    })
  );
});
