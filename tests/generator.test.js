import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generatePlan } from '../src/domain/generator.js';
import { slotKeys, isRecipeSlot, planRecipeIds } from '../src/domain/plan.js';
import { RECIPES, getBaseRecipe } from '../src/data/recipes.js';
import { getIngredient } from '../src/data/ingredients.js';
import { ctx, BASE_PROFILE } from './helpers.js';

const PANTRY = new Set(['aceite-oliva', 'vinagre', 'pimenton', 'comino', 'oregano', 'hierbas-provenzales']);

function gen(profile = BASE_PROFILE, extra = {}) {
  return generatePlan({
    recipes: RECIPES, profile, priceCtx: ctx({ chainId: profile.chainId }), pantry: PANTRY, getIngredient, seed: 42, attempts: 200, ...extra,
  });
}

test('llena todos los huecos sin repetir receta', () => {
  const r = gen();
  const keys = slotKeys('cena');
  assert.equal(keys.length, 7);
  for (const k of keys) assert.ok(isRecipeSlot(r.plan.slots[k]), k);
  const ids = planRecipeIds(r.plan);
  assert.equal(new Set(ids).size, ids.length);
});

test('comidas y cenas: 14 huecos', () => {
  const r = gen({ ...BASE_PROFILE, meals: 'comida-cena', budget: 120 });
  assert.equal(Object.keys(r.plan.slots).length, 14);
  assert.equal(new Set(planRecipeIds(r.plan)).size, 14);
});

test('es reproducible con la misma semilla', () => {
  assert.deepEqual(gen().plan, gen().plan);
  const other = gen(BASE_PROFILE, { seed: 7 });
  assert.notDeepEqual(gen().plan, other.plan);
});

test('no pone dos platos seguidos del mismo tipo', () => {
  const r = gen({ ...BASE_PROFILE, meals: 'comida-cena', budget: 150 });
  const types = slotKeys('comida-cena').map((k) => getBaseRecipe(r.plan.slots[k].recipeId).type);
  for (let i = 1; i < types.length; i += 1) assert.notEqual(types[i], types[i - 1], `huecos ${i - 1} y ${i}`);
});

test('respeta la dieta vegana, sin gluten, lo que evitas y los electrodomésticos', () => {
  const profile = { ...BASE_PROFILE, diet: 'vegana', glutenFree: true, avoid: ['garbanzos-cocidos'], appliances: ['placa'], budget: 100 };
  const r = gen(profile);
  for (const id of planRecipeIds(r.plan)) {
    const rec = getBaseRecipe(id);
    for (const { id: ingId } of rec.ingredients) {
      const ing = getIngredient(ingId);
      assert.ok(!ing.flags.some((f) => ['meat', 'fish', 'dairy', 'egg', 'gluten'].includes(f)), `${id} lleva ${ingId}`);
      assert.notEqual(ingId, 'garbanzos-cocidos');
    }
    assert.ok(rec.needs.every((g) => g.includes('placa')), `${id} necesita otro electrodoméstico`);
  }
});

test('mantiene los huecos fijados', () => {
  const first = gen();
  const plan = { ...first.plan, slots: { ...first.plan.slots, 'mie-cena': { recipeId: 'pizza-casera', covers: 1, locked: true } } };
  const r = gen(BASE_PROFILE, { currentPlan: plan, seed: 99 });
  assert.deepEqual(r.plan.slots['mie-cena'], { recipeId: 'pizza-casera', covers: 1, locked: true });
  assert.equal(planRecipeIds(r.plan).filter((id) => id === 'pizza-casera').length, 1);
});

test('cabe en un presupuesto razonable', () => {
  const r = gen({ ...BASE_PROFILE, budget: 45 });
  assert.equal(r.withinBudget, true);
  assert.ok(r.ticket <= 45);
});

test('si nada cabe, devuelve el más barato y cuánto se pasa', () => {
  const r = gen({ ...BASE_PROFILE, budget: 5 });
  assert.equal(r.withinBudget, false);
  assert.ok(r.overBy > 0);
  assert.equal(Math.round((r.ticket - 5) * 100) / 100, r.overBy);
});

test('priorizar ahorro no sube el ticket', () => {
  const normal = gen({ ...BASE_PROFILE, budget: 80 });
  const saver = gen({ ...BASE_PROFILE, budget: 80, saveFirst: true });
  assert.ok(saver.ticket <= normal.ticket);
});

test('sin recetas posibles devuelve error claro', () => {
  const r = gen({ ...BASE_PROFILE, appliances: [] , diet: 'vegana', avoid: ['arroz', 'calabacin', 'patata', 'tomate'] });
  assert.equal(r.error, 'no-recipes');
});

test('respeta las descartadas', () => {
  const discarded = RECIPES.slice(0, 20).map((r) => r.id);
  const r = gen(BASE_PROFILE, { discarded });
  for (const id of planRecipeIds(r.plan)) assert.ok(!discarded.includes(id));
});

test('fillOnly conserva todas las recetas y sobras y solo rellena los huecos vacíos', () => {
  const base = gen().plan;
  const current = { meals: 'cena', slots: { ...base.slots, 'lun-cena': { ...base.slots['lun-cena'], covers: 2 }, 'mar-cena': { leftoverOf: 'lun-cena' }, 'vie-cena': null } };
  const r = gen(BASE_PROFILE, { currentPlan: current, fillOnly: true, seed: 7 });
  for (const k of ['lun-cena', 'mie-cena', 'jue-cena', 'sab-cena', 'dom-cena']) assert.deepEqual(r.plan.slots[k], current.slots[k], k);
  assert.deepEqual(r.plan.slots['mar-cena'], { leftoverOf: 'lun-cena' });
  assert.ok(isRecipeSlot(r.plan.slots['vie-cena']));
  // Sin fillOnly, lo no fijado cambia.
  const r2 = gen(BASE_PROFILE, { currentPlan: current, seed: 7 });
  assert.equal(r2.plan.slots['mar-cena'] === null || isRecipeSlot(r2.plan.slots['mar-cena']), true);
});
