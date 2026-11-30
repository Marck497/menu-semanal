import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateGoals, sanitizeGoals, dayTotals, dayStatus, goalPenalty } from '../src/domain/goals.js';
import { generatePlan } from '../src/domain/generator.js';
import { recipeNutrition } from '../src/domain/nutrition.js';
import { createStore, initialState, loadState } from '../src/store/state.js';
import { normalizeProfile } from '../src/domain/profile.js';
import { getIngredient, INGREDIENT_IDS } from '../src/data/ingredients.js';
import { RECIPES, getBaseRecipe } from '../src/data/recipes.js';
import { ctx, CATALOG, BASE_PROFILE } from './helpers.js';

const nut = (id) => { const r = getBaseRecipe(id); return r ? recipeNutrition(r, getIngredient) : null; };

test('validación de objetivos', () => {
  assert.deepEqual(validateGoals({ protein: '60', kcal: '' }).goals, { protein: 60, kcal: null });
  assert.equal(validateGoals({ protein: 1000 }).ok, false);
  assert.equal(validateGoals({ kcal: 50 }).ok, false);
  assert.deepEqual(sanitizeGoals('x'), { protein: null, kcal: null });
});

test('totales por día con sobras y estado', () => {
  const plan = { meals: 'comida-cena', slots: { 'lun-comida': { recipeId: 'lentejas-chorizo', covers: 2, locked: false }, 'lun-cena': { leftoverOf: 'lun-comida' }, 'mar-comida': null } };
  const t = dayTotals(plan, nut).get('lun');
  const one = nut('lentejas-chorizo');
  assert.equal(t.meals, 2);
  assert.equal(t.kcal, one.kcal * 2);
  assert.equal(dayStatus(t, { protein: 1000, kcal: null }).lowProtein, true);
  assert.equal(dayStatus(t, { protein: null, kcal: 100 }).highKcal, true);
  assert.equal(dayStatus(dayTotals(plan, nut).get('mar'), { protein: 1000, kcal: null }).ok, true, 'día vacío no cuenta');
});

test('el generador se acerca a la proteína mínima', () => {
  const run = (goals) => generatePlan({ recipes: RECIPES, profile: { ...BASE_PROFILE, meals: 'comida-cena', budget: 300 }, priceCtx: ctx({ chainId: 'dia' }), pantry: new Set(), getIngredient, seed: 5, attempts: 300, goals });
  const goals = { protein: 70, kcal: null };
  const free = goalPenalty(run(null).plan, nut, goals);
  const withGoal = goalPenalty(run(goals).plan, nut, goals);
  assert.ok(withGoal <= free, `${free} → ${withGoal}`);
});

test('SET_GOALS, deshacer y carga', () => {
  const store = createStore(initialState());
  store.dispatch({ type: 'SET_GOALS', goals: { protein: 60, kcal: 1500 } });
  assert.deepEqual(store.getState().goals, { protein: 60, kcal: 1500 });
  store.dispatch({ type: 'SET_GOALS', goals: { protein: -1 } });
  assert.deepEqual(store.getState().goals, { protein: 60, kcal: 1500 });
  store.undo();
  assert.deepEqual(store.getState().goals, { protein: null, kcal: null });
  const LOAD = { normalizeProfile: (p) => normalizeProfile(p, CATALOG), defaultPantry: [], ingredientIds: INGREDIENT_IDS, recipeIds: RECIPES.map((r) => r.id) };
  const s = loadState({ ...initialState(), profile: BASE_PROFILE, goals: { protein: 60, kcal: 'x' } }, LOAD);
  assert.deepEqual(s.goals, { protein: null, kcal: null });
});
