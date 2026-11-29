// Fotos de recetas propias.
//
// - Solo JPEG, PNG o WebP elegidos por el usuario (nada se descarga).
// - Se decodifican y se vuelven a codificar en un <canvas> a JPEG de como
//   mucho 1280 px: eso elimina los metadatos (EXIF, ubicación GPS, modelo de
//   móvil…) y deja fotos pequeñas.
// - Se guardan como Blob en el almacén "photos" de IndexedDB y se muestran con
//   una URL blob: local (la CSP solo permite img-src 'self' blob:).

import { RECIPE_LIMITS } from '../domain/user-recipes.js';

const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** @returns {Promise<{ok: true, blob: Blob} | {ok: false, error: string}>} */
export async function processPhoto(file) {
  if (!file) return { ok: false, error: 'No se ha elegido ninguna foto.' };
  if (!TYPES.has(file.type)) return { ok: false, error: 'La foto debe ser JPEG, PNG o WebP.' };
  if (file.size > RECIPE_LIMITS.photoBytes) return { ok: false, error: 'La foto pesa demasiado (máx. 15 MB).' };
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return { ok: false, error: 'No se ha podido leer la imagen.' };
  }
  const max = RECIPE_LIMITS.photoSide;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const hgt = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = hgt;
  const c2d = canvas.getContext('2d');
  c2d.drawImage(bitmap, 0, 0, w, hgt);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
  if (!blob) return { ok: false, error: 'No se ha podido procesar la imagen.' };
  return { ok: true, blob };
}

/**
 * Caché de URLs de fotos. url(id) devuelve la URL si ya está cargada; si no,
 * la carga en segundo plano y llama a onLoad para volver a pintar.
 */
export function createPhotoStore(db, onLoad) {
  const urls = new Map(); // id -> url | null (sin foto)
  const loading = new Set();

  function forget(id) {
    const u = urls.get(id);
    if (u) URL.revokeObjectURL(u);
    urls.delete(id);
  }

  return {
    url(id) {
      if (urls.has(id)) return urls.get(id);
      if (!loading.has(id)) {
        loading.add(id);
        db.get('photos', id).then((blob) => {
          urls.set(id, blob instanceof Blob ? URL.createObjectURL(blob) : null);
          loading.delete(id);
          if (blob instanceof Blob) onLoad();
        }).catch(() => { loading.delete(id); urls.set(id, null); });
      }
      return null;
    },
    async save(id, blob) {
      await db.put('photos', id, blob);
      forget(id);
    },
    async remove(id) {
      await db.delete('photos', id);
      forget(id);
    },
    /** Borra fotos de recetas que ya no existen (p. ej. tras borrar una receta). */
    async cleanup(keepIds) {
      const keys = await db.keys('photos');
      for (const k of keys) if (!keepIds.has(k)) await db.delete('photos', k);
    },
  };
}
