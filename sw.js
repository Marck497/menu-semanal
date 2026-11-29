// Service worker: precachea los ficheros de esta versión y responde solo desde
// caché para el propio origen. No hace peticiones a ningún otro origen.
//
// precache-manifest.js lo genera tools/build-sw-manifest.mjs y define
// self.PRECACHE = { version, codeHash, dataHash, files }.

importScripts('./precache-manifest.js');

const { version, codeHash, dataHash, files, hashes } = self.PRECACHE;
const CACHE = `menu-semanal-${version}`;

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Instalación: descarga cada fichero saltándose la caché HTTP y comprueba su
// SHA-256 contra el manifiesto. Si alguno no coincide (p. ej. un despliegue a
// medias), la instalación falla y se sigue usando la versión anterior.
async function precache() {
  const cache = await caches.open(CACHE);
  const responses = await Promise.all(files.map(async (f) => {
    const res = await fetch(new Request(f, { cache: 'reload' }));
    if (!res.ok) throw new Error(`No se ha podido descargar ${f}`);
    const digest = hex(await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer()));
    if (!hashes || digest !== hashes[f]) throw new Error(`Huella distinta en ${f}`);
    return [f, res];
  }));
  await Promise.all(responses.map(([f, res]) => cache.put(f, res)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().catch(async (err) => {
    await caches.delete(CACHE);
    throw err;
  }));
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
