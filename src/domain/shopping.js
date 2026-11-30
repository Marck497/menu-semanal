// Lista de la compra.
//
// Se calcula SIEMPRE a partir del plan (las líneas de priceNeeds), así que se
// actualiza sola con cada cambio del menú. Lo único que se guarda aparte es:
//   checked  { 'ing:<id>' | 'custom:<id>': true }   lo ya metido en el carro
//   custom   [{ id, text, aisle }]                   artículos propios
//
// Compartir:
//   - texto por pasillos (Web Share o portapapeles), para cualquier persona;
//   - fichero JSON "menu-semanal/shopping-list" v1, que otra instalación de la
//     app importa como "lista recibida". Al importarlo se valida entero: es
//     un fichero que llega de fuera y no nos fiamos de él.

import { offerLabel } from './offers.js';
import { isPlainObject, isIsoDate } from './validate.js';
import { round2 } from './pricing.js';

const offerTag = (o) => (!o ? '' : o.kind === 'precio' ? ' · en oferta' : ` · oferta ${offerLabel(o)}`);

export const OTHER_AISLE = 'otros';
export const OTHER_AISLE_NAME = 'Otros';

export const SHOPPING_LIMITS = Object.freeze({
  fileBytes: 200_000,
  items: 300,
  custom: 100,
  checked: 1000,
  text: 80,
  detail: 60,
  chain: 40,
});

const KEY_RE = /^(ing|custom):[a-z0-9-]{1,40}$/;
const CUSTOM_ID_RE = /^[a-z0-9-]{1,40}$/;
// Controles, separadores de línea y marcas de dirección (evitan textos que se
// vean distintos de lo que son, p. ej. con U+202E).
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

/** Limpia un texto que escribe el usuario o que llega en un fichero. */
export function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(UNSAFE_CHARS, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function isShoppingKey(k) {
  return typeof k === 'string' && KEY_RE.test(k);
}

export function isCustomId(id) {
  return typeof id === 'string' && CUSTOM_ID_RE.test(id);
}

export function aisleName(aisles, id) {
  return Object.hasOwn(aisles, id) ? aisles[id] : OTHER_AISLE_NAME;
}

/**
 * Lista agrupada por pasillos en el orden de la cadena.
 * @param {object} o
 * @param {object[]} o.lines          priced.lines
 * @param {string[]} o.aisleOrder     orden de pasillos de la cadena
 * @param {Record<string,string>} o.aisles
 * @param {(id: string) => any} o.getIngredient
 * @param {{checked: object, custom: object[]}} o.shopping
 * @param {(qty: number, unit: string) => string} o.formatQty
 * @param {string} [o.chainId]       cadena elegida, para avisar de lo que no suele tener
 */
export function buildShoppingList({ lines, aisleOrder, aisles, getIngredient, shopping, formatQty, chainId }) {
  const checked = shopping?.checked ?? {};
  const groups = new Map();
  const pantry = [];
  const push = (aisle, item) => {
    const a = Object.hasOwn(aisles, aisle) ? aisle : OTHER_AISLE;
    if (!groups.has(a)) groups.set(a, []);
    groups.get(a).push(item);
  };

  for (const line of lines) {
    const ing = getIngredient(line.ingId);
    if (!ing) continue;
    if (line.inPantry) {
      pantry.push({ key: `ing:${line.ingId}`, name: ing.name, detail: `${formatQty(line.need, ing.unit)}${line.inFridge ? ' (en la nevera)' : ''}` });
      continue;
    }
    const key = `ing:${line.ingId}`;
    push(ing.aisle, {
      key,
      name: ing.name,
      // Se compra en paquetes enteros: el mismo ingrediente de varias recetas
      // ya viene sumado en `need`, y aquí se redondea a paquetes.
      detail: `${line.packs} × ${formatQty(line.packQty, ing.unit)}${offerTag(line.offer)}`,
      need: formatQty(line.need, ing.unit),
      cost: line.ticketCost,
      origin: line.origin,
      checked: checked[key] === true,
      custom: false,
      scarce: Boolean(chainId) && ing.notIn.includes(chainId),
      offer: line.offer ?? null,
      saving: line.saving ?? 0,
      extraPacks: line.extraPacks ?? 0,
    });
  }
  for (const c of shopping?.custom ?? []) {
    const key = `custom:${c.id}`;
    push(c.aisle, { key, id: c.id, name: c.text, detail: '', need: '', cost: 0, origin: null, checked: checked[key] === true, custom: true });
  }

  const order = [...aisleOrder.filter((a) => groups.has(a)), ...[...groups.keys()].filter((a) => !aisleOrder.includes(a) && a !== OTHER_AISLE)];
  if (groups.has(OTHER_AISLE)) order.push(OTHER_AISLE);

  const out = order.map((aisle) => ({ aisle, name: aisleName(aisles, aisle), items: groups.get(aisle) }));
  const items = out.flatMap((g) => g.items);
  const pending = items.filter((i) => !i.checked);
  return {
    groups: out,
    pantry,
    count: items.length,
    pendingCount: pending.length,
    total: round2(items.reduce((s, i) => s + i.cost, 0)),
    pendingTotal: round2(pending.reduce((s, i) => s + i.cost, 0)),
  };
}

/** Artículos que se comparten: lo que aún no está marcado. */
function pendingItems(list) {
  return list.groups.flatMap((g) => g.items.filter((i) => !i.checked).map((i) => ({ aisle: g.aisle, text: i.name, detail: i.detail })));
}

/**
 * Texto para mandar por mensajería, agrupado por pasillos.
 * @param {ReturnType<typeof buildShoppingList>} list
 * @param {{title: string, aisles: Record<string,string>}} o
 */
export function shoppingText(list, { title, aisles }) {
  const items = pendingItems(list);
  if (items.length === 0) return `${title}\n\nNo falta nada.`;
  const out = [title];
  let current = null;
  for (const it of items) {
    if (it.aisle !== current) {
      current = it.aisle;
      out.push('', aisleName(aisles, it.aisle).toUpperCase());
    }
    out.push(it.detail ? `- ${it.text} (${it.detail})` : `- ${it.text}`);
  }
  return out.join('\n');
}

/** Fichero importable en otra instalación. */
export function shoppingFile(list, { chain, createdAt }) {
  return {
    format: 'menu-semanal/shopping-list',
    version: 1,
    createdAt,
    chain: cleanText(chain, SHOPPING_LIMITS.chain),
    items: pendingItems(list),
  };
}

/**
 * Valida un fichero de lista recibido.
 * @param {string} text  contenido del fichero
 * @param {Record<string,string>} aisles
 * @returns {{ok: true, list: object} | {ok: false, error: string}}
 */
export function parseShoppingFile(text, aisles) {
  if (typeof text !== 'string') return { ok: false, error: 'Fichero no válido.' };
  if (text.length > SHOPPING_LIMITS.fileBytes) return { ok: false, error: 'El fichero es demasiado grande para ser una lista de la compra.' };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El fichero no es una lista de la compra de esta app (no es JSON).' };
  }
  return validateShoppingList(data, aisles);
}

/** Valida el objeto de una lista (también lo usamos al cargar lo guardado). */
export function validateShoppingList(data, aisles) {
  if (!isPlainObject(data) || data.format !== 'menu-semanal/shopping-list') {
    return { ok: false, error: 'El fichero no es una lista de la compra de esta app.' };
  }
  if (data.version !== 1) return { ok: false, error: 'Versión de lista no soportada. Actualiza la app.' };
  const allowed = new Set(['format', 'version', 'createdAt', 'chain', 'items', 'checked']);
  const extra = Object.keys(data).filter((k) => !allowed.has(k));
  if (extra.length > 0) return { ok: false, error: 'La lista tiene campos desconocidos.' };
  if (typeof data.createdAt !== 'string' || !isIsoDate(data.createdAt)) return { ok: false, error: 'La lista no tiene una fecha válida.' };
  if (data.chain !== undefined && typeof data.chain !== 'string') return { ok: false, error: 'Supermercado no válido.' };
  if (!Array.isArray(data.items) || data.items.length === 0) return { ok: false, error: 'La lista está vacía.' };
  if (data.items.length > SHOPPING_LIMITS.items) return { ok: false, error: `La lista tiene más de ${SHOPPING_LIMITS.items} artículos.` };

  const items = [];
  for (const it of data.items) {
    if (!isPlainObject(it)) return { ok: false, error: 'Hay un artículo con formato no válido.' };
    if (Object.keys(it).some((k) => k !== 'aisle' && k !== 'text' && k !== 'detail')) return { ok: false, error: 'Hay un artículo con campos desconocidos.' };
    if (typeof it.text !== 'string' || (it.detail !== undefined && typeof it.detail !== 'string') || typeof it.aisle !== 'string') {
      return { ok: false, error: 'Hay un artículo con formato no válido.' };
    }
    const textClean = cleanText(it.text, SHOPPING_LIMITS.text);
    if (!textClean) return { ok: false, error: 'Hay un artículo sin nombre.' };
    items.push({
      aisle: Object.hasOwn(aisles, it.aisle) ? it.aisle : OTHER_AISLE,
      text: textClean,
      detail: cleanText(it.detail ?? '', SHOPPING_LIMITS.detail),
    });
  }

  // `checked` solo existe en la copia guardada de esta instalación.
  const checked = Array.isArray(data.checked)
    ? [...new Set(data.checked.filter((i) => Number.isInteger(i) && i >= 0 && i < items.length))].sort((a, b) => a - b)
    : [];

  return {
    ok: true,
    list: {
      format: 'menu-semanal/shopping-list',
      version: 1,
      createdAt: data.createdAt.slice(0, 10),
      chain: cleanText(data.chain ?? '', SHOPPING_LIMITS.chain),
      items,
      checked,
    },
  };
}

/** Saneado de la parte guardada del estado (checked + custom). */
export function sanitizeShopping(raw, aisles) {
  const out = { checked: {}, custom: [] };
  if (!isPlainObject(raw)) return out;
  if (isPlainObject(raw.checked)) {
    for (const k of Object.keys(raw.checked).slice(0, SHOPPING_LIMITS.checked)) {
      if (isShoppingKey(k) && raw.checked[k] === true) out.checked[k] = true;
    }
  }
  if (Array.isArray(raw.custom)) {
    const seen = new Set();
    for (const c of raw.custom.slice(0, SHOPPING_LIMITS.custom)) {
      if (!isPlainObject(c) || !isCustomId(c.id) || seen.has(c.id)) continue;
      const text = cleanText(c.text, SHOPPING_LIMITS.text);
      if (!text) continue;
      seen.add(c.id);
      out.custom.push({ id: c.id, text, aisle: Object.hasOwn(aisles, c.aisle) ? c.aisle : OTHER_AISLE });
    }
  }
  return out;
}
