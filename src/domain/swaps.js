// Reglas fijas "cambia siempre X por Y" en todas las recetas.
//
// Se aplican al cargar el recetario (base y propias), así que el generador,
// la semana, los precios, las macros, la lista y el filtro de dieta ven ya la
// receta cambiada. La receta original no se toca: quitar la regla la devuelve.
//
// Cantidad: si las unidades son compatibles (g↔g, g↔ml, ud↔ud) se mantiene;
// si no, se usa una cantidad típica por ración del ingrediente nuevo.

import { isPlainObject } from './validate.js';

export const MAX_SWAPS = 30;

export function defaultServingQty(ing) {
  if (ing.unit === 'ud') return 1;
  return ing.pantry ? 5 : 100;
}

/** Cantidad equivalente al cambiar `from` por `to`. */
export function swapQty(qty, from, to) {
  const compatible = from.unit === to.unit || (from.unit !== 'ud' && to.unit !== 'ud');
  return compatible ? qty : defaultServingQty(to);
}

/**
 * Saneado: [{ from, to }] con ingredientes del catálogo, un solo cambio por
 * ingrediente de origen y sin cadenas (un destino no puede ser origen de otra).
 */
export function sanitizeSwaps(raw, ingSet) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const froms = new Set();
  for (const r of raw.slice(0, MAX_SWAPS)) {
    if (!isPlainObject(r) || !ingSet.has(r.from) || !ingSet.has(r.to) || r.from === r.to || froms.has(r.from)) continue;
    froms.add(r.from);
    out.push({ from: r.from, to: r.to });
  }
  const tos = new Set(out.map((r) => r.to));
  return out.filter((r) => !tos.has(r.from) && !froms.has(r.to));
}

/** Receta con las reglas aplicadas (la misma si no le afecta ninguna). */
export function applySwaps(recipe, swaps, getIngredient) {
  if (swaps.length === 0) return recipe;
  const map = new Map(swaps.map((s) => [s.from, s.to]));
  if (!recipe.ingredients.some((i) => map.has(i.id))) return recipe;
  const merged = new Map();
  const applied = [];
  for (const { id, qty } of recipe.ingredients) {
    const toId = map.get(id);
    const to = toId ? getIngredient(toId) : null;
    const from = getIngredient(id);
    if (to && from) {
      applied.push({ from: id, to: toId });
      merged.set(toId, (merged.get(toId) ?? 0) + swapQty(qty, from, to));
    } else {
      merged.set(id, (merged.get(id) ?? 0) + qty);
    }
  }
  return Object.freeze({
    ...recipe,
    ingredients: Object.freeze([...merged].map(([id, qty]) => Object.freeze({ id, qty }))),
    swapped: Object.freeze(applied),
  });
}
