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
  assert.equal(store.getState().plan, plan);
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
