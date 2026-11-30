// Objetivos nutricionales diarios por persona: proteína mínima y kcal máximas.
//
// Cuentan las comidas que planifica la app ese día (comida y cena, o solo la
// cena), con lo que se come por ración, sobras incluidas. El generador
// penaliza los días que no llegan a la proteína o se pasan de kcal, pero el
// presupuesto manda: si no se puede cumplir todo, se queda lo que cabe.

import { isPlainObject } from './validate.js';
import { DAYS, isRecipeSlot, isLeftoverSlot } from './plan.js';

export const GOAL_LIMITS = Object.freeze({ protein: [5, 300], kcal: [200, 6000] });
export const NO_GOALS = Object.freeze({ protein: null, kcal: null });

function clampGoal(v, [min, max]) {
  if (v === null || v === undefined || v === '') return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

/** Valida lo que viene de la UI: { ok, goals } o { ok: false, error }. */
export function validateGoals(input) {
  if (!isPlainObject(input)) return { ok: false, error: 'Datos no válidos.' };
  const protein = clampGoal(input.protein, GOAL_LIMITS.protein);
  const kcal = clampGoal(input.kcal, GOAL_LIMITS.kcal);
  if (protein === undefined) return { ok: false, error: `La proteína mínima va de ${GOAL_LIMITS.protein[0]} a ${GOAL_LIMITS.protein[1]} g.` };
  if (kcal === undefined) return { ok: false, error: `Las kcal máximas van de ${GOAL_LIMITS.kcal[0]} a ${GOAL_LIMITS.kcal[1]}.` };
  return { ok: true, goals: { protein, kcal } };
}

export function sanitizeGoals(raw) {
  const v = validateGoals(raw);
  return v.ok ? v.goals : { ...NO_GOALS };
}

export function hasGoals(goals) {
  return Boolean(goals) && (goals.protein !== null || goals.kcal !== null);
}

/** Receta que se come en un hueco (la suya o la de las sobras). */
function eatenRecipeId(plan, key) {
  const v = plan.slots[key];
  if (isRecipeSlot(v)) return v.recipeId;
  if (isLeftoverSlot(v)) {
    const src = plan.slots[v.leftoverOf];
    return isRecipeSlot(src) ? src.recipeId : null;
  }
  return null;
}

/**
 * kcal y proteína por persona de cada día.
 * @param {(id: string) => {kcal: number, protein: number}|null} nutritionOf  por ración
 * @returns {Map<string, {kcal: number, protein: number, meals: number}>}
 */
export function dayTotals(plan, nutritionOf) {
  const out = new Map();
  for (const d of DAYS) out.set(d.id, { kcal: 0, protein: 0, meals: 0 });
  for (const key of Object.keys(plan.slots)) {
    const id = eatenRecipeId(plan, key);
    const n = id ? nutritionOf(id) : null;
    if (!n) continue;
    const t = out.get(key.split('-')[0]);
    if (!t) continue;
    t.kcal += n.kcal;
    t.protein += n.protein;
    t.meals += 1;
  }
  return out;
}

/** ¿Cumple el día? Días sin comidas no cuentan. */
export function dayStatus(t, goals) {
  if (!hasGoals(goals) || t.meals === 0) return { ok: true, lowProtein: false, highKcal: false };
  const lowProtein = goals.protein !== null && t.protein < goals.protein;
  const highKcal = goals.kcal !== null && t.kcal > goals.kcal;
  return { ok: !lowProtein && !highKcal, lowProtein, highKcal };
}

/** Penalización para el generador: 1 punto por gramo que falta y 1 por cada 20 kcal de más. */
export function goalPenalty(plan, nutritionOf, goals) {
  if (!hasGoals(goals)) return 0;
  let p = 0;
  for (const t of dayTotals(plan, nutritionOf).values()) {
    if (t.meals === 0) continue;
    if (goals.protein !== null) p += Math.max(0, goals.protein - t.protein);
    if (goals.kcal !== null) p += Math.max(0, t.kcal - goals.kcal) / 20;
  }
  return p;
}
