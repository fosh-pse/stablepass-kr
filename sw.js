/* =====================================================================
   스테이블패스 StablePass — service worker (PWA shell cache)
   ---------------------------------------------------------------------
   • Caches ONLY the static app shell (HTML/CSS/JS/manifest/icons).
   • Same-origin data files (data/benchmarks.json, data/history.json, data/cards.json) use
     network-first: the freshest copy wins, the cached copy is the offline fallback.
   • Live market API requests (open.er-api.com, api.kraken.com, api.upbit.com,
     PublicNode RPC, …) are cross-origin: they are NEVER intercepted or cached
     here, so every call goes straight to the network (always the latest value).
     If the network is down, the app's own fallback chain takes over:
     localStorage cache → data/benchmarks.json (labelled 캐시 / 기준치).
   • All paths are relative ('./…') so the app works from a GitHub Pages
     sub-path such as https://<user>.github.io/stablepass-kr/.
   ===================================================================== */
const VERSION = 'stablecheck-shell-v6';
const SHELL_CACHE = VERSION;
const DATA_CACHE = 'stablecheck-data-v1';

const SHELL_FILES = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png'
];

const DATA_FILES = ['data/benchmarks.json', 'data/history.json', 'data/cards.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('stablecheck-') && k !== SHELL_CACHE && k !== DATA_CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

function isDataRequest(url) {
  return DATA_FILES.some((f) => url.pathname.endsWith('/' + f) || url.pathname.endsWith(f));
}

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName || DATA_CACHE);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req.url, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = await cache.match(req.url, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;                       // RPC POSTs etc. go straight to the network

  let url;
  try { url = new URL(req.url); } catch (e) { return; }

  // Cross-origin (live APIs, fonts CDN): do not intercept — always network-first, never cached here.
  if (url.origin !== self.location.origin) return;

  // Same-origin market data files: network-first (fresh copy), cache fallback when offline.
  if (isDataRequest(url)) {
    event.respondWith(networkFirst(req, DATA_CACHE));
    return;
  }
  // Page navigation: network-first, fall back to the cached app shell offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html', { ignoreSearch: true }).then((hit) => hit || caches.match('./')))
    );
    return;
  }

  // Static shell assets (CSS/JS/manifest/icons): cache-first with network fill.
  event.respondWith(cacheFirst(req));
});
