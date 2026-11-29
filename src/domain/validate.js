// Validación de datos que entran desde fuera del código de la app:
// packs de precios (y, en fases siguientes, copias de seguridad y packs de
// recetas).
//
// Principios:
//  - Lista blanca: solo se copian los campos conocidos y con el tipo exacto.
//  - Se construyen objetos nuevos; nunca se reutiliza el objeto recibido.
//  - Las claves peligrosas (__proto__, constructor, prototype) se ignoran.
//  - Los errores de entradas sueltas se convierten en avisos y la entrada se
//    descarta; los errores de estructura rechazan el pack entero.

export const LIMITS = Object.freeze({
  packBytes: 2 * 1024 * 1024,
  minPrice: 0.01,
  maxPrice: 500,
  maxPackQty: 100000,
  maxWarnings: 50,
});

export const UNITS = Object.freeze(['g', 'ml', 'ud']);
export const ENTRY_KINDS = Object.freeze(['real', 'indice', 'manual']);

const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;
const SLUG = /^[A-Za-z0-9._-]{1,80}$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export function isPlainObject(v) {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

export function safeKeys(obj) {
  return Object.keys(obj).filter((k) => !BAD_KEYS.has(k));
}

function isString(v, max) {
  return typeof v === 'string' && v.length <= max;
}

export function isIsoDate(v) {
  if (typeof v !== 'string' || !ISO_DATE.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
}

function isIsoDateTime(v) {
  return typeof v === 'string' && ISO_DATETIME.test(v) && Number.isFinite(Date.parse(v));
}

function isHttpsUrl(v) {
  if (!isString(v, 300)) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && u.username === '' && u.password === '';
  } catch {
    return false;
  }
}

function byteLength(text) {
  return new TextEncoder().encode(text).length;
}

class Warnings {
  constructor(max) {
    this.max = max;
    this.list = [];
    this.dropped = 0;
  }
  add(msg) {
    if (this.list.length < this.max) this.list.push(msg);
    else this.dropped += 1;
  }
  result() {
    if (this.dropped > 0) return [...this.list, `y ${this.dropped} avisos más`];
    return this.list;
  }
}

/** Clave interna de una entrada de precio. */
export function priceKey(chainId, zoneId, ingId) {
  return `${chainId}|${zoneId}|${ingId}`;
}

/**
 * Valida un pack de precios ya parseado.
 * @param {unknown} obj
 * @param {{chainIds: readonly string[], zoneIds: readonly string[], getIngredient: (id: string) => any}} catalog
 * @returns {{ok: true, pack: object, warnings: string[]} | {ok: false, error: string}}
 */
export function validatePricePack(obj, catalog) {
  if (!isPlainObject(obj)) return { ok: false, error: 'El pack no es un objeto JSON.' };
  if (obj.format !== 'menu-semanal/prices') return { ok: false, error: 'Formato de pack desconocido.' };
  if (obj.version !== 1) return { ok: false, error: 'Versión de pack no soportada.' };
  if (!isString(obj.id, 80) || !SLUG.test(obj.id)) return { ok: false, error: 'Identificador de pack no válido.' };
  if (!isIsoDateTime(obj.generatedAt)) return { ok: false, error: 'Fecha de generación no válida.' };
  if (obj.currency !== 'EUR') return { ok: false, error: 'Solo se aceptan precios en euros.' };
  if (!isPlainObject(obj.chains)) return { ok: false, error: 'Falta la lista de cadenas.' };

  const warnings = new Warnings(LIMITS.maxWarnings);
  const chainIds = new Set(catalog.chainIds);
  const zoneIds = new Set(catalog.zoneIds);

  const source = {};
  if (obj.source !== undefined) {
    if (!isPlainObject(obj.source)) return { ok: false, error: 'Campo source no válido.' };
    if (isString(obj.source.summary, 200)) source.summary = obj.source.summary;
    if (isString(obj.source.license, 60)) source.license = obj.source.license;
    if (isString(obj.source.attribution, 500)) source.attribution = obj.source.attribution;
    if (isHttpsUrl(obj.source.url)) source.url = obj.source.url;
  }

  const entries = new Map();
  let accepted = 0;

  for (const chainId of safeKeys(obj.chains)) {
    if (!chainIds.has(chainId)) {
      warnings.add(`Cadena desconocida ignorada: ${chainId.slice(0, 40)}`);
      continue;
    }
    const chain = obj.chains[chainId];
    if (!isPlainObject(chain) || !isPlainObject(chain.zones)) {
      warnings.add(`Cadena ${chainId} sin zonas válidas.`);
      continue;
    }
    for (const zoneId of safeKeys(chain.zones)) {
      if (!zoneIds.has(zoneId)) {
        warnings.add(`Zona desconocida ignorada: ${zoneId.slice(0, 40)}`);
        continue;
      }
      const zone = chain.zones[zoneId];
      if (!isPlainObject(zone) || !isPlainObject(zone.items)) {
        warnings.add(`${chainId}/${zoneId} sin artículos válidos.`);
        continue;
      }
      for (const ingId of safeKeys(zone.items)) {
        const ing = catalog.getIngredient(ingId);
        if (!ing) {
          warnings.add(`Ingrediente desconocido ignorado: ${ingId.slice(0, 40)}`);
          continue;
        }
        const entry = validateEntry(zone.items[ingId], ing, zoneId, zoneIds);
        if (typeof entry === 'string') {
          warnings.add(`${chainId}/${zoneId}/${ingId}: ${entry}`);
          continue;
        }
        entries.set(priceKey(chainId, zoneId, ingId), entry);
        accepted += 1;
      }
    }
  }

  return {
    ok: true,
    pack: Object.freeze({
      id: obj.id,
      generatedAt: obj.generatedAt,
      source: Object.freeze(source),
      entries,
      count: accepted,
    }),
    warnings: warnings.result(),
  };
}

function validateEntry(e, ing, zoneId, zoneIds) {
  if (!isPlainObject(e)) return 'entrada no válida';
  if (typeof e.price !== 'number' || !Number.isFinite(e.price)) return 'precio no numérico';
  if (e.price < LIMITS.minPrice || e.price > LIMITS.maxPrice) return 'precio fuera de rango';
  if (!isPlainObject(e.pack)) return 'falta el tamaño del paquete';
  const { qty, unit } = e.pack;
  if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0 || qty > LIMITS.maxPackQty) {
    return 'tamaño de paquete no válido';
  }
  if (!UNITS.includes(unit)) return 'unidad no válida';
  if (unit !== ing.unit) return `unidad ${unit} distinta de la del ingrediente (${ing.unit})`;
  if (!ENTRY_KINDS.includes(e.kind)) return 'tipo de precio no válido';
  if (e.regular !== true) return 'solo se aceptan precios sin oferta (regular: true)';
  if (!isIsoDate(e.observedAt)) return 'fecha de observación no válida';
  if (e.source !== undefined && !(isString(e.source, 40) && SLUG.test(e.source))) return 'fuente no válida';
  if (e.zoneFrom !== undefined) {
    if (!zoneIds.has(e.zoneFrom) || e.zoneFrom === zoneId) return 'zoneFrom no válido';
  }
  return Object.freeze({
    price: e.price,
    packQty: qty,
    kind: e.kind,
    source: e.source ?? null,
    observedAt: e.observedAt,
    zoneFrom: e.zoneFrom ?? null,
  });
}

/**
 * Parsea y valida el texto de un pack de precios.
 */
export function parsePricePack(text, catalog) {
  if (typeof text !== 'string') return { ok: false, error: 'El pack debe ser texto.' };
  if (byteLength(text) > LIMITS.packBytes) return { ok: false, error: 'El pack supera los 2 MB.' };
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El pack no es JSON válido.' };
  }
  return validatePricePack(obj, catalog);
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Verifica un sobre firmado { payload, sig, keyId } con Ed25519.
 * @param {unknown} envelope
 * @param {Record<string, string>} keys  keyId -> clave pública raw en base64
 * @returns {Promise<{ok: true, payload: string, keyId: string} | {ok: false, error: string}>}
 */
export async function verifyEnvelope(envelope, keys, subtle = globalThis.crypto?.subtle) {
  if (!isPlainObject(envelope)) return { ok: false, error: 'Sobre de firma no válido.' };
  const { payload, sig, keyId } = envelope;
  if (!isString(payload, LIMITS.packBytes)) return { ok: false, error: 'Contenido del sobre no válido.' };
  if (!isString(sig, 200) || !BASE64.test(sig)) return { ok: false, error: 'Firma no válida.' };
  if (!isString(keyId, 80) || !SLUG.test(keyId)) return { ok: false, error: 'Identificador de clave no válido.' };
  if (!Object.hasOwn(keys, keyId)) return { ok: false, error: 'Clave de firma desconocida.' };
  if (!subtle) return { ok: false, error: 'Este navegador no permite verificar firmas.' };

  try {
    const key = await subtle.importKey('raw', base64ToBytes(keys[keyId]), { name: 'Ed25519' }, false, ['verify']);
    const valid = await subtle.verify({ name: 'Ed25519' }, key, base64ToBytes(sig), new TextEncoder().encode(payload));
    if (!valid) return { ok: false, error: 'La firma no coincide.' };
    return { ok: true, payload, keyId };
  } catch {
    return { ok: false, error: 'No se ha podido verificar la firma.' };
  }
}
