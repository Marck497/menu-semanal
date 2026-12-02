// Nevera: lo que ya tienes y quieres gastar, con fecha de caducidad opcional.
//
// state.fridge = [{ id, ingId, qty?, until? }]
//   qty   cantidad en la unidad del ingrediente (g, ml o ud); sin qty se
//         entiende que tienes de sobra para la semana
//   until fecha ISO de caducidad (o de "consumir preferentemente")
//
// Lo de la nevera se descuenta de la compra y el generador prioriza las
// recetas que lo usan, sobre todo si caduca en 3 días o menos. Lo caducado no
// cuenta (se avisa para tirarlo o quitarlo).

import { isPlainObject, isIsoDate } from './validate.js';
import { daysBetween } from './pricing.js';

export const FRIDGE_LIMITS = Object.freeze({ items: 100, maxQty: { g: 50_000, ml: 50_000, ud: 500 } });
export const SOON_DAYS = 3;
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

export function validateFridgeItem(input, { getIngredient }) {
  if (!isPlainObject(input)) return { ok: false, error: 'Dato no válido.' };
  if (typeof input.id !== 'string' || !ID_RE.test(input.id)) return { ok: false, error: 'Identificador no válido.' };
  const ing = typeof input.ingId === 'string' ? getIngredient(input.ingId) : null;
  if (!ing) return { ok: false, error: 'Elige el ingrediente.' };
  const item = { id: input.id, ingId: ing.id };
  if (input.qty !== undefined && input.qty !== null && input.qty !== '') {
    const qty = Number(input.qty);
    if (!Number.isFinite(qty) || qty <= 0 || qty > FRIDGE_LIMITS.maxQty[ing.unit]) return { ok: false, error: 'Revisa la cantidad.' };
    item.qty = Math.round(qty * 100) / 100;
  }
  if (input.until !== undefined && input.until !== null && input.until !== '') {
    if (typeof input.until !== 'string' || !isIsoDate(input.until)) return { ok: false, error: 'Revisa la fecha de caducidad.' };
    item.until = input.until;
  }
  return { ok: true, item };
}

export function sanitizeFridge(raw, o) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const ids = new Set();
  for (const it of raw.slice(0, FRIDGE_LIMITS.items * 2)) {
    const v = validateFridgeItem(it, o);
    if (!v.ok || ids.has(v.item.id)) continue;
    ids.add(v.item.id);
    out.push(v.item);
  }
  return out.slice(0, FRIDGE_LIMITS.items);
}

/** Días hasta que caduca (0 = hoy, negativo = caducado), o null sin fecha. */
export function daysLeft(item, today) {
  return item.until ? daysBetween(today, item.until) : null;
}

export function isExpired(item, today) {
  const d = daysLeft(item, today);
  return d !== null && d < 0;
}

/** Cantidad disponible por ingrediente (Infinity si alguna no tiene cantidad). */
export function fridgeStock(fridge, today) {
  const stock = new Map();
  for (const it of fridge) {
    if (isExpired(it, today)) continue;
    stock.set(it.ingId, (stock.get(it.ingId) ?? 0) + (it.qty ?? Infinity));
  }
  return stock;
}

/** Peso para el generador: 1 si lo tienes; 3 si caduca en SOON_DAYS días o menos. */
export function fridgeWeights(fridge, today) {
  const w = new Map();
  for (const it of fridge) {
    const d = daysLeft(it, today);
    if (d !== null && d < 0) continue;
    const v = d !== null && d <= SOON_DAYS ? 3 : 1;
    w.set(it.ingId, Math.max(w.get(it.ingId) ?? 0, v));
  }
  return w;
}

/** Lo que caduca dentro de una semana: ingrediente → { days, until } (lo más próximo). */
export const URGENT_DAYS = 6;
export function fridgeUrgent(fridge, today) {
  const m = new Map();
  for (const it of fridge) {
    const d = daysLeft(it, today);
    if (d === null || d < 0 || d > URGENT_DAYS) continue;
    if (!m.has(it.ingId) || d < m.get(it.ingId).days) m.set(it.ingId, { days: d, until: it.until });
  }
  return m;
}

/** "hoy", "mañana" o "el jueves" para una fecha ISO a `days` días de hoy. */
export function expiryWhen(iso, days) {
  if (days <= 0) return 'hoy';
  if (days === 1) return 'mañana';
  const names = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const [y, mo, d] = iso.split('-').map(Number);
  return `el ${names[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()]}`;
}

/** Recetas ordenadas por cuánto aprovechan la nevera (para sugerir). */
export function recipesUsingFridge(recipes, weights, limit = 6) {
  if (weights.size === 0) return [];
  return recipes
    .map((r) => ({ r, score: r.ingredients.reduce((s, i) => s + (weights.get(i.id) ?? 0), 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.r.name.localeCompare(b.r.name, 'es'))
    .slice(0, limit)
    .map((x) => x.r);
}
