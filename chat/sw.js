const STATIC_CACHE = 'ibnfaris-chat-static-v13';

const STATIC_ASSETS = [
  'fonts/fonts.css',
  'fonts/thmanyahsans-Regular.woff2',
  'fonts/thmanyahsans-Medium.woff2',
  'fonts/thmanyahsans-Bold.woff2',
  'images/ibnfaris-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isFont = url.pathname.startsWith('/chat/fonts/');
  const isIcon = url.pathname.includes('/chat/images/ibnfaris-icon.png');
  const isAsset =
    url.pathname.startsWith('/chat/assets/css/') ||
    url.pathname.startsWith('/chat/assets/js/');

  if (!isFont && !isIcon && !isAsset) return;

  if (isFont || isIcon) {
    // الخطوط والشعارات لا تتغير: من الذاكرة أولاً.
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // ملفات التنسيق والسكربتات: نعرض النسخة المخزنة فوراً ونحدّثها في الخلفية.
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
