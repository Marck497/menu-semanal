import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generatePlan } from '../src/domain/generator.js';
import { slotKeys, parseSlotKey, isRecipeSlot } from '../src/domain/plan.js';
import { RECIPES, LUNCH_IDS, DINNER_IDS, getBaseRecipe } from '../src/data/recipes.js';
import { getIngredient, INGREDIENT_IDS } from '../src/data/ingredients.js';
import { applyMoment, fitsMeal, momentOf, sanitizeMoments } from '../src/domain/moments.js';
import { filterRecipes } from '../src/domain/user-recipes.js';
import { createStore, initialState, loadState } from '../src/store/state.js';
import { buildBackup, parseBackup } from '../src/domain/backup.js';
import { normalizeProfile } from '../src/domain/profile.js';
import { ctx, BASE_PROFILE, CATALOG, TODAY } from './helpers.js';

const PANTRY = new Set(['aceite-oliva']);
const IDS = new Set(RECIPES.map((r) => r.id));
const LOAD = { normalizeProfile: (p) => normalizeProfile(p, CATALOG), defaultPantry: [], ingredientIds: INGREDIENT_IDS, recipeIds: [...IDS] };

function gen(profile, recipes = RECIPES, seed = 7) {
  return generatePlan({ recipes, profile, priceCtx: ctx({ chainId: profile.chainId }), pantry: PANTRY, getIngredient, seed, attempts: 150 });
}

test('todas las recetas del recetario tienen momento y las listas apuntan a recetas que existen', () => {
  for (const id of [...LUNCH_IDS, ...DINNER_IDS]) assert.ok(IDS.has(id), id);
  assert.equal(new Set([...LUNCH_IDS, ...DINNER_IDS]).size, LUNCH_IDS.length + DINNER_IDS.length);
  for (const r of RECIPES) assert.ok(['comida', 'cena', 'ambos'].includes(r.moment), r.id);
  assert.equal(getBaseRecipe('lentejas-chorizo').moment, 'comida');
  assert.equal(getBaseRecipe('crema-calabacin').moment, 'cena');
  // En solo cenas hay de sobra para una semana.
  assert.ok(RECIPES.filter((r) => fitsMeal(r, 'cena')).length >= 40);
});

test('el generador pone platos de comida a mediodía y de cena por la noche', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const profile = { ...BASE_PROFILE, meals: 'comida-cena', budget: 200 };
    const r = gen(profile, RECIPES, seed);
    for (const k of slotKeys('comida-cena')) {
      const v = r.plan.slots[k];
      if (!isRecipeSlot(v)) continue;
      const { meal } = parseSlotKey(k);
      assert.ok(fitsMeal(getBaseRecipe(v.recipeId), meal), `${k}: ${v.recipeId}`);
    }
  }
});

test('en solo cenas no salen platos de comida', () => {
  const r = gen({ ...BASE_PROFILE, meals: 'cena', budget: 200 });
  for (const v of Object.values(r.plan.slots)) {
    if (isRecipeSlot(v)) assert.notEqual(getBaseRecipe(v.recipeId).moment, 'comida', v.recipeId);
  }
});

test('la elección del usuario gana y el generador la respeta', () => {
  const moments = { 'lentejas-chorizo': 'cena' };
  const recipes = RECIPES.map((r) => applyMoment(r, moments));
  assert.equal(momentOf(recipes.find((r) => r.id === 'lentejas-chorizo')), 'cena');
  assert.equal(applyMoment(getBaseRecipe('gazpacho'), { gazpacho: 'ambos' }), getBaseRecipe('gazpacho'));
  // Si solo queda una receta posible y es de cena, la comida usa otra cosa antes que dejar huecos.
  const only = recipes.filter((r) => r.id === 'lentejas-chorizo');
  const res = gen({ ...BASE_PROFILE, meals: 'comida-cena', budget: 500 }, only);
  assert.ok(Object.values(res.plan.slots).every((v) => v === null || isRecipeSlot(v)));
});

test('filtro de la biblioteca por comida o cena', () => {
  const o = { profile: { ...BASE_PROFILE }, favorites: new Set(), discarded: new Set(), priceCtx: ctx({ chainId: 'dia' }), getIngredient };
  const dinner = filterRecipes(RECIPES, { moment: 'cena' }, o);
  assert.ok(dinner.length > 0 && dinner.every((x) => x.recipe.moment !== 'comida'));
  const lunch = filterRecipes(RECIPES, { moment: 'comida' }, o);
  assert.ok(lunch.every((x) => x.recipe.moment !== 'cena'));
});

test('SET_MOMENT, SAVE_RECIPE con momento y DELETE_RECIPE', () => {
  const store = createStore(initialState());
  store.dispatch({ type: 'SET_MOMENT', id: 'gazpacho', moment: 'cena' });
  assert.deepEqual(store.getState().moments, { gazpacho: 'cena' });
  store.dispatch({ type: 'SET_MOMENT', id: 'no-existe', moment: 'cena' });
  store.dispatch({ type: 'SET_MOMENT', id: 'gazpacho', moment: 'merienda' });
  assert.deepEqual(store.getState().moments, { gazpacho: 'cena' });
  store.undo();
  assert.deepEqual(store.getState().moments, {});
  const mine = { id: 'u-1', name: 'Mi guiso', type: 'carne', time: 60, servings: 2, needs: [['placa']], ingredients: [{ id: 'patata', qty: 200 }], steps: [], origin: 'mine' };
  store.dispatch({ type: 'SAVE_RECIPE', recipe: mine, moment: 'comida' });
  assert.equal(store.getState().moments['u-1'], 'comida');
  store.dispatch({ type: 'DELETE_RECIPE', id: 'u-1' });
  assert.equal(Object.hasOwn(store.getState().moments, 'u-1'), false);
});

test('las elecciones se sanean al cargar y viajan en la copia de seguridad', () => {
  const raw = JSON.parse('{"gazpacho":"comida","__proto__":"cena","x":"cena","sopa-fideos":5}');
  assert.deepEqual(sanitizeMoments(raw, IDS), { gazpacho: 'comida' });
  assert.deepEqual(sanitizeMoments(['cena'], IDS), {});
  const state = { ...initialState(), profile: normalizeProfile(BASE_PROFILE, CATALOG).profile, moments: { gazpacho: 'comida' } };
  const r = parseBackup(JSON.stringify(buildBackup(state, {}, { appVersion: '0.6.0', createdAt: TODAY })), (s) => loadState(s, LOAD));
  assert.equal(r.ok, true);
  assert.deepEqual(r.state.moments, { gazpacho: 'comida' });
});
