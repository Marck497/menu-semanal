import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, initialState, loadState, UNDO_LIMIT } from '../src/store/state.js';
import { normalizeProfile } from '../src/domain/profile.js';
import { INGREDIENT_IDS } from '../src/data/ingredients.js';
import { RECIPES } from '../src/data/recipes.js';
import { emptyPlan } from '../src/domain/plan.js';
import { CATALOG, BASE_PROFILE } from './helpers.js';

const LOAD = {
  normalizeProfile: (p) => normalizeProfile(p, CATALOG),
  defaultPantry: ['aceite-oliva'],
  ingredientIds: INGREDIENT_IDS,
  recipeIds: RECIPES.map((r) => r.id),
};

test('deshacer vuelve al estado anterior y persiste cada cambio', () => {
  const saved = [];
  const store = createStore(initialState(), (s) => saved.push(s));
  const plan = emptyPlan('cena');
  store.dispatch({ type: 'SET_PLAN', plan });
  assert.deepEqual(store.getState().plan, plan);
  assert.equal(store.canUndo(), true);
  store.undo();
  assert.equal(store.getState().plan, null);
  assert.equal(saved.length, 2);
});

test('fijar un hueco se puede deshacer; el tema no entra en el historial', () => {
  const plan = { meals: 'cena', slots: { ...emptyPlan('cena').slots, 'lun-cena': { recipeId: 'tortilla-patatas', covers: 1, locked: false } } };
  const store = createStore({ ...initialState(), plan });
  store.dispatch({ type: 'TOGGLE_LOCK', key: 'lun-cena' });
  assert.equal(store.getState().plan.slots['lun-cena'].locked, true);
  store.dispatch({ type: 'SET_THEME', theme: 'dark' });
  store.undo();
  assert.equal(store.getState().plan.slots['lun-cena'].locked, false);
  store.dispatch({ type: 'SET_THEME', theme: 'chillón' });
  assert.notEqual(store.getState().settings.theme, 'chillón');
});

test('el historial de deshacer está limitado', () => {
  const store = createStore(initialState());
  for (let i = 0; i < UNDO_LIMIT + 10; i += 1) store.dispatch({ type: 'SET_PLAN', plan: emptyPlan('cena') });
  let n = 0;
  while (store.canUndo()) { store.undo(); n += 1; }
  assert.equal(n, UNDO_LIMIT);
});

test('loadState descarta datos corruptos o desconocidos', () => {
  assert.deepEqual(loadState(null, LOAD), initialState(['aceite-oliva']));
  assert.deepEqual(loadState({ schema: 99 }, LOAD), initialState(['aceite-oliva']));

  const raw = {
    schema: 1,
    profile: { ...BASE_PROFILE },
    plan: {
      meals: 'cena',
      slots: {
        'lun-cena': { recipeId: 'tortilla-patatas', covers: 99, locked: 'sí' },
        'mar-cena': { recipeId: 'no-existe' },
        'xxx-cena': { recipeId: 'tortilla-patatas' },
      },
    },
    favorites: ['tortilla-patatas', 'no-existe', 3],
    overrides: JSON.parse('{"mercadona":{"arroz":{"price":1.2,"at":"2026-11-01T00:00"},"noexiste":{"price":1}},"__proto__":{"x":1}}'),
    pantry: ['sal-inventada', 'vinagre'],
    settings: { theme: 'dark' },
    seed: -1,
  };
  const s = loadState(raw, LOAD);
  assert.deepEqual(s.plan.slots['lun-cena'], { recipeId: 'tortilla-patatas', covers: 1, locked: false });
  assert.equal(s.plan.slots['mar-cena'], null);
  assert.equal(Object.hasOwn(s.plan.slots, 'xxx-cena'), false);
  assert.deepEqual(s.favorites, ['tortilla-patatas']);
  assert.deepEqual(Object.keys(s.overrides), ['mercadona']);
  assert.deepEqual(s.overrides.mercadona.arroz, { price: 1.2, packQty: undefined, at: '2026-11-01' });
  assert.deepEqual(s.pantry, ['vinagre']);
  assert.equal(s.settings.theme, 'dark');
  assert.equal(s.seed, 1);
});

test('loadState sin perfil válido no carga el plan', () => {
  const s = loadState({ schema: 1, profile: { budget: -3 }, plan: emptyPlan('cena') }, LOAD);
  assert.equal(s.profile, null);
  assert.equal(s.plan, null);
});

test('editar el plan se puede deshacer paso a paso', () => {
  const store = createStore({ ...initialState(), plan: emptyPlan('cena') });
  store.dispatch({ type: 'EDIT_PLAN', edit: { op: 'set', key: 'lun-cena', recipeId: 'tortilla-patatas' } });
  store.dispatch({ type: 'EDIT_PLAN', edit: { op: 'covers', key: 'lun-cena', covers: 2 } });
  assert.deepEqual(store.getState().plan.slots['mar-cena'], { leftoverOf: 'lun-cena' });
  store.undo();
  assert.equal(store.getState().plan.slots['mar-cena'], null);
  assert.equal(store.getState().plan.slots['lun-cena'].recipeId, 'tortilla-patatas');
  store.undo();
  assert.equal(store.getState().plan.slots['lun-cena'], null);
  // Una edición que no cambia nada no entra en el historial.
  store.dispatch({ type: 'EDIT_PLAN', edit: { op: 'clear', key: 'nope' } });
  assert.equal(store.canUndo(), false);
});

test('cambiar el modo de comidas actualiza perfil y plan en un solo paso', () => {
  const profile = normalizeProfile(BASE_PROFILE, CATALOG).profile;
  const plan = { meals: 'cena', slots: { ...emptyPlan('cena').slots, 'lun-cena': { recipeId: 'tortilla-patatas', covers: 1, locked: false } } };
  const store = createStore({ ...initialState(), profile, plan });
  store.dispatch({ type: 'SET_MEAL_MODE', meals: 'comida-cena' });
  assert.equal(store.getState().profile.meals, 'comida-cena');
  assert.equal(store.getState().plan.slots['lun-comida'], null);
  assert.equal(store.getState().plan.slots['lun-cena'].recipeId, 'tortilla-patatas');
  store.undo();
  assert.equal(store.getState().profile.meals, 'cena');
});

test('lista de la compra: marcar, artículos propios y lista recibida', () => {
  const store = createStore(initialState());
  store.dispatch({ type: 'TOGGLE_CHECK', key: 'ing:arroz' });
  store.dispatch({ type: 'TOGGLE_CHECK', key: '__proto__' });
  assert.deepEqual(store.getState().shopping.checked, { 'ing:arroz': true });
  store.dispatch({ type: 'ADD_CUSTOM', id: 'c1', text: '  Papel\nde cocina ', aisle: 'luna' });
  store.dispatch({ type: 'ADD_CUSTOM', id: 'c1', text: 'Duplicado' });
  store.dispatch({ type: 'ADD_CUSTOM', id: 'c2', text: '   ' });
  assert.deepEqual(store.getState().shopping.custom, [{ id: 'c1', text: 'Papel de cocina', aisle: 'otros' }]);
  store.dispatch({ type: 'TOGGLE_CHECK', key: 'custom:c1' });
  store.dispatch({ type: 'REMOVE_CUSTOM', id: 'c1' });
  assert.deepEqual(store.getState().shopping, { checked: { 'ing:arroz': true }, custom: [] });
  store.undo();
  assert.equal(store.getState().shopping.custom.length, 1);

  const list = { format: 'menu-semanal/shopping-list', version: 1, createdAt: '2026-11-29', items: [{ aisle: 'carne', text: 'Pollo' }] };
  store.dispatch({ type: 'SET_RECEIVED', list: { ...list, items: 'no' } });
  assert.equal(store.getState().received, null);
  store.dispatch({ type: 'SET_RECEIVED', list });
  store.dispatch({ type: 'TOGGLE_RECEIVED_CHECK', index: 0 });
  store.dispatch({ type: 'TOGGLE_RECEIVED_CHECK', index: 7 });
  assert.deepEqual(store.getState().received.checked, [0]);
  store.dispatch({ type: 'CLEAR_RECEIVED' });
  assert.equal(store.getState().received, null);
});

test('loadState sanea lista de la compra, lista recibida y sobras guardadas', () => {
  const profile = BASE_PROFILE;
  const raw = {
    ...initialState(),
    profile,
    plan: { meals: 'cena', slots: { 'lun-cena': { recipeId: 'tortilla-patatas', covers: 2, locked: false }, 'mar-cena': { leftoverOf: 'lun-cena' }, 'jue-cena': { leftoverOf: 'xxx' } } },
    shopping: { checked: { 'ing:arroz': true, malo: true }, custom: [{ id: 'a', text: 'Pan', aisle: 'panaderia' }, 'x'] },
    received: { format: 'menu-semanal/shopping-list', version: 1, createdAt: '2026-11-29', items: [{ aisle: 'carne', text: 'Pollo' }], checked: [0, 5, 'x'] },
  };
  const s = loadState(raw, LOAD);
  assert.deepEqual(s.shopping, { checked: { 'ing:arroz': true }, custom: [{ id: 'a', text: 'Pan', aisle: 'panaderia' }] });
  assert.deepEqual(s.received.checked, [0]);
  assert.deepEqual(s.plan.slots['mar-cena'], { leftoverOf: 'lun-cena' });
  assert.equal(s.plan.slots['jue-cena'], null);
  assert.equal(loadState({ ...raw, received: { format: 'x' } }, LOAD).received, null);
});

test('favoritas, descartadas y tarjetas son excluyentes y se pueden deshacer', () => {
  const store = createStore(initialState());
  store.dispatch({ type: 'TOGGLE_FAVORITE', id: 'tortilla-patatas' });
  store.dispatch({ type: 'TOGGLE_FAVORITE', id: 'no-existe' });
  assert.deepEqual(store.getState().favorites, ['tortilla-patatas']);
  store.dispatch({ type: 'SWIPE', id: 'tortilla-patatas', like: false });
  assert.deepEqual([store.getState().favorites, store.getState().discarded], [[], ['tortilla-patatas']]);
  store.undo();
  assert.deepEqual([store.getState().favorites, store.getState().discarded], [['tortilla-patatas'], []]);
});

test('recetas propias: guardar, usar en el plan, sustituir y borrar con deshacer', () => {
  const mine = { id: 'u-1', name: 'Mi tortilla', type: 'huevo', time: 20, needs: [['placa']], ingredients: [{ id: 'huevo', qty: 2 }], steps: [], origin: 'mine', mine: true, photo: false };
  const plan = { meals: 'cena', slots: { ...emptyPlan('cena').slots, 'lun-cena': { recipeId: 'tortilla-patatas', covers: 2, locked: false } } };
  const store = createStore({ ...initialState(), plan: { ...plan, slots: { ...plan.slots, 'mar-cena': { leftoverOf: 'lun-cena' } } } });
  store.dispatch({ type: 'SAVE_RECIPE', recipe: { ...mine, id: 'tortilla-patatas' } });
  assert.equal(store.getState().myRecipes.length, 0, 'no se puede pisar una receta base');
  store.dispatch({ type: 'SAVE_RECIPE', recipe: mine });
  assert.equal(store.getState().myRecipes[0].ingredients[0].qty, 2);
  store.dispatch({ type: 'REPLACE_IN_PLAN', from: 'tortilla-patatas', to: 'u-1' });
  assert.deepEqual(store.getState().plan.slots['lun-cena'], { recipeId: 'u-1', covers: 2, locked: false });
  store.dispatch({ type: 'ADD_COLLECTION', id: 'c1', name: 'Mías', recipeId: 'u-1' });
  store.dispatch({ type: 'TOGGLE_FAVORITE', id: 'u-1' });
  store.dispatch({ type: 'DELETE_RECIPE', id: 'u-1' });
  const s = store.getState();
  assert.equal(s.myRecipes.length, 0);
  assert.equal(s.plan.slots['lun-cena'], null);
  assert.equal(s.plan.slots['mar-cena'], null, 'las sobras se van con la receta');
  assert.deepEqual(s.collections[0].recipeIds, []);
  assert.deepEqual(s.favorites, []);
  store.undo();
  assert.equal(store.getState().myRecipes.length, 1);
  assert.equal(store.getState().plan.slots['lun-cena'].recipeId, 'u-1');
});

test('colecciones: crear, renombrar, añadir/quitar y borrar', () => {
  const store = createStore(initialState());
  store.dispatch({ type: 'ADD_COLLECTION', id: 'c1', name: '  Rápidas ' });
  store.dispatch({ type: 'ADD_COLLECTION', id: 'BAD ID', name: 'x' });
  store.dispatch({ type: 'TOGGLE_IN_COLLECTION', id: 'c1', recipeId: 'tortilla-patatas' });
  store.dispatch({ type: 'TOGGLE_IN_COLLECTION', id: 'c1', recipeId: 'inventada' });
  store.dispatch({ type: 'RENAME_COLLECTION', id: 'c1', name: 'Tápers' });
  assert.deepEqual(store.getState().collections, [{ id: 'c1', name: 'Tápers', recipeIds: ['tortilla-patatas'] }]);
  store.dispatch({ type: 'DELETE_COLLECTION', id: 'c1' });
  assert.deepEqual(store.getState().collections, []);
});

test('loadState conserva recetas propias válidas y lo que las usa', () => {
  const mine = { id: 'u-1', name: 'Mi tortilla', type: 'huevo', time: 20, needs: [['placa']], ingredients: [{ id: 'huevo', qty: 2 }], steps: [], origin: 'mine', mine: true, photo: true };
  const raw = {
    ...initialState(),
    profile: BASE_PROFILE,
    plan: { meals: 'cena', slots: { 'lun-cena': { recipeId: 'u-1', covers: 1, locked: true }, 'mar-cena': { recipeId: 'u-mala', covers: 1, locked: true } } },
    myRecipes: [mine, { ...mine, id: 'u-mala', ingredients: [{ id: 'veneno', qty: 1 }] }],
    favorites: ['u-1', 'u-mala'],
    collections: [{ id: 'c1', name: 'Mías', recipeIds: ['u-1', 'u-mala'] }],
  };
  const s = loadState(raw, LOAD);
  assert.deepEqual(s.myRecipes.map((r) => r.id), ['u-1']);
  assert.equal(s.myRecipes[0].photo, true);
  assert.equal(s.plan.slots['lun-cena'].recipeId, 'u-1');
  assert.equal(s.plan.slots['mar-cena'], null);
  assert.deepEqual(s.favorites, ['u-1']);
  assert.deepEqual(s.collections[0].recipeIds, ['u-1']);
});
