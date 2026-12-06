const CACHE_NAME = 'ordinary-by-opensign-v3';
const ASSETS = [
  '/ordinary/',
  '/ordinary/index.html',
  '/ordinary/style.css',
  '/ordinary/team-chat.css',
  '/ordinary/ordinary.css',
  '/ordinary/mega-menu.css',
  '/ordinary/ordinary-illustrations.js',
  '/ordinary/app.js',
  '/ordinary/collab-enhance.js',
  '/ordinary/team-chat.js',
  '/ordinary/ordinary-dashboard.js',
  '/ordinary/mega-menu.js',
  '/ordinary/whats-new.html',
  '/ordinary/manifest.json',
  '/assets/open%20sign%20logo.png',
  '/assets/fav.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networked = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networked;
    })
  );
});
