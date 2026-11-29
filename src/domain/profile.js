// Perfil del usuario: validación y filtros de recetas según dieta,
// ingredientes a evitar y electrodomésticos.

import { isPlainObject } from './validate.js';

export const DIETS = Object.freeze({
  omnivora: { label: 'Como de todo', excludes: [] },
  pescetariana: { label: 'Pescetariana', excludes: ['meat'] },
  vegetariana: { label: 'Vegetariana', excludes: ['meat', 'fish'] },
  vegana: { label: 'Vegana', excludes: ['meat', 'fish', 'dairy', 'egg'] },
});

export const MEAL_MODES = Object.freeze({
  cena: 'Solo cenas',
  'comida-cena': 'Comidas y cenas',
});

export const BUDGET_MODES = Object.freeze({
  weekly: 'Semanal',
  monthly: 'Mensual',
});

export const PROFILE_LIMITS = Object.freeze({
  minBudget: 5,
  maxBudget: 5000,
  minPeople: 1,
  maxPeople: 12,
});

/**
 * Valida y normaliza un perfil. Devuelve un objeto nuevo con solo los campos
 * conocidos.
 * @param {unknown} input
 * @param {{chainIds: readonly string[], zoneIds: readonly string[], ingredientIds: readonly string[], applianceIds: readonly string[], typeIds: readonly string[]}} catalog
 */
export function normalizeProfile(input, catalog) {
  const errors = [];
  if (!isPlainObject(input)) return { ok: false, errors: ['Perfil no válido.'] };

  const budget = Number(input.budget);
  if (!Number.isFinite(budget) || budget < PROFILE_LIMITS.minBudget || budget > PROFILE_LIMITS.maxBudget) {
    errors.push(`El presupuesto debe estar entre ${PROFILE_LIMITS.minBudget} y ${PROFILE_LIMITS.maxBudget} €.`);
  }
  const budgetMode = Object.hasOwn(BUDGET_MODES, input.budgetMode) ? input.budgetMode : null;
  if (!budgetMode) errors.push('Elige si el presupuesto es semanal o mensual.');

  const chainId = catalog.chainIds.includes(input.chainId) ? input.chainId : null;
  if (!chainId) errors.push('Elige un supermercado.');
  const zoneId = catalog.zoneIds.includes(input.zoneId) ? input.zoneId : null;
  if (!zoneId) errors.push('Elige tu zona.');

  const people = Number(input.people);
  if (!Number.isInteger(people) || people < PROFILE_LIMITS.minPeople || people > PROFILE_LIMITS.maxPeople) {
    errors.push(`Los comensales deben ser entre ${PROFILE_LIMITS.minPeople} y ${PROFILE_LIMITS.maxPeople}.`);
  }
  const meals = Object.hasOwn(MEAL_MODES, input.meals) ? input.meals : null;
  if (!meals) errors.push('Elige qué comidas quieres planificar.');
  const diet = Object.hasOwn(DIETS, input.diet) ? input.diet : null;
  if (!diet) errors.push('Elige un tipo de dieta.');

  const pick = (list, allowed) => (Array.isArray(list) ? [...new Set(list.filter((x) => allowed.includes(x)))] : []);
  const appliances = pick(input.appliances, catalog.applianceIds);
  const avoid = pick(input.avoid, catalog.ingredientIds);
  const preferredTypes = pick(input.preferredTypes, catalog.typeIds);

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    profile: Object.freeze({
      budget: Math.round(budget * 100) / 100,
      budgetMode,
      chainId,
      zoneId,
      people,
      meals,
      diet,
      glutenFree: input.glutenFree === true,
      appliances: Object.freeze(appliances),
      avoid: Object.freeze(avoid),
      preferredTypes: Object.freeze(preferredTypes),
      saveFirst: input.saveFirst === true,
    }),
  };
}

/** ¿Puede este perfil cocinar y comer esta receta? */
export function recipeAllowed(recipe, profile, getIngredient) {
  const excludes = DIETS[profile.diet]?.excludes ?? [];
  const avoid = new Set(profile.avoid);
  for (const { id } of recipe.ingredients) {
    if (avoid.has(id)) return false;
    const ing = getIngredient(id);
    if (!ing) return false;
    if (ing.flags.some((f) => excludes.includes(f))) return false;
    if (profile.glutenFree && ing.flags.includes('gluten')) return false;
  }
  const have = new Set(profile.appliances);
  return recipe.needs.every((group) => group.some((a) => have.has(a)));
}
