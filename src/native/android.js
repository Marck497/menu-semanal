// Integración con la app Android (Capacitor).
//
// En el navegador (PWA) nada de esto se usa: isNative() es false y la app no
// hace ninguna petición de red. En la app Android:
//  - Compartir y guardar ficheros usan los plugins nativos Share y Filesystem
//    a través del puente de Capacitor (window.Capacitor, que inyecta la propia
//    app nativa; no se carga ninguna librería en la web).
//  - Una vez cada pocas horas descarga el pack de precios firmado y la versión
//    publicada desde GitHub Pages (única conexión permitida por la CSP de la
//    build Android). El pack se verifica con Ed25519 antes de usarlo.

const SITE = 'https://marck497.github.io/menu-semanal/';
const PACK_URL = `${SITE}pack-precios.json`;
const VERSION_URL = `${SITE}app-version.json`;
export const RELEASES_URL = 'https://github.com/Marck497/menu-semanal/releases/latest';
const MAX_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 15_000;

function bridge() {
  const cap = globalThis.Capacitor;
  return cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform() ? cap : null;
}

export function isNative() {
  return bridge() !== null;
}

function call(plugin, method, options) {
  const cap = bridge();
  if (!cap || typeof cap.nativePromise !== 'function') return Promise.reject(new Error('Sin puente nativo'));
  return cap.nativePromise(plugin, method, options);
}

/** Hoja de compartir de Android. */
export async function nativeShareText(title, text) {
  try {
    await call('Share', 'share', { title, text, dialogTitle: title });
    return 'shared';
  } catch (err) {
    return /cancel/i.test(String(err?.message ?? err)) ? 'cancelled' : 'unavailable';
  }
}

/**
 * Guarda un fichero de texto en Documentos/MenuSemanal. Si no se puede (por
 * permisos en Android antiguos), lo deja en la caché y abre la hoja de
 * compartir para que el usuario elija dónde guardarlo.
 * @returns {Promise<{ok: true, where: string} | {ok: false}>}
 */
export async function nativeSaveText(filename, text) {
  const safeName = String(filename).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
  try {
    await call('Filesystem', 'writeFile', {
      path: `MenuSemanal/${safeName}`, data: text, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true,
    });
    return { ok: true, where: `Documentos/MenuSemanal/${safeName}` };
  } catch {
    // Probamos con la hoja de compartir.
  }
  try {
    const { uri } = await call('Filesystem', 'writeFile', { path: safeName, data: text, directory: 'CACHE', encoding: 'utf8' });
    await call('Share', 'share', { title: safeName, files: [uri], dialogTitle: 'Guardar o enviar' });
    return { ok: true, where: 'compartir' };
  } catch {
    return { ok: false };
  }
}

/** Descarga texto con límite de tamaño, sin cookies ni referer. */
async function getText(url, fetchImpl) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', mode: 'cors', signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const declared = Number(res.headers.get('content-length'));
    if (declared > MAX_BYTES) throw new Error('Respuesta demasiado grande');
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error('Respuesta demasiado grande');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

/** Texto del sobre firmado publicado en GitHub Pages. */
export function fetchPackText(fetchImpl = globalThis.fetch.bind(globalThis)) {
  return getText(PACK_URL, fetchImpl);
}

/** Última versión publicada de la app (string x.y.z) o null. */
export async function fetchLatestVersion(fetchImpl = globalThis.fetch.bind(globalThis)) {
  const data = JSON.parse(await getText(VERSION_URL, fetchImpl));
  const v = data?.version;
  return typeof v === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v) ? v : null;
}
