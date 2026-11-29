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

// --- Edición del plan -------------------------------------------------------
//
// "Cocina una vez, come dos": un hueco con receta tiene `covers` (nº de comidas
// que cubre). Las comidas extra ocupan los huecos SIGUIENTES (en orden
// cronológico) como sobras. normalizePlan recalcula las sobras tras cada
// edición: si un hueco siguiente ya tiene receta, las sobras se cortan ahí y
// `covers` se reduce a lo que cabe.

export const MAX_COVERS = 4;

export function isLeftoverSlot(v) {
  return v !== null && typeof v === 'object' && typeof v.leftoverOf === 'string';
}

function clampCovers(n) {
  return Number.isInteger(n) ? Math.min(Math.max(n, 1), MAX_COVERS) : 1;
}

export function normalizePlan(plan) {
  const keys = slotKeys(plan.meals);
  const slots = {};
  for (const k of keys) {
    const v = plan.slots[k];
    slots[k] = isRecipeSlot(v) ? { recipeId: v.recipeId, covers: clampCovers(v.covers), locked: v.locked === true } : null;
  }
  for (let i = 0; i < keys.length; i += 1) {
    const v = slots[keys[i]];
    if (!isRecipeSlot(v) || v.covers <= 1) continue;
    let placed = 1;
    for (let j = i + 1; j < keys.length && placed < v.covers; j += 1) {
      if (slots[keys[j]] !== null) break;
      slots[keys[j]] = { leftoverOf: keys[i] };
      placed += 1;
    }
    if (placed < v.covers) slots[keys[i]] = { ...v, covers: placed };
  }
  return { meals: plan.meals, slots };
}

/** Pone una receta en un hueco. Las elegidas a mano quedan fijadas. */
export function setRecipe(plan, key, recipeId) {
  return normalizePlan(setSlot(plan, key, { recipeId, covers: 1, locked: true }));
}

/** Vacía un hueco. En unas sobras, quita esa comida y las siguientes. */
export function clearSlot(plan, key) {
  const v = plan.slots[key];
  if (isLeftoverSlot(v)) {
    const src = plan.slots[v.leftoverOf];
    if (!isRecipeSlot(src)) return normalizePlan(setSlot(plan, key, null));
    const keys = slotKeys(plan.meals);
    const covers = keys.indexOf(key) - keys.indexOf(v.leftoverOf);
    return normalizePlan(setSlot(plan, v.leftoverOf, { ...src, covers: Math.max(1, covers) }));
  }
  return normalizePlan(setSlot(plan, key, null));
}

/** Intercambia dos huecos (mover a un hueco vacío = intercambiar con vacío). */
export function swapSlots(plan, a, b) {
  if (a === b) return plan;
  const va = isRecipeSlot(plan.slots[a]) ? plan.slots[a] : null;
  const vb = isRecipeSlot(plan.slots[b]) ? plan.slots[b] : null;
  const slots = { ...plan.slots };
  // Las sobras de los huecos que se mueven se recalculan desde cero.
  for (const [k, v] of Object.entries(slots)) {
    if (isLeftoverSlot(v) && (v.leftoverOf === a || v.leftoverOf === b)) slots[k] = null;
  }
  slots[a] = vb;
  slots[b] = va;
  return normalizePlan({ ...plan, slots });
}

/**
 * Cambia para cuántas comidas sirve la receta de un hueco. Las sobras ocupan
 * las comidas siguientes: si allí hay una receta SIN fijar, se sustituye; una
 * receta fijada o las sobras de otra receta las cortan. La receta queda
 * fijada: si no, al regenerar se perderían las sobras que acabas de planificar.
 */
export function setCovers(plan, key, covers) {
  const v = plan.slots[key];
  if (!isRecipeSlot(v)) return plan;
  const n = clampCovers(covers);
  const slots = { ...plan.slots };
  for (const [k, s] of Object.entries(slots)) if (isLeftoverSlot(s) && s.leftoverOf === key) slots[k] = null;
  const keys = slotKeys(plan.meals);
  const i = keys.indexOf(key);
  for (let j = i + 1; j < keys.length && j < i + n; j += 1) {
    const s = slots[keys[j]];
    if (s === null) continue;
    if (isRecipeSlot(s) && !s.locked) {
      // Sus propias sobras se van con ella.
      for (const [k, x] of Object.entries(slots)) if (isLeftoverSlot(x) && x.leftoverOf === keys[j]) slots[k] = null;
      slots[keys[j]] = null;
      continue;
    }
    break;
  }
  slots[key] = { ...v, covers: n, locked: true };
  return normalizePlan({ ...plan, slots });
}

/**
 * Pasa el plan a otro modo de comidas conservando lo que ya hay en los huecos
 * que siguen existiendo (al quitar las comidas se pierden sus recetas).
 */
export function changeMealMode(plan, mode) {
  if (plan.meals === mode) return plan;
  const next = emptyPlan(mode);
  for (const k of Object.keys(next.slots)) {
    const v = plan.slots[k];
    if (isRecipeSlot(v)) next.slots[k] = v;
  }
  return normalizePlan(next);
}

/** Aplica una edición { op, ... }. Claves desconocidas: plan sin cambios. */
export function applyEdit(plan, edit) {
  const has = (k) => typeof k === 'string' && Object.hasOwn(plan.slots, k);
  switch (edit.op) {
    case 'set':
      return has(edit.key) && typeof edit.recipeId === 'string' ? setRecipe(plan, edit.key, edit.recipeId) : plan;
    case 'clear':
      return has(edit.key) ? clearSlot(plan, edit.key) : plan;
    case 'swap':
      return has(edit.a) && has(edit.b) ? swapSlots(plan, edit.a, edit.b) : plan;
    case 'covers':
      return has(edit.key) ? setCovers(plan, edit.key, edit.covers) : plan;
    case 'lock':
      return has(edit.key) ? toggleLock(plan, edit.key) : plan;
    default:
      return plan;
  }
}
