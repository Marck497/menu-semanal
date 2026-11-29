// Service worker: precachea los ficheros de esta versión y responde solo desde
// caché para el propio origen. No hace peticiones a ningún otro origen.
//
// precache-manifest.js lo genera tools/build-sw-manifest.mjs y define
// self.PRECACHE = { version, codeHash, dataHash, files }.

importScripts('./precache-manifest.js');

const { version, codeHash, dataHash, files } = self.PRECACHE;
const CACHE = `menu-semanal-${version}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(files)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('menu-semanal-') && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
    }
    return fetch(req);
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'GET_VERSION' && event.ports[0]) {
    event.ports[0].postMessage({ version, codeHash, dataHash });
  } else if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
