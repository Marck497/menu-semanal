// Elegir la semana deslizando, hueco a hueco (lunes comida, lunes cena…).
//
// Para cada hueco se ofrece una cola de recetas que encajan con el perfil y
// con ese momento (comida o cena), sin repetir lo ya elegido, con las
// favoritas y lo de la nevera primero y evitando el mismo tipo que el hueco
// anterior. "No" la quita de la sesión; "Sí" la pone en el hueco (fijada) y
// pasa al siguiente. Lo que se deja sin elegir lo rellena el generador al
// terminar, con el presupuesto y los objetivos.

import { createRng } from './rng.js';
import { emptyPlan, slotKeys, parseSlotKey, isRecipeSlot, planNeeds } from './plan.js';
import { recipeAllowed } from './profile.js';
import { fitsMeal } from './moments.js';
import { priceNeeds, round2 } from './pricing.js';

/** Sesión nueva: conserva lo fijado del plan actual; el resto, vacío. */
export function startPickSession(currentPlan, mode, seed = 1) {
  const plan = emptyPlan(mode);
  if (currentPlan && currentPlan.meals === mode) {
    for (const k of Object.keys(plan.slots)) {
      const v = currentPlan.slots[k];
      if (isRecipeSlot(v) && v.locked) plan.slots[k] = { ...v, covers: 1 };
    }
  }
  const keys = slotKeys(mode).filter((k) => plan.slots[k] === null);
  return { plan, keys, index: 0, rejected: new Set(), seed, history: [] };
}

export function currentKey(s) {
  return s.index < s.keys.length ? s.keys[s.index] : null;
}

function prevTypeFor(s, key, getRecipe) {
  const keys = slotKeys(s.plan.meals);
  const i = keys.indexOf(key);
  for (let j = i - 1; j >= 0; j -= 1) {
    const v = s.plan.slots[keys[j]];
    if (isRecipeSlot(v)) return getRecipe(v.recipeId)?.type ?? null;
  }
  return null;
}

/**
 * Cola de recetas para el hueco actual.
 * @returns {object[]}
 */
export function pickQueue(s, { recipes, profile, getIngredient, getRecipe, discarded, favorites, fridge = new Map() }) {
  const key = currentKey(s);
  if (!key) return [];
  const { meal } = parseSlotKey(key);
  const used = new Set(Object.values(s.plan.slots).filter(isRecipeSlot).map((v) => v.recipeId));
  const prevType = prevTypeFor(s, key, getRecipe);
  const rand = createRng((s.seed * 31 + s.index * 7 + 1) >>> 0);
  const base = recipes.filter((r) => !discarded.has(r.id) && !used.has(r.id) && recipeAllowed(r, profile, getIngredient));
  let pool = base.filter((r) => !s.rejected.has(r.id) && fitsMeal(r, meal));
  // Si ya has dicho que no a todo lo de ese momento, vuelven a salir.
  if (pool.length === 0) pool = base.filter((r) => fitsMeal(r, meal));
  if (pool.length === 0) pool = base;
  return pool
    .map((r) => ({
      r,
      score: (favorites.has(r.id) ? 3 : 0)
        + r.ingredients.reduce((sum, i) => sum + (fridge.get(i.id) ?? 0), 0)
        + (r.type !== prevType ? 1 : 0)
        + rand() * 2,
    }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.r);
}

/** Sí: pone la receta en el hueco actual (fijada) y avanza. */
export function acceptPick(s, recipeId) {
  const key = currentKey(s);
  if (!key) return s;
  return { ...s, plan: { ...s.plan, slots: { ...s.plan.slots, [key]: { recipeId, covers: 1, locked: true } } }, index: s.index + 1, history: [...s.history, key] };
}

/** No: fuera de esta sesión. */
export function rejectPick(s, recipeId) {
  return { ...s, rejected: new Set([...s.rejected, recipeId]) };
}

/** Deja el hueco para que lo rellene la app. */
export function skipSlot(s) {
  return currentKey(s) ? { ...s, index: s.index + 1, history: [...s.history, null] } : s;
}

/** Vuelve al hueco anterior y lo vacía. */
export function backPick(s) {
  if (s.index === 0) return s;
  const key = s.keys[s.index - 1];
  return { ...s, plan: { ...s.plan, slots: { ...s.plan.slots, [key]: null } }, index: s.index - 1, history: s.history.slice(0, -1) };
}

/**
 * Presupuesto de lo elegido hasta ahora y lo que añadiría `recipe` en el hueco actual.
 * @returns {{spent: number, left: number, add: number|null, freeSlots: number}}
 */
export function pickBudget(s, { budget, priceCtx, pantry, getRecipe, people, recipe = null }) {
  const ticketOf = (plan) => priceNeeds(planNeeds(plan, getRecipe, people), priceCtx, pantry).ticket;
  const spent = ticketOf(s.plan);
  let add = null;
  const key = currentKey(s);
  if (recipe && key) {
    add = round2(ticketOf({ ...s.plan, slots: { ...s.plan.slots, [key]: { recipeId: recipe.id, covers: 1, locked: true } } }) - spent);
  }
  return { spent, left: round2(budget - spent), add, freeSlots: s.keys.length - s.index };
}
