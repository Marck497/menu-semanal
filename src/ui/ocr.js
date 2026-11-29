// Cliente del OCR de tickets (página).
//
// - La foto se decodifica aquí, se gira según su EXIF, se reduce a como mucho
//   1600 px de ancho y se pasa a gris. Al worker solo le llegan esos píxeles.
// - Nada sale del dispositivo y la foto no se guarda: cuando termina la
//   lectura se descarta.
// - El worker se crea con una política de Trusted Types que solo admite su
//   URL exacta (la CSP exige Trusted Types para cualquier script).

const WORKER_URL = './src/ocr/ocr-worker.js';
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const MAX_BYTES = 25 * 1024 * 1024;
const TARGET_WIDTH = 1600;
const MAX_SIDE = 4000;

let policy = null;
function workerUrl() {
  const tt = globalThis.trustedTypes;
  if (!tt) return WORKER_URL;
  policy ??= tt.createPolicy('menu-ocr', {
    createScriptURL: (s) => {
      if (s !== WORKER_URL) throw new Error('URL de worker no permitida');
      return s;
    },
  });
  return policy.createScriptURL(WORKER_URL);
}

export function ocrSupported() {
  return typeof Worker === 'function' && typeof WebAssembly === 'object' && typeof DecompressionStream === 'function' && typeof createImageBitmap === 'function';
}

/** Foto → { width, height, gray } listo para el OCR. */
export async function prepareImage(file) {
  if (!file) throw new Error('No se ha elegido ninguna foto.');
  if (file.type && !TYPES.has(file.type)) throw new Error('La foto debe ser JPEG, PNG o WebP.');
  if (file.size > MAX_BYTES) throw new Error('La foto pesa demasiado (máx. 25 MB).');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No se ha podido leer la imagen.');
  }
  const scale = Math.min(TARGET_WIDTH / bitmap.width, MAX_SIDE / bitmap.height, 2);
  const width = Math.max(16, Math.round(bitmap.width * scale));
  const height = Math.max(16, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c2d = canvas.getContext('2d', { willReadFrequently: true });
  c2d.imageSmoothingQuality = 'high';
  c2d.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const rgba = c2d.getImageData(0, 0, width, height).data;
  const gray = new Uint8Array(width * height);
  let min = 255;
  let max = 0;
  for (let i = 0, j = 0; j < gray.length; i += 4, j += 1) {
    const v = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
    gray[j] = v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  // Estira el contraste (los tickets térmicos salen grisáceos en las fotos).
  if (max - min > 16 && max - min < 250) {
    const k = 255 / (max - min);
    for (let j = 0; j < gray.length; j += 1) gray[j] = Math.round((gray[j] - min) * k);
  }
  canvas.width = 1; // libera la memoria del canvas
  return { width, height, gray };
}

/**
 * Lee el texto de una imagen preparada.
 * @param {(stage: 'load'|'read', value: number) => void} onProgress
 * @returns {{promise: Promise<{text: string, confidence: number}>, cancel: () => void}}
 */
export function recognize(image, onProgress) {
  const worker = new Worker(workerUrl(), { name: 'ocr' });
  let done = false;
  let rejectFn = null;
  const finish = () => { done = true; worker.terminate(); };
  const promise = new Promise((resolve, reject) => {
    rejectFn = reject;
    worker.addEventListener('message', (event) => {
      const d = event.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'progress' && (d.stage === 'load' || d.stage === 'read') && Number.isFinite(d.value)) onProgress?.(d.stage, Math.max(0, Math.min(1, d.value)));
      else if (d.type === 'result' && typeof d.text === 'string') { finish(); resolve({ text: d.text, confidence: Number(d.confidence) || 0 }); }
      else if (d.type === 'error') { finish(); reject(new Error('No se ha podido leer el ticket. Prueba con otra foto con más luz.')); }
    });
    worker.addEventListener('error', () => { finish(); reject(new Error('No se ha podido cargar el lector de tickets.')); });
    worker.postMessage({ type: 'recognize', width: image.width, height: image.height, gray: image.gray }, [image.gray.buffer]);
  });
  return {
    promise,
    cancel() {
      if (done) return;
      finish();
      rejectFn?.(new Error('cancelado'));
    },
  };
}
