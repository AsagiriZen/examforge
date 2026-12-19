const CACHE_NAME = 'examforge-offline-v3.3.52';

const APP_SHELL_URLS = [
  './',
  './index.html',
  './profiles.json',
  './forgeprep-icon-512.png'
];

const CDN_ASSETS = [
  'https://unpkg.com/lucide@0.460.0/dist/umd/lucide.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
  'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
  'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js'
];

const STATIC_CDN_HOSTS = new Set([
  'cdn.tailwindcss.com',
  'unpkg.com',
  'cdn.jsdelivr.net',
  'cdnjs.cloudflare.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
]);

async function cacheAppShellResponse(cache, req, res) {
  if (!res || !res.ok) return;
  await Promise.allSettled([
    cache.put('./', res.clone()),
    cache.put('./index.html', res.clone()),
    req ? cache.put(req, res.clone()) : Promise.resolve()
  ]);
}

async function refreshProfilesJson(cache) {
  try {
    const res = await fetch('./profiles.json', { cache: 'no-store' });
    if (res && res.ok) await cache.put('./profiles.json', res.clone());
  } catch {}
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        const res = await fetch('./', { cache: 'no-store' });
        if (res && res.ok) await cacheAppShellResponse(cache, null, res);
      } catch {}
      await refreshProfilesJson(cache);
      await Promise.allSettled(
        CDN_ASSETS.map(async (url) => {
          try {
            const res = await fetch(url, { mode: 'cors' });
            if (res && res.ok) {
              await cache.put(url, res);
              return;
            }
          } catch {}
          try {
            const opaque = await fetch(url, { mode: 'no-cors' });
            if (opaque) await cache.put(url, opaque);
          } catch {}
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('examforge-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (type === 'REFRESH_APP_SHELL') {
    event.waitUntil(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const res = await fetch('./', { cache: 'no-store' });
          if (res && res.ok) await cacheAppShellResponse(cache, null, res);
        } catch {}
        await refreshProfilesJson(cache);
      })
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Skip non-http(s), Vercel telemetry, backend APIs, and ALL P2P signaling/external dynamic hosts
  if (!url.protocol.startsWith('http')) return;
  if (url.pathname.startsWith('/_vercel/')) return;
  if (url.pathname.startsWith('/api/')) return;
  const isSameOrigin = url.origin === self.location.origin;
  if (!isSameOrigin && !STATIC_CDN_HOSTS.has(url.hostname)) return;

  // Navigation requests: Network-first with no-store, updating ALL shell cache keys
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(new Request(req.url, { cache: 'no-store' }))
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => cacheAppShellResponse(c, req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match('./')) ||
            (await cache.match('./index.html')) ||
            (await cache.match(req, { ignoreSearch: true }))
          );
        })
    );
    return;
  }

  // profiles.json: Network-first so fresh JSON layout rules apply immediately when online, offline fallback when disconnected
  if (isSameOrigin && url.pathname.endsWith('/profiles.json')) {
    event.respondWith(
      fetch(new Request(req.url, { cache: 'no-cache' }))
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('./profiles.json', copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match('./profiles.json')) || (await cache.match(req, { ignoreSearch: true }));
        })
    );
    return;
  }

  // Static same-origin & whitelisted CDN assets: Cache-first, fallback to network and update cache
  event.respondWith(
    caches.match(req, { ignoreSearch: false }).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }));
    })
  );
});