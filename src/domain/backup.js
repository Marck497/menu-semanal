// Copia de seguridad: un fichero JSON con todos tus datos.
//
// { format: 'menu-semanal/backup', version: 1, createdAt, appVersion,
//   state: { ... },                                 el estado completo
//   photos: { '<id de receta>': 'data:image/jpeg;base64,…' } }
//
// Al importar no nos fiamos de nada:
//  - tamaño máximo, JSON válido, formato y versión exactos, sin campos extra;
//  - el estado pasa por el mismo saneado que lo guardado (loadState);
//  - fotos: solo para recetas propias que existen y dicen tener foto, solo
//    data:image/jpeg|png|webp en base64, con tamaño máximo y cabecera de
//    fichero (bytes mágicos) que coincide con el tipo declarado.

import { isPlainObject } from './validate.js';

export const BACKUP_LIMITS = Object.freeze({ fileChars: 40_000_000, photoBytes: 6_000_000, photos: 200 });

const DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

export function buildBackup(state, photos, { appVersion, createdAt }) {
  return { format: 'menu-semanal/backup', version: 1, createdAt, appVersion, state, photos };
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToBase64(bytes) {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(bin);
}

/** ¿Los primeros bytes corresponden al tipo de imagen declarado? */
export function magicMatches(bytes, type) {
  const at = (i, ...v) => v.every((b, k) => bytes[i + k] === b);
  if (type === 'jpeg') return bytes.length > 3 && at(0, 0xff, 0xd8, 0xff);
  if (type === 'png') return bytes.length > 8 && at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (type === 'webp') return bytes.length > 12 && at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50);
  return false;
}

/** Valida una foto en data URL. @returns {{ok: true, type: string, bytes: Uint8Array} | {ok: false}} */
export function parsePhotoDataUrl(value) {
  if (typeof value !== 'string' || value.length > BACKUP_LIMITS.photoBytes * 1.4) return { ok: false };
  const m = DATA_URL_RE.exec(value);
  if (!m) return { ok: false };
  let bytes;
  try {
    bytes = base64ToBytes(m[2]);
  } catch {
    return { ok: false };
  }
  if (bytes.length === 0 || bytes.length > BACKUP_LIMITS.photoBytes || !magicMatches(bytes, m[1])) return { ok: false };
  return { ok: true, type: `image/${m[1]}`, bytes };
}

/**
 * @param {string} text
 * @param {(raw: unknown) => object} loadState  saneado del estado
 * @returns {{ok: true, state: object, photos: {id: string, type: string, bytes: Uint8Array}[], dropped: number, createdAt: string}
 *          | {ok: false, error: string}}
 */
export function parseBackup(text, loadState) {
  if (typeof text !== 'string') return { ok: false, error: 'Fichero no válido.' };
  if (text.length > BACKUP_LIMITS.fileChars) return { ok: false, error: 'El fichero es demasiado grande.' };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El fichero no es una copia de seguridad de esta app (no es JSON).' };
  }
  if (!isPlainObject(data) || data.format !== 'menu-semanal/backup') return { ok: false, error: 'El fichero no es una copia de seguridad de esta app.' };
  if (data.version !== 1) return { ok: false, error: 'Versión de copia no soportada. Actualiza la app.' };
  const allowed = new Set(['format', 'version', 'createdAt', 'appVersion', 'state', 'photos']);
  if (Object.keys(data).some((k) => !allowed.has(k))) return { ok: false, error: 'La copia tiene campos desconocidos.' };
  if (!isPlainObject(data.state)) return { ok: false, error: 'La copia no tiene datos.' };
  if (data.photos !== undefined && !isPlainObject(data.photos)) return { ok: false, error: 'Fotos con formato no válido.' };

  const state = loadState(data.state);
  if (!state.profile) return { ok: false, error: 'La copia no tiene un perfil válido.' };

  const withPhoto = new Set(state.myRecipes.filter((r) => r.photo).map((r) => r.id));
  const photos = [];
  let dropped = 0;
  const entries = Object.entries(data.photos ?? {});
  if (entries.length > BACKUP_LIMITS.photos) return { ok: false, error: 'La copia tiene demasiadas fotos.' };
  for (const [id, value] of entries) {
    if (!withPhoto.has(id)) { dropped += 1; continue; }
    const p = parsePhotoDataUrl(value);
    if (!p.ok) { dropped += 1; continue; }
    photos.push({ id, type: p.type, bytes: p.bytes });
  }
  // Recetas que dicen tener foto pero no la traen (o era mala): sin foto.
  const got = new Set(photos.map((p) => p.id));
  const fixed = { ...state, myRecipes: state.myRecipes.map((r) => (r.photo && !got.has(r.id) ? { ...r, photo: false } : r)) };
  return { ok: true, state: fixed, photos, dropped, createdAt: typeof data.createdAt === 'string' ? data.createdAt.slice(0, 10) : '' };
}
