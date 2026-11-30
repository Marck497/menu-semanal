// Generador de menús.
//
// 1. Filtra recetas por dieta, ingredientes a evitar, electrodomésticos y
//    descartadas.
// 2. Prueba muchas combinaciones aleatorias ponderadas (más peso a favoritas y
//    tipos preferidos), sin repetir receta y sin dos platos seguidos del mismo
//    tipo cuando se puede evitar. En la comida solo van recetas de comida o de
//    ambos momentos; en la cena, de cena o de ambos (si no hay, cualquiera).
// 3. Puntúa cada combinación: penalización fuerte por pasarse del presupuesto,
//    premio por variedad, favoritas y tipos preferidos y, con "priorizar
//    ahorro", premio por ticket más bajo.
// 4. Respeta los huecos bloqueados. Si nada cabe en el presupuesto, devuelve el
//    plan más barato encontrado e indica cuánto se pasa.

import { createRng, weightedIndex } from './rng.js';
import { emptyPlan, slotKeys, parseSlotKey, isRecipeSlot, planNeeds } from './plan.js';
import { recipeAllowed } from './profile.js';
import { fitsMeal } from './moments.js';
import { goalPenalty, hasGoals } from './goals.js';
import { recipeNutrition } from './nutrition.js';
import { priceNeeds, weeklyBudget, round2 } from './pricing.js';

export const DEFAULT_ATTEMPTS = 400;

/**
 * @param {object} o
 * @param {readonly object[]} o.recipes        recetas disponibles
 * @param {object} o.profile                   perfil normalizado
 * @param {object|null} o.currentPlan          plan actual (para respetar bloqueos)
 * @param {readonly string[]} [o.favorites]
 * @param {readonly string[]} [o.discarded]
 * @param {object} o.priceCtx                  contexto de precios
 * @param {Set<string>} o.pantry
 * @param {(id: string) => any} o.getIngredient
 * @param {number} o.seed
 * @param {number} [o.attempts]
 * @param {Map<string, number>} [o.fridge]  ingredientes de la nevera y su peso
 *                                  (3 si caducan pronto): se prioriza usarlos
 * @param {{protein: number|null, kcal: number|null}} [o.goals]  objetivos diarios por persona
 * @param {boolean} [o.fillOnly]   conserva TODAS las recetas del plan actual y
 *                                  solo rellena los huecos vacíos
 */
export function generatePlan({
  recipes, profile, currentPlan = null, favorites = [], discarded = [],
  priceCtx, pantry, getIngredient, seed, attempts = DEFAULT_ATTEMPTS, fillOnly = false, fridge = new Map(), goals = null,
}) {
  const rand = createRng(seed);
  const keys = slotKeys(profile.meals);
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const getRecipe = (id) => byId.get(id) ?? null;
  const favSet = new Set(favorites);
  const prefSet = new Set(profile.preferredTypes);
  const discardedSet = new Set(discarded);
  const budget = weeklyBudget(profile);

  // Plan base con los huecos bloqueados (o todos, con fillOnly) y sus sobras.
  const base = emptyPlan(profile.meals);
  if (currentPlan && currentPlan.meals === profile.meals) {
    for (const k of keys) {
      const v = currentPlan.slots[k];
      if (isRecipeSlot(v) && (v.locked || fillOnly) && byId.has(v.recipeId)) base.slots[k] = { ...v };
    }
    for (const k of keys) {
      const v = currentPlan.slots[k];
      if (v && typeof v.leftoverOf === 'string' && isRecipeSlot(base.slots[v.leftoverOf])) base.slots[k] = { ...v };
    }
  }
  const freeKeys = keys.filter((k) => base.slots[k] === null);
  const lockedIds = new Set(Object.values(base.slots).filter(isRecipeSlot).map((v) => v.recipeId));

  const eligible = recipes.filter((r) => !discardedSet.has(r.id) && recipeAllowed(r, profile, getIngredient));

  const byMeal = {
    comida: eligible.filter((r) => fitsMeal(r, 'comida')),
    cena: eligible.filter((r) => fitsMeal(r, 'cena')),
  };

  const nutrition = new Map();
  const nutritionOf = (id) => {
    if (!nutrition.has(id)) nutrition.set(id, byId.has(id) ? recipeNutrition(byId.get(id), getIngredient) : null);
    return nutrition.get(id);
  };
  const useGoals = hasGoals(goals);
  const mealsPerDay = profile.meals === 'comida-cena' ? 2 : 1;

  const evaluate = (plan) => {
    const priced = priceNeeds(planNeeds(plan, getRecipe, profile.people), priceCtx, pantry);
    const used = Object.values(plan.slots).filter(isRecipeSlot).map((v) => byId.get(v.recipeId));
    const types = new Set(used.map((r) => r.type));
    const favCount = used.filter((r) => favSet.has(r.id)).length;
    const prefCount = used.filter((r) => prefSet.has(r.type)).length;
    const over = Math.max(0, priced.ticket - budget);
    let score = types.size * 2 + favCount * 2 + prefCount;
    // Gastar lo de la nevera (más si caduca pronto), una vez por ingrediente.
    if (fridge.size > 0) {
      const usedIngs = new Set(used.flatMap((r) => r.ingredients.map((i) => i.id)));
      for (const [id, w] of fridge) if (usedIngs.has(id)) score += 3 * w;
    }
    if (useGoals) score -= goalPenalty(plan, nutritionOf, goals);
    if (over > 0) score -= 1000 + over * 100;
    if (profile.saveFirst) score -= priced.ticket * 1.5;
    return { score, ticket: priced.ticket, eaten: priced.eaten, over };
  };

  if (freeKeys.length === 0 || eligible.length === 0) {
    const ev = evaluate(base);
    return result(base, ev, budget, eligible.length === 0 && freeKeys.length > 0 ? 'no-recipes' : null);
  }

  const weightOf = (r, meal) => {
    let w = 1;
    if (favSet.has(r.id)) w += 3;
    if (prefSet.has(r.type)) w += 1;
    for (const i of r.ingredients) w += fridge.get(i.id) ?? 0;
    // Con objetivos, más probabilidad a las recetas que ayudan a cumplirlos.
    if (useGoals) {
      const n = nutritionOf(r.id);
      if (goals.protein !== null) w *= Math.min(2.5, Math.max(0.2, n.protein / (goals.protein / mealsPerDay)));
      if (goals.kcal !== null && n.kcal > goals.kcal / mealsPerDay) w *= 0.4;
    }
    return w;
  };

  let best = null;
  let cheapest = null;
  for (let a = 0; a < attempts; a += 1) {
    const plan = { meals: base.meals, slots: { ...base.slots } };
    const used = new Set(lockedIds);
    let prevType = null;
    for (const k of keys) {
      const v = plan.slots[k];
      if (v !== null) {
        prevType = isRecipeSlot(v) ? byId.get(v.recipeId).type : prevType;
        continue;
      }
      const { meal } = parseSlotKey(k);
      // Primero recetas de ese momento (comida o cena); si no queda ninguna,
      // cualquiera antes que dejar el hueco vacío.
      const forMeal = byMeal[meal].length > 0 ? byMeal[meal] : eligible;
      let pool = forMeal.filter((r) => !used.has(r.id) && r.type !== prevType);
      if (pool.length === 0) pool = forMeal.filter((r) => !used.has(r.id));
      if (pool.length === 0) pool = eligible.filter((r) => !used.has(r.id));
      if (pool.length === 0) pool = forMeal;
      const idx = weightedIndex(pool.map((r) => weightOf(r, meal)), rand);
      const r = pool[idx];
      plan.slots[k] = { recipeId: r.id, covers: 1, locked: false };
      used.add(r.id);
      prevType = r.type;
    }
    const ev = evaluate(plan);
    if (!best || ev.score > best.ev.score) best = { plan, ev };
    if (!cheapest || ev.ticket < cheapest.ev.ticket) cheapest = { plan, ev };
  }

  const chosen = best.ev.over > 0 ? cheapest : best;
  return result(chosen.plan, chosen.ev, budget, null);
}

function result(plan, ev, budget, error) {
  return {
    plan,
    ticket: ev.ticket,
    eaten: ev.eaten,
    budget: round2(budget),
    overBy: round2(ev.over),
    withinBudget: ev.over <= 0,
    error,
  };
}
