/* Service Worker خفيف لتثبيت بصيرة كتطبيق مستقل (Standalone PWA) */
const CACHE_NAME = 'basira-shell-v1';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './project.css',
  './manifest.json',
  './basira-backend.js',
  './mom.html',
  './mom2.html',
  './baby.html',
  './kids2.html',
  './statistics.html',
  './reservation.html',
  './activities.html',
  './settings.html',
  './account.html',
  './images/logo.png',
  './images/icon-192.png',
  './images/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .catch(() => null)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // عدم اعتراض طلبات Supabase أو الروابط الخارجية
  if (url.origin !== self.location.origin) return;

  // استراتيجية Network-First مع Fallback للكاش عند انقطاع الاتصال
  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => null);
        }
        return networkRes;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
