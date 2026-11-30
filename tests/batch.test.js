import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBatchPlan, isFresh, freezes } from '../src/domain/batch.js';
import { getBaseRecipe } from '../src/data/recipes.js';
import { getIngredient } from '../src/data/ingredients.js';

const slot = (recipeId, covers = 1) => ({ recipeId, covers, locked: false });

test('separa sesión, en el momento y congelado; ordena horno y guisos primero', () => {
  const plan = { meals: 'cena', slots: {
    'lun-cena': slot('lentejas-chorizo', 2), 'mar-cena': { leftoverOf: 'lun-cena' },
    'mie-cena': slot('pollo-horno-patatas'),
    'jue-cena': slot('potaje-alubias'),
    'vie-cena': slot('tortilla-francesa-ensalada'),
    'sab-cena': slot('espaguetis-bolonesa'),
    'dom-cena': null,
  } };
  const b = buildBatchPlan(plan, getBaseRecipe, getIngredient, 2);
  const ids = b.cook.map((c) => c.recipe.id);
  assert.equal(ids[0], 'pollo-horno-patatas', 'horno primero');
  assert.ok(ids.includes('lentejas-chorizo') && ids.includes('potaje-alubias'));
  const lentejas = b.cook.find((c) => c.recipe.id === 'lentejas-chorizo');
  assert.equal(lentejas.servings, 4, 'sobras incluidas');
  assert.equal(lentejas.freeze, false);
  assert.equal(b.cook.find((c) => c.recipe.id === 'potaje-alubias').freeze, true, 'jueves: congelar');
  const fresh = b.fresh.map((c) => c.recipe.id);
  assert.ok(fresh.includes('tortilla-francesa-ensalada'));
  assert.ok(fresh.includes('espaguetis-bolonesa'), 'pasta del sábado no congela: en el momento');
  assert.ok(b.parallelTime <= b.totalTime);
  assert.ok(b.prep.every((p) => getIngredient(p.ingId).aisle === 'fruta-verdura'));
});

test('reglas de frescura y congelado', () => {
  assert.equal(isFresh(getBaseRecipe('revuelto-champinones')), true);
  assert.equal(isFresh(getBaseRecipe('lentejas-chorizo')), false);
  assert.equal(freezes(getBaseRecipe('lentejas-chorizo')), true);
  assert.equal(freezes(getBaseRecipe('espaguetis-bolonesa')), false);
});
