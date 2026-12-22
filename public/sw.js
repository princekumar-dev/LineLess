const CACHE_NAME = 'lineless-shell-v1';
const SHELL_ASSETS = ['/', '/favicon.svg', '/images/logo.svg', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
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
  const { request } = event;
  if (request.method !== 'GET' || request.url.includes('/api/')) return;
  event.respondWith(
    fetch(request).catch(() => caches.match(request).then((res) => res || caches.match('/')))
  );
});

self.addEventListener('push', (event) => {
  let payload = { title: 'LineLess Queue Alert', body: 'Check your queue status.' };
  try {
    payload = event.data ? event.data.json() : payload;
  } catch {
    // ignore
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      data: { url: payload.url || '/my-queue' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url || '/my-queue';
  event.waitUntil(self.clients.openWindow(target));
});
