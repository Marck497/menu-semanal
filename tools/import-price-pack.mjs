#!/usr/bin/env node
// Importa un pack de precios firmado al código de la app.
//
// Lo usa la Action semanal de ESTE repo (.github/workflows/precios.yml), que
// descarga el sobre firmado de la última Release del repo privado de precios
// con un token de SOLO LECTURA. Así el repo de precios no tiene permiso de
// escritura sobre la app: si se compromete, como mucho puede firmar precios
// malos, que pasan la misma validación que cualquier pack (nunca código).
//
// Comprobaciones antes de escribir nada:
//  - firma Ed25519 válida con una clave de src/data/keys.js;
//  - pack válido y SIN avisos (modo estricto);
//  - generatedAt posterior al pack actual (evita volver a uno viejo) y no
//    más de un día en el futuro.
//
// Uso: node tools/import-price-pack.mjs sobre.json
// Salida: "actualizado <id>" o "sin-cambios"; código 1 si se rechaza.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { verifyEnvelope, parsePricePack, isPlainObject, LIMITS } from '../src/domain/validate.js';
import { PRICE_KEYS } from '../src/data/keys.js';
import { CHAIN_IDS } from '../src/data/chains.js';
import { ZONE_IDS } from '../src/data/zones.js';
import { getIngredient } from '../src/data/ingredients.js';
import { writeManifest } from './build-sw-manifest.mjs';

const PRICES_FILE = fileURLToPath(new URL('../src/data/prices.js', import.meta.url));
const CATALOG = { chainIds: CHAIN_IDS, zoneIds: ZONE_IDS, getIngredient };
const DAY_MS = 86400000;

/** Literal JS seguro para un string (JSON escapado, sin </ ni separadores de línea). */
function jsString(s) {
  return JSON.stringify(s).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export function moduleSource(envelope) {
  return `// Generado por tools/import-price-pack.mjs. No editar a mano.
// Pack de precios firmado (ver docs/PRICES.md).

export default Object.freeze({
  payload: ${jsString(envelope.payload)},
  sig: ${jsString(envelope.sig)},
  keyId: ${jsString(envelope.keyId)},
});
`;
}

/**
 * @param {string} text  contenido del fichero del sobre
 * @param {{keys: Record<string,string>, current: object|null, now?: Date}} o
 */
export async function preparePack(text, { keys, current, now = new Date() }) {
  if (typeof text !== 'string' || text.length > LIMITS.packBytes * 2) return { ok: false, error: 'Sobre demasiado grande.' };
  let envelope;
  try {
    envelope = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El sobre no es JSON.' };
  }
  if (!isPlainObject(envelope)) return { ok: false, error: 'Sobre no válido.' };

  const verified = await verifyEnvelope(envelope, keys);
  if (!verified.ok) return { ok: false, error: verified.error };
  const parsed = parsePricePack(verified.payload, CATALOG);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  if (parsed.warnings.length > 0) return { ok: false, error: `El pack tiene avisos:\n- ${parsed.warnings.join('\n- ')}` };

  const generated = Date.parse(parsed.pack.generatedAt);
  if (generated > now.getTime() + DAY_MS) return { ok: false, error: 'El pack tiene fecha futura.' };

  if (current) {
    const cur = await verifyEnvelope(current, keys);
    const curPack = cur.ok ? parsePricePack(cur.payload, CATALOG) : null;
    if (curPack?.ok) {
      const curGenerated = Date.parse(curPack.pack.generatedAt);
      if (generated === curGenerated && cur.payload === verified.payload) return { ok: true, unchanged: true };
      if (generated <= curGenerated) return { ok: false, error: 'El pack no es más reciente que el actual.' };
    }
  }

  const clean = { payload: verified.payload, sig: envelope.sig, keyId: verified.keyId };
  return { ok: true, unchanged: false, pack: parsed.pack, source: moduleSource(clean) };
}

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error('Uso: node tools/import-price-pack.mjs sobre.json');
    process.exit(1);
  }
  const { default: current } = await import('../src/data/prices.js');
  const result = await preparePack(readFileSync(file, 'utf8'), { keys: PRICE_KEYS, current });
  if (!result.ok) {
    console.error(`Pack rechazado: ${result.error}`);
    process.exit(1);
  }
  if (result.unchanged) {
    console.log('sin-cambios');
    return;
  }
  writeFileSync(PRICES_FILE, result.source);
  writeManifest();
  console.log(`actualizado ${result.pack.id} (${result.pack.count} precios)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
