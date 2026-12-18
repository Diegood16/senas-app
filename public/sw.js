const BUILD_ID = 'dev';
const BUILD_ASSETS = [];
const SHELL_CACHE = `senalink-shell-${BUILD_ID}`;
const MEDIAPIPE_CACHE = 'senalink-mediapipe-v0.10.35';

const SIGN_LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/theme-init.js',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon-32x32.png',
  '/icon-192.png',
  ...SIGN_LETTERS.map(letter => `/signs/${letter}.svg`),
  ...BUILD_ASSETS,
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(cache =>
      Promise.all(
        PRECACHE_URLS.map(url =>
          cache.add(url).catch(() => {
            // Ignora fallos individuales sin bloquear la instalación del shell.
          })
        )
      )
    )
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key => key !== SHELL_CACHE && key !== MEDIAPIPE_CACHE)
            .map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function handleMediapipeRequest(request) {
  const cache = await caches.open(MEDIAPIPE_CACHE);
  const getKey = new Request(request.url, { method: 'GET' });
  const cached = await cache.match(getKey, { ignoreVary: true });

  if (request.method === 'HEAD') {
    if (cached) {
      return new Response(null, { status: 200, headers: cached.headers });
    }
    return fetch(request);
  }

  if (cached) return cached;

  try {
    const response = await fetch(request);
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (response.ok && !contentType.includes('text/html')) {
      await cache.put(getKey, response.clone());
    }
    return response;
  } catch {
    return new Response('Recurso MediaPipe no disponible sin conexión.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function handleNavigationRequest(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put('/index.html', response.clone());
    }
    return response;
  } catch {
    const cached = (await cache.match('/index.html')) || (await cache.match('/'));
    if (cached) return cached;
    return new Response('Sin conexión y sin caché disponible.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function handleStaticAssetRequest(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request.url, { ignoreVary: true });
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request.url, response.clone());
    }
    return response;
  } catch {
    return new Response('Recurso no disponible sin conexión.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' && request.method !== 'HEAD') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/mediapipe/')) {
    event.respondWith(handleMediapipeRequest(request));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(request));
    return;
  }

  if (
    request.method === 'GET' &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname.startsWith('/signs/') ||
      url.pathname === '/theme-init.js' ||
      url.pathname.endsWith('.png') ||
      url.pathname.endsWith('.svg') ||
      url.pathname.endsWith('.webmanifest'))
  ) {
    event.respondWith(handleStaticAssetRequest(request));
  }
});
