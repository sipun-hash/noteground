// Noteground Service Worker for PWA installation, PDF file/share handling, and offline caching
const CACHE_NAME = 'noteground-cache-v5';
const SHARED_FILES_CACHE = 'noteground-shared-files';
const SHARED_PDF_PREFIX = '/__shared_pdf__/';
const MAX_SHARED_PDF_BYTES = 100 * 1024 * 1024; // 100 MB upper bound
const MAX_SHARED_CACHE_ENTRIES = 10;
let shareSequence = 0;
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/maskable-icon-512x512.png',
  '/apple-touch-icon.png'
];

// Install: Cache essential shell assets (pause in waiting state on updates until client requests SKIP_WAITING)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[SW] Pre-caching non-fatal warning:', err);
      });
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data && event.data.type === 'PRECACHE_URLS' && Array.isArray(event.data.urls)) {
    const urlsToCache = event.data.urls.filter((rawUrl) => {
      if (typeof rawUrl !== 'string') return false;
      try {
        const parsed = new URL(rawUrl, self.location.origin);
        return parsed.origin === self.location.origin;
      } catch {
        return false;
      }
    });
    if (urlsToCache.length > 0) {
      event.waitUntil(
        caches.open(CACHE_NAME).then(async (cache) => {
          for (const targetUrl of urlsToCache) {
            const hit = await cache.match(targetUrl);
            if (!hit) {
              await cache.add(targetUrl).catch(() => {});
            }
          }
        })
      );
    }
  }
});

// Activate: Clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME && key !== SHARED_FILES_CACHE) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

function hasPdfMagicHeader(bytes) {
  if (!bytes || bytes.length < 5) return false;
  const scanLimit = Math.min(bytes.length - 5, 1024);
  for (let i = 0; i <= scanLimit; i += 1) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

async function readSharedPdfHeaderBytes(file) {
  const headBlob = typeof file.slice === 'function' ? file.slice(0, 1024) : file;
  const headBuffer = await headBlob.arrayBuffer();
  return new Uint8Array(headBuffer);
}

function isAllowedSharedPdfMeta(file) {
  if (!file || typeof file.arrayBuffer !== 'function') return false;
  if (typeof file.size !== 'number' || file.size < 5 || file.size > MAX_SHARED_PDF_BYTES) {
    return false;
  }
  const mime = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  return !mime || mime === 'application/pdf' || mime === 'application/x-pdf' || name.endsWith('.pdf');
}

function createUniqueSharedPdfKey() {
  shareSequence = (shareSequence + 1) % 100000;
  const randomSuffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Math.random().toString(36).slice(2, 8)}`;
  return `${SHARED_PDF_PREFIX}${Date.now()}-${String(shareSequence).padStart(5, '0')}-${randomSuffix}`;
}

// Fetch: Handle Web Share Target PDF POSTs + network-first caching
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (
    event.request.method === 'POST' &&
    url.origin === self.location.origin &&
    url.pathname === '/workspace/pdf-viewer' &&
    url.searchParams.has('shared')
  ) {
    event.respondWith(
      (async () => {
        const storedKeys = [];
        try {
          const formData = await event.request.formData();
          const candidateFiles = formData.getAll('pdf');
          const cache = await caches.open(SHARED_FILES_CACHE);

          for (const pdfFile of candidateFiles) {
            if (!isAllowedSharedPdfMeta(pdfFile)) continue;
            const headBytes = await readSharedPdfHeaderBytes(pdfFile);
            if (!hasPdfMagicHeader(headBytes)) continue;

            const buffer = await pdfFile.arrayBuffer();
            if (buffer.byteLength > MAX_SHARED_PDF_BYTES) continue;

            const uniqueKey = createUniqueSharedPdfKey();
            await cache.put(
              uniqueKey,
              new Response(buffer, {
                headers: {
                  'Content-Type': 'application/pdf',
                  'X-File-Name': encodeURIComponent(pdfFile.name || 'shared_document.pdf')
                }
              })
            );
            storedKeys.push(uniqueKey);
          }

          // Enforce bounded queue so repeated unhandled shares cannot exhaust Cache Storage
          const existingKeys = await cache.keys();
          if (existingKeys.length > MAX_SHARED_CACHE_ENTRIES) {
            const overflow = existingKeys.length - MAX_SHARED_CACHE_ENTRIES;
            for (let i = 0; i < overflow; i += 1) {
              await cache.delete(existingKeys[i]);
            }
          }
        } catch (err) {
          console.warn('[SW] Failed to cache shared PDF:', err);
        }

        if (storedKeys.length > 0) {
          return Response.redirect(
            `/workspace/pdf-viewer?shared=1&shareKey=${encodeURIComponent(storedKeys[0])}`,
            303
          );
        }
        return Response.redirect('/workspace/pdf-viewer?shared=invalid', 303);
      })()
    );
    return;
  }

  // Only handle GET requests and http/https schemes
  if (event.request.method !== 'GET' || !event.request.url.startsWith('http')) {
    return;
  }

  // Skip firestore, third-party APIs, and Vite dev/HMR module URLs from service worker interception
  if (
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('firebase') ||
    url.hostname.includes('identitytoolkit') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.includes('/.vite/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.endsWith('.jsx') ||
    url.pathname.endsWith('.tsx')
  ) {
    return;
  }

  // Cache-first for Vite content-hashed static assets so lazy route chunks open instantaneously
  if (
    url.origin === self.location.origin &&
    url.pathname.startsWith('/assets/')
  ) {
    event.respondWith(
      caches.match(event.request).then((cachedAsset) => {
        if (cachedAsset) {
          return cachedAsset;
        }
        return fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, clone);
            });
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        // Optionally cache successful static responses (images, scripts, styles)
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          (url.pathname.startsWith('/assets/') ||
            url.pathname.endsWith('.png') ||
            url.pathname.endsWith('.svg') ||
            url.pathname.endsWith('.css') ||
            url.pathname.endsWith('.js') ||
            url.pathname.endsWith('.mjs') ||
            url.pathname.endsWith('.webp') ||
            url.pathname.endsWith('.woff2'))
        ) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        // If offline or network fails, try cache
        const cachedResponse = await caches.match(event.request);
        if (cachedResponse) {
          return cachedResponse;
        }
        // Fallback to index.html for navigation requests (including /workspace/pdf-viewer?offlineId=...)
        if (event.request.mode === 'navigate') {
          return (await caches.match('/index.html')) || (await caches.match('/'));
        }
        return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
      })
  );
});
