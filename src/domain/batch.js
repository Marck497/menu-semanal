// Batch cooking: cocinar la semana (o parte) en una sesión.
//
// A partir del plan saca:
//   - qué recetas cocinar en la sesión y cuántas raciones (sobras incluidas),
//     en orden: primero el horno (se precalienta una vez), luego los guisos
//     largos en los fuegos y al final lo rápido;
//   - qué conviene hacer el mismo día (huevos, ensaladas, plancha y rápidas),
//     o porque no aguanta hasta el jueves;
//   - qué congelar: lo que se come del jueves en adelante y congela bien;
//   - la preparación común: cuánto pelar y picar de cada verdura para todo.
// Se supone que la sesión es el domingo anterior (o el día que elijas): de 1
// a 3 días en la nevera, más tiempo en el congelador.

import { DAYS, isRecipeSlot, isLeftoverSlot } from './plan.js';

const FREEZES = new Set(['legumbre', 'carne', 'verdura']);
const FRESH_WORDS = /ensalada|plancha|revuelto|tortilla francesa|gazpacho|salmorejo/i;
export const FRIDGE_DAYS = 3;

function dayIndex(key) {
  return DAYS.findIndex((d) => d.id === key.split('-')[0]);
}

function mainAppliance(recipe) {
  const all = recipe.needs.flat();
  if (all.includes('horno') && recipe.needs.some((g) => g.length === 1 && g[0] === 'horno')) return 'horno';
  if (all.includes('olla-lenta') && !all.includes('placa')) return 'olla-lenta';
  return all[0] ?? 'placa';
}

/** ¿Mejor hacerla en el momento? */
export function isFresh(recipe) {
  return recipe.type === 'huevo' || recipe.time <= 15 || FRESH_WORDS.test(recipe.name);
}

export function freezes(recipe) {
  return FREEZES.has(recipe.type) && !FRESH_WORDS.test(recipe.name);
}

/**
 * @param {object} plan
 * @param {(id: string) => object|null} getRecipe
 * @param {(id: string) => object} getIngredient
 * @param {number} people
 */
export function buildBatchPlan(plan, getRecipe, getIngredient, people) {
  const byRecipe = new Map();
  for (const [key, v] of Object.entries(plan.slots)) {
    let src = null;
    if (isRecipeSlot(v)) src = { key, v };
    else if (isLeftoverSlot(v) && isRecipeSlot(plan.slots[v.leftoverOf])) src = { key: v.leftoverOf, v: plan.slots[v.leftoverOf] };
    if (!src) continue;
    const recipe = getRecipe(src.v.recipeId);
    if (!recipe) continue;
    if (!byRecipe.has(recipe.id)) byRecipe.set(recipe.id, { recipe, eatKeys: [] });
    byRecipe.get(recipe.id).eatKeys.push(key);
  }

  const cook = [];
  const fresh = [];
  for (const { recipe, eatKeys } of byRecipe.values()) {
    const days = eatKeys.map(dayIndex).sort((a, b) => a - b);
    const servings = eatKeys.length * people;
    const late = days.some((d) => d >= FRIDGE_DAYS);
    const entry = { recipe, servings, eatKeys, appliance: mainAppliance(recipe), freeze: late && freezes(recipe), firstDay: days[0] };
    if (isFresh(recipe) || (late && !freezes(recipe) && days[0] >= FRIDGE_DAYS)) fresh.push(entry);
    else cook.push(entry);
  }

  const rank = { horno: 0, 'olla-lenta': 1, placa: 2, freidora: 3, microondas: 4 };
  cook.sort((a, b) => (rank[a.appliance] ?? 5) - (rank[b.appliance] ?? 5) || b.recipe.time - a.recipe.time || a.firstDay - b.firstDay);
  fresh.sort((a, b) => a.firstDay - b.firstDay);

  // Preparación común: fruta y verdura de lo que se cocina en la sesión.
  const prep = new Map();
  for (const { recipe, servings } of cook) {
    for (const { id, qty } of recipe.ingredients) {
      const ing = getIngredient(id);
      if (!ing || ing.aisle !== 'fruta-verdura') continue;
      if (!prep.has(id)) prep.set(id, { ingId: id, qty: 0, recipes: [] });
      const p = prep.get(id);
      p.qty += qty * servings;
      p.recipes.push(recipe.name);
    }
  }

  const ovenTime = cook.filter((c) => c.appliance === 'horno').reduce((s, c) => s + c.recipe.time, 0);
  const stoveTime = cook.filter((c) => c.appliance !== 'horno').reduce((s, c) => s + c.recipe.time, 0);
  return {
    cook,
    fresh,
    prep: [...prep.values()].filter((p) => p.recipes.length > 1 || p.qty >= 300).sort((a, b) => b.recipes.length - a.recipes.length || b.qty - a.qty),
    totalTime: ovenTime + stoveTime,
    // Horno y fuegos a la vez; en los fuegos, dos cosas a la vez como mucho.
    parallelTime: Math.max(ovenTime, Math.ceil(stoveTime / 2)),
  };
}
