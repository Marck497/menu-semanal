// Historial de precios: cómo sube o baja cada ingrediente.
//
// Se guarda el precio por kilo, litro o unidad (no el del paquete, para que un
// cambio de tamaño no parezca una subida) de cada ingrediente, por cadena y
// zona. Se apunta un punto cada vez que el precio que usa la app cambia, venga
// de donde venga: lo pones tú a mano, sale de un ticket o llega con el pack
// semanal. El primer punto es el precio que había antes (aunque sea estimado),
// para poder decir "+1,00 €/kg (+100 %)" desde el primer cambio.
//
// state.priceHistory = { 'cadena|zona': { idIngrediente: [[fecha, €/unidad, origen], …] } }

import { isPlainObject, isIsoDate } from './validate.js';

export const HISTORY_POINTS = 12; // por ingrediente y cadena/zona; se quedan los últimos
export const MAX_UNIT_PRICE = 100_000; // €/kg de una especia en sobre pequeño
const MIN_CHANGE = 0.01; // céntimo por kg/l/ud: menos es ruido de redondeo

export const UNIT_PRICE_LABEL = Object.freeze({ g: '€/kg', ml: '€/l', ud: '€/ud' });

const ORIGINS = new Set(['manual', 'ticket', 'real', 'otra-zona', 'indice', 'media', 'estimado']);

export function historyKey(chainId, zoneId) {
  return `${chainId}|${zoneId}`;
}

/** Precio por kg (g), litro (ml) o unidad (ud), redondeado al céntimo. */
export function unitPrice(price, packQty, unit) {
  if (!(price > 0) || !(packQty > 0)) return null;
  const u = unit === 'ud' ? price / packQty : (price / packQty) * 1000;
  return Math.round(u * 100) / 100;
}

/**
 * Apunta los precios que han cambiado. Devuelve el mismo objeto si nada cambia
 * (así no se guarda ni se repinta de más).
 * @param {object} history
 * @param {{key: string, today: string, items: {id: string, unitPrice: number, origin: string}[]}} o
 */
export function recordPrices(history, { key, today, items }) {
  const old = history[key] ?? {};
  let series = null;
  for (const { id, unitPrice: u, origin } of items) {
    if (!(u > 0) || u > MAX_UNIT_PRICE || !ORIGINS.has(origin)) continue;
    const points = old[id] ?? [];
    const last = points[points.length - 1];
    if (last && Math.abs(last[1] - u) < MIN_CHANGE) continue;
    series ??= { ...old };
    series[id] = [...points, [today, u, origin]].slice(-HISTORY_POINTS);
  }
  return series ? { ...history, [key]: series } : history;
}

/**
 * Variación del último precio respecto al anterior.
 * @returns {{from: number, to: number, delta: number, pct: number, date: string, origin: string} | null}
 */
export function lastChange(points) {
  if (!Array.isArray(points) || points.length < 2) return null;
  const [, from] = points[points.length - 2];
  const [date, to, origin] = points[points.length - 1];
  const delta = Math.round((to - from) * 100) / 100;
  return { from, to, delta, pct: Math.round(((to - from) / from) * 1000) / 10, date, origin };
}

/** Cambios recientes de una cadena/zona, del más nuevo al más viejo. */
export function recentChanges(series, { since, limit = 8 }) {
  const out = [];
  for (const [id, points] of Object.entries(series ?? {})) {
    const c = lastChange(points);
    if (c && c.date >= since) out.push({ id, ...c });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || Math.abs(b.pct) - Math.abs(a.pct)).slice(0, limit);
}

/** Saneado al cargar o al restaurar una copia. */
export function sanitizePriceHistory(raw, { chainIds, zoneIds, ingredientIds, today }) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  const ingSet = new Set(ingredientIds);
  for (const [key, series] of Object.entries(raw)) {
    const [chainId, zoneId, extra] = key.split('|');
    if (extra !== undefined || !chainIds.includes(chainId) || !zoneIds.includes(zoneId) || !isPlainObject(series)) continue;
    const clean = {};
    for (const [id, points] of Object.entries(series)) {
      if (!ingSet.has(id) || !Array.isArray(points)) continue;
      const ok = points.slice(-HISTORY_POINTS * 2).filter((p) => Array.isArray(p) && p.length === 3
        && typeof p[0] === 'string' && isIsoDate(p[0]) && p[0] <= today
        && typeof p[1] === 'number' && p[1] > 0 && p[1] <= MAX_UNIT_PRICE
        && ORIGINS.has(p[2]))
        .map(([d, u, o]) => [d, Math.round(u * 100) / 100, o])
        .slice(-HISTORY_POINTS);
      if (ok.length > 0) clean[id] = ok;
    }
    if (Object.keys(clean).length > 0) out[key] = clean;
  }
  return out;
}
