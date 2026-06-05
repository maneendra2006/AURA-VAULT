// ================================================================
// AURA VAULT — Service Worker (sw.js)
// Enables offline support and PWA installability
// ================================================================

const CACHE_NAME = 'aura-vault-v1';
const STATIC_ASSETS = [
    '/',
    '/static/style.css',
    '/static/script.js',
    '/static/manifest.json',
    '/static/icon-512.png'
];

// ----------------------------------------------------------------
// INSTALL: Cache core assets
// ----------------------------------------------------------------
self.addEventListener('install', (event) => {
    console.log('[Aura Vault SW] Installing...');
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            console.log('[Aura Vault SW] Caching static assets');
            return cache.addAll(STATIC_ASSETS);
        }).catch(err => console.warn('[Aura Vault SW] Cache addAll failed:', err))
    );
    self.skipWaiting();
});

// ----------------------------------------------------------------
// ACTIVATE: Clean up old caches
// ----------------------------------------------------------------
self.addEventListener('activate', (event) => {
    console.log('[Aura Vault SW] Activating...');
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys
                    .filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            )
        )
    );
    self.clients.claim();
});

// ----------------------------------------------------------------
// FETCH: Network-first for API calls, Cache-first for static assets
// ----------------------------------------------------------------
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // Network-only for API/chat calls (always fresh)
    if (url.pathname === '/chat') {
        event.respondWith(fetch(event.request));
        return;
    }

    // Cache-first strategy for static assets
    event.respondWith(
        caches.match(event.request).then((cachedResponse) => {
            if (cachedResponse) {
                return cachedResponse;
            }
            return fetch(event.request).then((networkResponse) => {
                // Cache successful GET responses
                if (
                    networkResponse.ok &&
                    event.request.method === 'GET' &&
                    !url.pathname.startsWith('/chat')
                ) {
                    const responseClone = networkResponse.clone();
                    caches.open(CACHE_NAME).then(cache => {
                        cache.put(event.request, responseClone);
                    });
                }
                return networkResponse;
            }).catch(() => {
                // Fallback for navigation requests when offline
                if (event.request.mode === 'navigate') {
                    return caches.match('/');
                }
            });
        })
    );
});
