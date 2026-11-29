// Momento del día de una receta: comida (almuerzo), cena o las dos.
//
// Cada receta del recetario trae un valor de partida (src/data/recipes.js) y
// las propias empiezan en 'ambos'. El usuario puede cambiarlo en cualquiera:
// su elección se guarda en state.moments ({ idReceta: momento }) y gana
// siempre. El generador solo pone en la comida recetas de 'comida' o 'ambos',
// y en la cena recetas de 'cena' o 'ambos'. A mano se puede poner cualquier
// plato en cualquier hueco.

export const MOMENTS = Object.freeze({ comida: 'Comida', cena: 'Cena', ambos: 'Comida o cena' });
export const MAX_MOMENTS = 2000;

export function isMoment(v) {
  return typeof v === 'string' && Object.hasOwn(MOMENTS, v);
}

/** Momento efectivo de una receta (ya con la elección del usuario aplicada). */
export function momentOf(recipe) {
  return isMoment(recipe?.moment) ? recipe.moment : 'ambos';
}

/** ¿Encaja la receta en ese hueco ('comida' o 'cena')? */
export function fitsMeal(recipe, meal) {
  const m = momentOf(recipe);
  return m === 'ambos' || m === meal;
}

/** Devuelve la receta con la elección del usuario aplicada (o la misma). */
export function applyMoment(recipe, moments) {
  const chosen = Object.hasOwn(moments, recipe.id) ? moments[recipe.id] : null;
  if (!isMoment(chosen) || chosen === momentOf(recipe)) return recipe;
  return Object.freeze({ ...recipe, moment: chosen });
}

/** Mapa de elecciones guardado o importado: solo recetas existentes y valores válidos. */
export function sanitizeMoments(raw, recipeIds) {
  const out = Object.create(null);
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {};
  let n = 0;
  for (const [id, m] of Object.entries(raw)) {
    if (n >= MAX_MOMENTS) break;
    if (!recipeIds.has(id) || !isMoment(m)) continue;
    out[id] = m;
    n += 1;
  }
  return { ...out };
}
