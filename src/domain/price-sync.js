// Elegir el pack de precios más reciente entre varios sobres firmados.
//
// Lógica pura (sin red ni DOM) que usan la app Android, para aceptar el pack
// que descarga de GitHub Pages, y el arranque, para escoger entre el pack que
// viene dentro de la app y el último descargado. Mismas reglas que
// tools/import-price-pack.mjs: firma Ed25519 válida, pack sin avisos, fecha no
// futura y estrictamente más reciente que el actual (nadie puede devolver la
// app a un pack viejo).

import { verifyEnvelope, parsePricePack, isPlainObject, LIMITS } from './validate.js';

const DAY_MS = 86400000;

/**
 * Verifica y valida un sobre.
 * @returns {Promise<{ok: true, pack: object, warnings: string[], envelope: object} | {ok: false, error: string}>}
 */
export async function checkEnvelope(envelope, { keys, catalog, strict = false, now = new Date() }) {
  if (!isPlainObject(envelope)) return { ok: false, error: 'Sobre no válido.' };
  const verified = await verifyEnvelope(envelope, keys);
  if (!verified.ok) return { ok: false, error: verified.error };
  const parsed = parsePricePack(verified.payload, catalog);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  if (strict && parsed.warnings.length > 0) return { ok: false, error: 'El pack tiene avisos.' };
  if (Date.parse(parsed.pack.generatedAt) > now.getTime() + DAY_MS) return { ok: false, error: 'El pack tiene fecha futura.' };
  const clean = { payload: verified.payload, sig: envelope.sig, keyId: envelope.keyId };
  return { ok: true, pack: parsed.pack, warnings: parsed.warnings, envelope: clean };
}

/**
 * Acepta un sobre descargado solo si es válido, sin avisos y más reciente que
 * el pack actual.
 * @returns {Promise<{ok: true, pack, warnings, envelope} | {ok: false, unchanged?: true, error: string}>}
 */
export async function acceptNewer(envelope, currentPack, opts) {
  const checked = await checkEnvelope(envelope, { ...opts, strict: true });
  if (!checked.ok) return checked;
  if (currentPack && Date.parse(checked.pack.generatedAt) <= Date.parse(currentPack.generatedAt)) {
    return { ok: false, unchanged: true, error: 'El pack no es más reciente que el actual.' };
  }
  return checked;
}

/**
 * De varios sobres (el de la app y el guardado), devuelve el válido más
 * reciente, o el primer error si no hay ninguno válido.
 */
export async function newestEnvelope(envelopes, opts) {
  let best = null;
  let firstError = null;
  for (const env of envelopes) {
    if (env === null || env === undefined) continue;
    const r = await checkEnvelope(env, opts);
    if (!r.ok) {
      firstError ??= r.error;
      continue;
    }
    if (!best || Date.parse(r.pack.generatedAt) > Date.parse(best.pack.generatedAt)) best = r;
  }
  if (best) return best;
  return firstError ? { ok: false, error: firstError } : null;
}

/** Lee un sobre JSON de texto con límite de tamaño. */
export function parseEnvelopeText(text) {
  if (typeof text !== 'string' || text.length > LIMITS.packBytes * 2) return { ok: false, error: 'Sobre demasiado grande.' };
  try {
    const obj = JSON.parse(text);
    return isPlainObject(obj) ? { ok: true, envelope: obj } : { ok: false, error: 'Sobre no válido.' };
  } catch {
    return { ok: false, error: 'El sobre no es JSON.' };
  }
}

/** Compara versiones x.y.z. Devuelve >0 si a es mayor que b. */
export function compareVersions(a, b) {
  const pa = String(a).split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  }
  return 0;
}
