// Recetas propias: validación, colecciones y utilidades de biblioteca.
//
// Una receta propia tiene la misma forma que las del recetario (cantidades por
// ración en la unidad base del ingrediente) y además:
//   origin   'mine' (escrita a mano) o 'importada' (pegada como texto)
//   mine     true
//   photo    true si tiene foto (la foto se guarda aparte, como Blob, en el
//            almacén "photos" de IndexedDB con el id de la receta como clave)
//
// Solo se aceptan ingredientes del catálogo: así cada receta propia tiene
// precio, pasillo, macros y entra en el generador como cualquier otra.

import { fitsMeal } from './moments.js';
import { isPlainObject } from './validate.js';
import { cleanText } from './shopping.js';
import { recipeNutrition } from './nutrition.js';
import { costPerServing } from './pricing.js';
import { recipeAllowed, DIETS } from './profile.js';

export const RECIPE_LIMITS = Object.freeze({
  recipes: 200,
  name: 60,
  minName: 2,
  ingredients: 30,
  steps: 30,
  step: 400,
  maxTime: 600,
  maxServings: 12,
  collections: 50,
  collectionName: 40,
  collectionRecipes: 300,
  photoBytes: 15 * 1024 * 1024,
  photoSide: 1280,
});

const USER_ID_RE = /^u-[a-z0-9-]{1,40}$/;
const COLLECTION_ID_RE = /^[a-z0-9-]{1,40}$/;
const MAX_QTY = Object.freeze({ g: 2000, ml: 3000, ud: 50 });

export function isUserRecipeId(id) {
  return typeof id === 'string' && USER_ID_RE.test(id);
}

export function isCollectionId(id) {
  return typeof id === 'string' && COLLECTION_ID_RE.test(id);
}

/** Redondeo de cantidades por ración: 1 decimal para 'ud', entero si no. */
function roundQty(qty, unit) {
  return unit === 'ud' ? Math.round(qty * 10) / 10 : Math.round(qty);
}

/**
 * Valida una receta propia.
 *
 * `input.ingredients[].qty` son cantidades para `input.servings` raciones; se
 * guardan divididas entre las raciones (por ración, como el recetario).
 * Si `input.perServing` es true, ya vienen por ración (lo guardado).
 *
 * @param {unknown} input
 * @param {{getIngredient: (id: string) => any, applianceIds: readonly string[], typeIds: readonly string[]}} catalog
 * @returns {{ok: true, recipe: object} | {ok: false, errors: string[]}}
 */
export function validateRecipe(input, catalog) {
  if (!isPlainObject(input)) return { ok: false, errors: ['Receta no válida.'] };
  const errors = [];

  const id = isUserRecipeId(input.id) ? input.id : null;
  if (!id) errors.push('Identificador de receta no válido.');

  const name = cleanText(input.name, RECIPE_LIMITS.name);
  if (name.length < RECIPE_LIMITS.minName) errors.push('Ponle un nombre a la receta.');

  const type = typeof input.type === 'string' && catalog.typeIds.includes(input.type) ? input.type : null;
  if (!type) errors.push('Elige el tipo de plato.');

  const time = Number(input.time);
  if (!Number.isInteger(time) || time < 1 || time > RECIPE_LIMITS.maxTime) errors.push(`El tiempo debe estar entre 1 y ${RECIPE_LIMITS.maxTime} minutos.`);

  const servings = input.perServing === true ? 1 : Number(input.servings);
  if (!Number.isInteger(servings) || servings < 1 || servings > RECIPE_LIMITS.maxServings) {
    errors.push(`Las raciones deben estar entre 1 y ${RECIPE_LIMITS.maxServings}.`);
  }

  // Electrodomésticos: lista de grupos; hace falta uno de cada grupo.
  const needs = [];
  if (Array.isArray(input.needs)) {
    for (const group of input.needs.slice(0, 5)) {
      const g = (Array.isArray(group) ? group : [group]).filter((a) => typeof a === 'string' && catalog.applianceIds.includes(a));
      const unique = [...new Set(g)];
      if (unique.length > 0) needs.push(unique);
    }
  }

  const ingredients = [];
  if (!Array.isArray(input.ingredients) || input.ingredients.length === 0) {
    errors.push('Añade al menos un ingrediente.');
  } else if (input.ingredients.length > RECIPE_LIMITS.ingredients) {
    errors.push(`Máximo ${RECIPE_LIMITS.ingredients} ingredientes.`);
  } else {
    const byId = new Map();
    input.ingredients.forEach((it, i) => {
      const ing = isPlainObject(it) && typeof it.id === 'string' ? catalog.getIngredient(it.id) : null;
      if (!ing) {
        errors.push(`Ingrediente ${i + 1}: elige uno de la lista.`);
        return;
      }
      const qty = Number(it.qty);
      if (!Number.isFinite(qty) || qty <= 0) {
        errors.push(`${ing.name}: pon una cantidad mayor que 0.`);
        return;
      }
      byId.set(ing.id, (byId.get(ing.id) ?? 0) + qty);
    });
    if (Number.isInteger(servings) && servings >= 1) {
      for (const [ingId, total] of byId) {
        const ing = catalog.getIngredient(ingId);
        const perServing = roundQty(total / servings, ing.unit);
        if (perServing > MAX_QTY[ing.unit]) {
          errors.push(`${ing.name}: cantidad por ración demasiado grande.`);
          continue;
        }
        ingredients.push(Object.freeze({ id: ingId, qty: Math.max(perServing, ing.unit === 'ud' ? 0.1 : 1) }));
      }
    }
  }

  const rawSteps = Array.isArray(input.steps) ? input.steps : typeof input.steps === 'string' ? input.steps.split('\n') : [];
  const steps = rawSteps.map((s) => cleanText(s, RECIPE_LIMITS.step)).filter(Boolean);
  if (steps.length > RECIPE_LIMITS.steps) errors.push(`Máximo ${RECIPE_LIMITS.steps} pasos.`);

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    recipe: Object.freeze({
      id,
      name,
      type,
      time,
      needs: Object.freeze(needs.map((g) => Object.freeze(g))),
      ingredients: Object.freeze(ingredients),
      steps: Object.freeze(steps),
      origin: input.origin === 'importada' ? 'importada' : 'mine',
      mine: true,
      photo: input.photo === true,
    }),
  };
}

/** Saneado de las recetas propias guardadas (descarta las que no validan). */
export function sanitizeRecipes(raw, catalog) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const r of raw.slice(0, RECIPE_LIMITS.recipes)) {
    const v = validateRecipe(isPlainObject(r) ? { ...r, perServing: true } : r, catalog);
    if (v.ok && !seen.has(v.recipe.id)) {
      seen.add(v.recipe.id);
      out.push(v.recipe);
    }
  }
  return out;
}

/** Saneado de colecciones: [{ id, name, recipeIds }]. */
export function sanitizeCollections(raw, recipeIdSet) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const c of raw.slice(0, RECIPE_LIMITS.collections)) {
    if (!isPlainObject(c) || !isCollectionId(c.id) || seen.has(c.id)) continue;
    const name = cleanText(c.name, RECIPE_LIMITS.collectionName);
    if (!name) continue;
    seen.add(c.id);
    const ids = Array.isArray(c.recipeIds) ? c.recipeIds.filter((id) => typeof id === 'string' && recipeIdSet.has(id)) : [];
    out.push({ id: c.id, name, recipeIds: [...new Set(ids)].slice(0, RECIPE_LIMITS.collectionRecipes) });
  }
  return out;
}

// --- Biblioteca ---------------------------------------------------------------

export const SORTS = Object.freeze({
  coste: 'Más baratas',
  tiempo: 'Más rápidas',
  proteina: 'Más proteína',
  kcal: 'Menos calorías',
  nombre: 'Nombre',
});

/** Minúsculas y sin tildes, para buscar sin preocuparse de acentos. */
export function searchKey(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/**
 * Por qué una receta no encaja con el perfil (lista vacía si encaja).
 * @returns {string[]}
 */
export function whyNotAllowed(recipe, profile, getIngredient, applianceNames) {
  if (recipeAllowed(recipe, profile, getIngredient)) return [];
  const reasons = [];
  const excludes = DIETS[profile.diet]?.excludes ?? [];
  const avoid = new Set(profile.avoid);
  for (const { id } of recipe.ingredients) {
    const ing = getIngredient(id);
    if (!ing) continue;
    if (avoid.has(id)) reasons.push(`lleva ${ing.name.toLowerCase()}, que prefieres evitar`);
    else if (ing.flags.some((f) => excludes.includes(f))) reasons.push(`lleva ${ing.name.toLowerCase()} (dieta ${DIETS[profile.diet].label.toLowerCase()})`);
    else if (profile.glutenFree && ing.flags.includes('gluten')) reasons.push(`lleva ${ing.name.toLowerCase()} (gluten)`);
  }
  const have = new Set(profile.appliances);
  for (const group of recipe.needs) {
    if (!group.some((a) => have.has(a))) reasons.push(`necesita ${group.map((a) => applianceNames[a] ?? a).join(' o ').toLowerCase()}`);
  }
  return [...new Set(reasons)];
}

/**
 * Filtra y ordena recetas para la biblioteca.
 * @param {readonly object[]} recipes
 * @param {object} f  { q, types: string[], maxTime, onlyFavorites, onlyFits, onlyMine, showDiscarded, sort }
 * @param {object} o  { profile, favorites:Set, discarded:Set, priceCtx, getIngredient }
 * @returns {{recipe: object, cost: number, nutrition: object, fits: boolean, favorite: boolean, discarded: boolean}[]}
 */
export function filterRecipes(recipes, f, { profile, favorites, discarded, priceCtx, getIngredient }) {
  const q = searchKey((f.q ?? '').trim());
  const types = new Set(f.types ?? []);
  const rows = [];
  for (const recipe of recipes) {
    const favorite = favorites.has(recipe.id);
    const isDiscarded = discarded.has(recipe.id);
    if (f.onlyFavorites && !favorite) continue;
    if (f.onlyMine && !recipe.mine) continue;
    if (!f.showDiscarded && isDiscarded) continue;
    if (types.size > 0 && !types.has(recipe.type)) continue;
    if (f.maxTime && recipe.time > f.maxTime) continue;
    if (f.onlyAsian && recipe.cuisine !== 'asiatica') continue;
    if ((f.moment === 'comida' || f.moment === 'cena') && !fitsMeal(recipe, f.moment)) continue;
    const fits = recipeAllowed(recipe, profile, getIngredient);
    if (f.onlyFits && !fits) continue;
    if (q) {
      const hay = searchKey([recipe.name, recipe.cuisine === 'asiatica' ? 'asiatica asiatico' : '', ...recipe.ingredients.map((i) => getIngredient(i.id)?.name ?? '')].join(' '));
      if (!q.split(/\s+/).every((w) => hay.includes(w))) continue;
    }
    rows.push({ recipe, cost: costPerServing(recipe, priceCtx), nutrition: recipeNutrition(recipe, getIngredient), fits, favorite, discarded: isDiscarded });
  }
  const by = {
    coste: (a, b) => a.cost - b.cost,
    tiempo: (a, b) => a.recipe.time - b.recipe.time,
    proteina: (a, b) => b.nutrition.protein - a.nutrition.protein,
    kcal: (a, b) => a.nutrition.kcal - b.nutrition.kcal,
    nombre: () => 0,
  }[f.sort] ?? (() => 0);
  rows.sort((a, b) => by(a, b) || a.recipe.name.localeCompare(b.recipe.name, 'es'));
  return rows;
}

/** Recetas para las tarjetas: encajan, no son favoritas ni descartadas. */
export function discoverQueue(recipes, { profile, favorites, discarded, getIngredient, skipped = new Set() }) {
  return recipes.filter((r) => !favorites.has(r.id) && !discarded.has(r.id) && !skipped.has(r.id) && recipeAllowed(r, profile, getIngredient));
}

/** Reparto de calorías por macronutriente (para la barra del detalle). */
export function macroShares(n) {
  const p = n.protein * 4;
  const c = n.carbs * 4;
  const f = n.fat * 9;
  const total = p + c + f;
  if (total <= 0) return { protein: 0, carbs: 0, fat: 0 };
  return { protein: p / total, carbs: c / total, fat: f / total };
}
