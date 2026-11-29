import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProfile, recipeAllowed } from '../src/domain/profile.js';
import { getBaseRecipe } from '../src/data/recipes.js';
import { getIngredient } from '../src/data/ingredients.js';
import { CATALOG, BASE_PROFILE } from './helpers.js';

test('acepta un perfil válido y descarta campos desconocidos', () => {
  const r = normalizeProfile({ ...BASE_PROFILE, extra: 'x', avoid: ['arroz', 'arroz', 'noexiste'] }, CATALOG);
  assert.equal(r.ok, true);
  assert.equal(r.profile.extra, undefined);
  assert.deepEqual(r.profile.avoid, ['arroz']);
});

test('rechaza valores fuera de rango o desconocidos', () => {
  for (const patch of [{ budget: 0 }, { budget: 'mucho' }, { budget: 1e9 }, { people: 0 }, { people: 1.5 },
    { chainId: 'hipercor' }, { zoneId: 'bcn' }, { meals: 'desayuno' }, { diet: 'keto' }, { budgetMode: 'diario' }]) {
    assert.equal(normalizeProfile({ ...BASE_PROFILE, ...patch }, CATALOG).ok, false, JSON.stringify(patch));
  }
  assert.equal(normalizeProfile(null, CATALOG).ok, false);
});

test('recipeAllowed: dieta, gluten, electrodomésticos', () => {
  const lentejasChorizo = getBaseRecipe('lentejas-chorizo');
  assert.equal(recipeAllowed(lentejasChorizo, BASE_PROFILE, getIngredient), true);
  assert.equal(recipeAllowed(lentejasChorizo, { ...BASE_PROFILE, diet: 'vegetariana' }, getIngredient), false);
  const pizza = getBaseRecipe('pizza-casera');
  assert.equal(recipeAllowed(pizza, { ...BASE_PROFILE, appliances: ['placa'] }, getIngredient), false);
  assert.equal(recipeAllowed(pizza, { ...BASE_PROFILE, glutenFree: true }, getIngredient), false);
  const polloHorno = getBaseRecipe('pollo-horno-patatas');
  assert.equal(recipeAllowed(polloHorno, { ...BASE_PROFILE, appliances: ['freidora'] }, getIngredient), true);
});
