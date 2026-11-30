import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateFridgeItem, sanitizeFridge, fridgeStock, fridgeWeights, daysLeft, recipesUsingFridge } from '../src/domain/fridge.js';
import { priceNeeds, resolvePrice } from '../src/domain/pricing.js';
import { generatePlan } from '../src/domain/generator.js';
import { planRecipeIds } from '../src/domain/plan.js';
import { createStore, initialState, loadState } from '../src/store/state.js';
import { buildBackup, parseBackup } from '../src/domain/backup.js';
import { normalizeProfile } from '../src/domain/profile.js';
import { getIngredient, INGREDIENT_IDS } from '../src/data/ingredients.js';
import { RECIPES, getBaseRecipe } from '../src/data/recipes.js';
import { ctx, CATALOG, BASE_PROFILE, TODAY } from './helpers.js';

const O = { getIngredient };

test('validación: cantidad y fecha opcionales, límites', () => {
  assert.deepEqual(validateFridgeItem({ id: 'a', ingId: 'patata', qty: '500', until: '2026-12-02' }, O).item, { id: 'a', ingId: 'patata', qty: 500, until: '2026-12-02' });
  assert.deepEqual(validateFridgeItem({ id: 'a', ingId: 'patata' }, O).item, { id: 'a', ingId: 'patata' });
  assert.equal(validateFridgeItem({ id: 'a', ingId: 'patata', qty: -1 }, O).ok, false);
  assert.equal(validateFridgeItem({ id: 'a', ingId: 'patata', qty: 1e9 }, O).ok, false);
  assert.equal(validateFridgeItem({ id: 'a', ingId: 'nada' }, O).ok, false);
  assert.equal(validateFridgeItem({ id: 'a', ingId: 'patata', until: '30/11' }, O).ok, false);
  assert.equal(sanitizeFridge([{ id: 'a', ingId: 'patata' }, { id: 'a', ingId: 'cebolla' }, 'x'], O).length, 1);
});

test('stock y pesos: lo caducado no cuenta, lo que caduca pronto pesa más', () => {
  const fridge = [
    { id: '1', ingId: 'patata', qty: 300 }, { id: '2', ingId: 'patata', qty: 200, until: '2026-12-01' },
    { id: '3', ingId: 'cebolla', until: '2026-11-28' }, { id: '4', ingId: 'zanahoria' },
  ];
  const stock = fridgeStock(fridge, TODAY);
  assert.equal(stock.get('patata'), 500);
  assert.equal(stock.has('cebolla'), false);
  assert.equal(stock.get('zanahoria'), Infinity);
  const w = fridgeWeights(fridge, TODAY);
  assert.equal(w.get('patata'), 3);
  assert.equal(w.get('zanahoria'), 1);
  assert.equal(daysLeft(fridge[2], TODAY), -1);
  assert.ok(recipesUsingFridge(RECIPES, w).every((r) => r.ingredients.some((i) => w.has(i.id))));
});

test('la nevera se descuenta de la compra', () => {
  const p = resolvePrice('patata', ctx({ chainId: 'dia' }));
  const needs = new Map([['patata', p.packQty + 100]]); // 2 paquetes
  const none = priceNeeds(needs, ctx({ chainId: 'dia' }), new Set()).lines[0];
  assert.equal(none.packs, 2);
  const some = priceNeeds(needs, { ...ctx({ chainId: 'dia' }), stock: new Map([['patata', 200]]) }, new Set()).lines[0];
  assert.equal(some.packs, 1);
  assert.equal(some.fromFridge, 200);
  const all = priceNeeds(needs, { ...ctx({ chainId: 'dia' }), stock: new Map([['patata', Infinity]]) }, new Set()).lines[0];
  assert.equal(all.inFridge, true);
  assert.equal(all.ticketCost, 0);
});

test('el generador prioriza recetas con lo de la nevera', () => {
  const run = (fridge) => generatePlan({ recipes: RECIPES, profile: { ...BASE_PROFILE, budget: 200 }, priceCtx: ctx({ chainId: 'dia' }), pantry: new Set(), getIngredient, seed: 11, attempts: 120, fridge });
  const uses = (plan, id) => planRecipeIds(plan).filter((rid) => getBaseRecipe(rid).ingredients.some((i) => i.id === id)).length;
  const target = 'calabacin';
  const without = uses(run(new Map()).plan, target);
  const withFridge = uses(run(new Map([[target, 3]])).plan, target);
  assert.ok(withFridge >= 1 && withFridge >= without, `${without} → ${withFridge}`);
});

test('acciones, deshacer y copia de seguridad', () => {
  const store = createStore(initialState());
  store.dispatch({ type: 'ADD_FRIDGE', item: { id: 'a', ingId: 'patata', qty: 500, until: '2099-01-01' } });
  store.dispatch({ type: 'ADD_FRIDGE', item: { id: 'b', ingId: 'nada' } });
  assert.equal(store.getState().fridge.length, 1);
  store.dispatch({ type: 'REMOVE_FRIDGE', id: 'a' });
  assert.equal(store.getState().fridge.length, 0);
  store.undo();
  assert.equal(store.getState().fridge.length, 1);
  const state = { ...initialState(), profile: normalizeProfile(BASE_PROFILE, CATALOG).profile, fridge: store.getState().fridge };
  const LOAD = { normalizeProfile: (p) => normalizeProfile(p, CATALOG), defaultPantry: [], ingredientIds: INGREDIENT_IDS, recipeIds: RECIPES.map((r) => r.id) };
  const r = parseBackup(JSON.stringify(buildBackup(state, {}, { appVersion: '0.11.0', createdAt: TODAY })), (s) => loadState(s, LOAD));
  assert.deepEqual(r.state.fridge, state.fridge);
});
