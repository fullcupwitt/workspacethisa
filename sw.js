
// My Workspace V6.1 - Offline Cache

const CACHE = 'workspace-v611-subprojects-1';

const FILES = [
   './',
    './index.html',
    './cloud-sync.js',
    './merge-v61.js',
    './drive-sync.js',
    './manifest.json',
    './icon.png',
    './icon-512.png',
    './fonts/Inter-VariableFont_opsz,wght.ttf',
    './fonts/Inter-Italic-VariableFont_opsz,wght.ttf',
    './fonts/NotoSansThai-VariableFont_wdth,wght.ttf'
];

// Install Service Worker

self.addEventListener('install', e => {
    e.waitUntil(
        caches.open(CACHE)
            .then(c => c.addAll(FILES))
            .then(() => self.skipWaiting())
    );
});

// Remove Old Cache

self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys
                    .filter(k =>
                        k.startsWith('workspace-') &&
                        k !== CACHE
                    )
                    .map(k => caches.delete(k))
            ))
            .then(() => self.clients.claim())
    );
});

// Offline Support

self.addEventListener('fetch', e => {

    const url = new URL(e.request.url);

    if (url.pathname.includes('/api/')) return;
    if (e.request.method !== 'GET') return;
    if (url.origin !== self.location.origin) return;

    e.respondWith(
        caches.open(CACHE)
            .then(cache => cache.match(e.request))
            .then(response =>
                response || fetch(e.request)
            )
            .catch(() =>
                e.request.mode === 'navigate'
                    ? caches.open(CACHE).then(cache => cache.match('./index.html'))
                    : Response.error()
            )
    );
});
