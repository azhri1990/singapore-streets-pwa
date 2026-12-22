// Service Worker for Singapore Streets PWA - Offline First
// Vite hashes asset filenames every build, and CacheStorage does NOT
// expand glob patterns — the old './assets/index-*.js' precache entries
// always 404'd (silently caught). Precaching is therefore just the core
// shell; hashed JS/CSS populate the cache via the runtime cache-first
// fetch handler below on first online load.
const CACHE_NAME = 'singapore-streets-v4.420-offline';
const CORE_ASSETS = ['./', './index.html', './manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => {
      // Gate 4: preserve the CDN fleet cache (prefetcher owns it; deleting
      // it would force a full 39 MB re-download on every SW update).
      return Promise.all(
        names.filter((name) => name !== CACHE_NAME && name !== 'sgstreets-cdn-fleet').map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // v4.250: never intercept non-HTTP(S) requests. GLTFLoader decodes embedded
  // textures through blob: URLs; a blob created by the window cannot be
  // fetched from the service-worker global, so respondWith() here turned every
  // such texture into "Failed to fetch". Blob/data URLs bypass untouched.
  const u = event.request.url;
  if (!u.startsWith('http://') && !u.startsWith('https://')) return;

  // Network-first for navigation requests
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).then((response) => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Cache-first strategy for static assets (JS/CSS/images)
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.status === 200 && (response.type === 'basic' || response.type === 'cors')) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        // Offline fallback for unknown assets
        return new Response('', { status: 404 });
      });
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'skipWaiting') {
    self.skipWaiting();
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
});