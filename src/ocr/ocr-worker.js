// Worker de OCR: lee el texto de la foto de un ticket dentro del dispositivo.
//
// Usa el núcleo WebAssembly de Tesseract (tesseract.js-core 7.0.0) y el
// modelo de español, alojados en vendor/tesseract/ de este mismo sitio. No se
// usa el paquete tesseract.js completo ni ningún CDN.
//
// Seguridad:
//  - Solo descarga cuatro ficheros fijos del propio origen y comprueba su
//    SHA-256 antes de usarlos. Si una huella no coincide, no carga nada.
//  - Los guarda en la Cache API ('menu-ocr-7.0.0') para funcionar sin conexión
//    después del primer uso. Lo que sale de la caché se vuelve a comprobar.
//  - Después de cargar el motor elimina fetch, XMLHttpRequest, importScripts y
//    el resto de APIs de red del worker: la imagen se procesa sin red.
//  - La imagen llega como píxeles en gris (no como fichero) y el resultado
//    sale como texto plano. La página lo valida y lo trata siempre como texto.
//
// Es un worker clásico (no módulo) porque el núcleo de Tesseract se carga con
// importScripts.

'use strict';

const VERSION = '7.0.0';
const CACHE = `menu-ocr-${VERSION}`;
const BASE = '../../vendor/tesseract/';

// Huellas SHA-256 de los ficheros de vendor/tesseract/ (tests/ocr.test.js
// comprueba que coinciden con los ficheros del repositorio).
const FILES = Object.freeze({
  'tesseract-core-simd-lstm.js': 'e48e2f02ddae3716c8dd24bf41cd290d4efa96892d689cdc4013c2545d63f469',
  'tesseract-core-simd-lstm.wasm': '34e8d50cac216427d86bf397d610fdd9f49492539bbcdfbfccc4eda20c810bea',
  'tesseract-core-lstm.js': '6510efc4e8b45c5465df30679b9911ffe0071cd2ee982fa064e6f5136ef2de85',
  'tesseract-core-lstm.wasm': '66b17df6e20c5329a17ffa9c202a47eaa3e32500b253d4c7f38e7f2bc01457c3',
  'spa.traineddata.gz': '40be52f97b5d4eb7460073dc1f94cd546b27150333c0bf854ed7e7132db6bceb',
});

const MAX_SIDE = 4096;
const MAX_TEXT = 20000;

const net = { fetch: self.fetch.bind(self) };
let api = null;
let loading = null;

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function verified(name, bytes) {
  const digest = hex(await crypto.subtle.digest('SHA-256', bytes));
  if (digest !== FILES[name]) throw new Error(`Huella distinta en ${name}`);
  return bytes;
}

/** Fichero de vendor/tesseract/, comprobado. Primero la caché, luego la red. */
async function getFile(name, cache) {
  const url = new URL(BASE + name, self.location.href).href;
  if (cache) {
    const hit = await cache.match(url);
    if (hit) {
      try {
        return await verified(name, await hit.arrayBuffer());
      } catch {
        await cache.delete(url);
      }
    }
  }
  const res = await net.fetch(url, { cache: 'no-cache', credentials: 'omit', redirect: 'error' });
  if (!res.ok) throw new Error(`No se ha podido descargar ${name}`);
  const bytes = await verified(name, await res.arrayBuffer());
  if (cache) await cache.put(url, new Response(bytes.slice(0))).catch(() => {});
  return bytes;
}

async function openCache() {
  try {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('menu-ocr-') && n !== CACHE).map((n) => caches.delete(n)));
    return await caches.open(CACHE);
  } catch {
    return null; // sin Cache API: funciona igual, pero descarga cada vez
  }
}

function simdSupported() {
  // Módulo mínimo con una instrucción SIMD (i8x16.splat).
  const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
  try { return WebAssembly.validate(bytes); } catch { return false; }
}

async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Quita al worker todas las vías de red. */
function lockDown() {
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'WebTransport']) {
    try { Object.defineProperty(self, k, { value: undefined, configurable: false, writable: false }); } catch { /* ya no existe */ }
  }
  net.fetch = null;
}

function progress(stage, value) {
  self.postMessage({ type: 'progress', stage, value });
}

async function load() {
  progress('load', 0);
  const cache = await openCache();
  const core = simdSupported() ? 'tesseract-core-simd-lstm' : 'tesseract-core-lstm';
  const [js, wasm, lang] = await Promise.all([
    getFile(`${core}.js`, cache),
    getFile(`${core}.wasm`, cache),
    getFile('spa.traineddata.gz', cache),
  ]);
  progress('load', 0.6);
  // El JS ya está comprobado: se carga desde una URL blob: con esos mismos bytes.
  const blobUrl = URL.createObjectURL(new Blob([js], { type: 'text/javascript' }));
  try {
    self.importScripts(blobUrl);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
  const Core = self.TesseractCore;
  if (typeof Core !== 'function') throw new Error('No se ha podido cargar el motor de OCR');
  const mod = await Core({
    wasmBinary: wasm,
    TesseractProgress(percent) { progress('read', Math.max(0, Math.min(1, (percent - 30) / 70))); },
    print() {},
    printErr() {},
  });
  mod.FS.writeFile('/spa.traineddata', await gunzip(lang));
  const tess = new mod.TessBaseAPI();
  if (tess.Init('/', 'spa', 1) !== 0) throw new Error('No se ha podido iniciar el OCR');
  tess.SetVariable('tessedit_pageseg_mode', '6'); // bloque de texto uniforme
  tess.SetVariable('preserve_interword_spaces', '1');
  tess.SetVariable('user_defined_dpi', '300');
  lockDown();
  progress('load', 1);
  return { mod, tess };
}

/** Píxeles en gris → PGM binario (P5), que Leptonica lee sin librerías. */
function toPgm(width, height, gray) {
  const header = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`);
  const out = new Uint8Array(header.length + gray.length);
  out.set(header, 0);
  out.set(gray, header.length);
  return out;
}

async function recognize({ width, height, gray }) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 16 || height < 16 || width > MAX_SIDE || height > MAX_SIDE) throw new Error('Imagen no válida');
  if (!(gray instanceof Uint8Array) || gray.length !== width * height) throw new Error('Imagen no válida');
  if (!api) {
    loading ??= load();
    api = await loading;
  }
  const { mod, tess } = api;
  mod.FS.writeFile('/input', toPgm(width, height, gray));
  try {
    if (tess.SetImageFile(1, 0) === 1) throw new Error('No se ha podido leer la imagen');
    tess.Recognize(null);
    const text = String(tess.GetUTF8Text() ?? '').slice(0, MAX_TEXT);
    const confidence = Number(tess.MeanTextConf()) || 0;
    tess.Clear();
    return { text, confidence };
  } finally {
    try { mod.FS.unlink('/input'); } catch { /* nada */ }
  }
}

self.addEventListener('message', async (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object' || data.type !== 'recognize') return;
  try {
    const result = await recognize(data);
    self.postMessage({ type: 'result', text: result.text, confidence: result.confidence });
  } catch (err) {
    loading = api ? loading : null;
    self.postMessage({ type: 'error', message: String(err?.message ?? err).slice(0, 200) });
  }
});
