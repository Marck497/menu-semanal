// Plan semanal: 7 días × (1 o 2 comidas).
//
// Cada hueco es:
//   null                                   vacío
//   { recipeId, covers, locked }           receta; `covers` = nº de comidas que
//                                          cubre (cocina una vez, come dos)
//   { leftoverOf: slotKey }                sobras de otro hueco
//
// Todas las funciones son puras: devuelven un plan nuevo.

export const DAYS = Object.freeze([
  { id: 'lun', name: 'Lunes' },
  { id: 'mar', name: 'Martes' },
  { id: 'mie', name: 'Miércoles' },
  { id: 'jue', name: 'Jueves' },
  { id: 'vie', name: 'Viernes' },
  { id: 'sab', name: 'Sábado' },
  { id: 'dom', name: 'Domingo' },
]);

export const MEAL_NAMES = Object.freeze({ comida: 'Comida', cena: 'Cena' });

export function mealsFor(mode) {
  return mode === 'comida-cena' ? ['comida', 'cena'] : ['cena'];
}

/** Claves de hueco en orden cronológico: 'lun-comida', 'lun-cena', … */
export function slotKeys(mode) {
  const meals = mealsFor(mode);
  return DAYS.flatMap((d) => meals.map((m) => `${d.id}-${m}`));
}

export function parseSlotKey(key) {
  const [day, meal] = key.split('-');
  return { day, meal };
}

export function emptyPlan(mode) {
  const slots = {};
  for (const k of slotKeys(mode)) slots[k] = null;
  return { meals: mode, slots };
}

export function isRecipeSlot(v) {
  return v !== null && typeof v === 'object' && typeof v.recipeId === 'string';
}

export function setSlot(plan, key, value) {
  if (!Object.hasOwn(plan.slots, key)) throw new Error(`Hueco desconocido: ${key}`);
  return { ...plan, slots: { ...plan.slots, [key]: value } };
}

export function toggleLock(plan, key) {
  const v = plan.slots[key];
  if (!isRecipeSlot(v)) return plan;
  return setSlot(plan, key, { ...v, locked: !v.locked });
}

/**
 * Cantidad necesaria de cada ingrediente para el plan.
 * @returns {Map<string, number>}
 */
export function planNeeds(plan, getRecipe, people) {
  const needs = new Map();
  for (const v of Object.values(plan.slots)) {
    if (!isRecipeSlot(v)) continue;
    const r = getRecipe(v.recipeId);
    if (!r) continue;
    const mult = people * (v.covers ?? 1);
    for (const { id, qty } of r.ingredients) needs.set(id, (needs.get(id) ?? 0) + qty * mult);
  }
  return needs;
}

/** Ids de receta usados en el plan. */
export function planRecipeIds(plan) {
  return Object.values(plan.slots).filter(isRecipeSlot).map((v) => v.recipeId);
}
