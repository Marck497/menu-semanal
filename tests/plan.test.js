import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPlan, setRecipe, clearSlot, swapSlots, setCovers, applyEdit, normalizePlan, changeMealMode,
  planNeeds, isLeftoverSlot, MAX_COVERS,
} from '../src/domain/plan.js';

const R = (recipeId, covers = 1, locked = false) => ({ recipeId, covers, locked });
const recipe = { id: 'x', ingredients: [{ id: 'arroz', qty: 100 }] };

test('una receta para 3 comidas ocupa los 2 huecos siguientes como sobras', () => {
  let p = setRecipe(emptyPlan('cena'), 'lun-cena', 'x');
  p = setCovers(p, 'lun-cena', 3);
  assert.deepEqual(p.slots['lun-cena'], R('x', 3, true));
  assert.deepEqual(p.slots['mar-cena'], { leftoverOf: 'lun-cena' });
  assert.deepEqual(p.slots['mie-cena'], { leftoverOf: 'lun-cena' });
  assert.equal(p.slots['jue-cena'], null);
  // Ingredientes escalados: 2 personas × 3 comidas.
  assert.equal(planNeeds(p, () => recipe, 2).get('arroz'), 600);
});

test('con comida y cena, las sobras van a la siguiente comida en orden', () => {
  let p = setRecipe(emptyPlan('comida-cena'), 'lun-cena', 'x');
  p = setCovers(p, 'lun-cena', 2);
  assert.deepEqual(p.slots['mar-comida'], { leftoverOf: 'lun-cena' });
});

test('las sobras sustituyen recetas sin fijar de las comidas siguientes', () => {
  let p = normalizePlan({ meals: 'cena', slots: { 'lun-cena': R('x'), 'mar-cena': R('y', 2), 'jue-cena': R('z') } });
  p = setCovers(p, 'lun-cena', 3);
  assert.equal(p.slots['lun-cena'].covers, 3);
  assert.deepEqual(p.slots['mar-cena'], { leftoverOf: 'lun-cena' });
  assert.deepEqual(p.slots['mie-cena'], { leftoverOf: 'lun-cena' });
  assert.equal(p.slots['jue-cena'].recipeId, 'z');
});

test('las sobras se cortan en una receta fijada, y covers se ajusta', () => {
  let p = setRecipe(emptyPlan('cena'), 'mar-cena', 'y');
  p = setRecipe(p, 'lun-cena', 'x');
  p = setCovers(p, 'lun-cena', 3);
  assert.equal(p.slots['lun-cena'].covers, 1);
  assert.equal(p.slots['mar-cena'].recipeId, 'y');
  // Al final de la semana tampoco hay sitio.
  p = setRecipe(p, 'dom-cena', 'z');
  p = setCovers(p, 'dom-cena', 4);
  assert.equal(p.slots['dom-cena'].covers, 1);
});

test('covers se limita a 1..MAX_COVERS', () => {
  let p = setRecipe(emptyPlan('cena'), 'lun-cena', 'x');
  assert.equal(setCovers(p, 'lun-cena', 99).slots['lun-cena'].covers, MAX_COVERS);
  assert.equal(setCovers(p, 'lun-cena', 0).slots['lun-cena'].covers, 1);
  assert.equal(setCovers(p, 'lun-cena', 2.5).slots['lun-cena'].covers, 1);
  p = setCovers(p, 'lun-cena', 3);
  p = setCovers(p, 'lun-cena', 1);
  assert.equal(p.slots['mar-cena'], null);
});

test('quitar unas sobras quita esa comida y las siguientes', () => {
  let p = setCovers(setRecipe(emptyPlan('cena'), 'lun-cena', 'x'), 'lun-cena', 4);
  p = clearSlot(p, 'mie-cena');
  assert.equal(p.slots['lun-cena'].covers, 2);
  assert.ok(isLeftoverSlot(p.slots['mar-cena']));
  assert.equal(p.slots['mie-cena'], null);
  assert.equal(p.slots['jue-cena'], null);
  // Quitar la receta quita también sus sobras.
  p = clearSlot(p, 'lun-cena');
  assert.ok(Object.values(p.slots).every((v) => v === null));
});

test('intercambiar y mover a un hueco vacío; las sobras siguen a su receta', () => {
  let p = setRecipe(emptyPlan('cena'), 'lun-cena', 'x');
  p = setRecipe(p, 'vie-cena', 'y');
  p = setCovers(p, 'lun-cena', 2);
  p = swapSlots(p, 'lun-cena', 'vie-cena');
  assert.equal(p.slots['lun-cena'].recipeId, 'y');
  assert.equal(p.slots['mar-cena'], null);
  assert.equal(p.slots['vie-cena'].recipeId, 'x');
  assert.deepEqual(p.slots['sab-cena'], { leftoverOf: 'vie-cena' });
  // Mover a un hueco vacío.
  p = swapSlots(p, 'lun-cena', 'mie-cena');
  assert.equal(p.slots['lun-cena'], null);
  assert.equal(p.slots['mie-cena'].recipeId, 'y');
  // Mover encima de unas sobras de otra receta: esas sobras se pierden.
  p = swapSlots(p, 'mie-cena', 'sab-cena');
  assert.equal(p.slots['sab-cena'].recipeId, 'y');
  assert.equal(p.slots['vie-cena'].covers, 1);
});

test('applyEdit ignora claves y operaciones desconocidas', () => {
  const p = emptyPlan('cena');
  assert.equal(applyEdit(p, { op: 'set', key: '__proto__', recipeId: 'x' }), p);
  assert.equal(applyEdit(p, { op: 'set', key: 'lun-comida', recipeId: 'x' }), p);
  assert.equal(applyEdit(p, { op: 'borrar-todo' }), p);
  assert.equal(applyEdit(p, { op: 'swap', a: 'lun-cena', b: 'nope' }), p);
  const q = applyEdit(p, { op: 'set', key: 'lun-cena', recipeId: 'x' });
  assert.deepEqual(q.slots['lun-cena'], R('x', 1, true));
  assert.equal(applyEdit(q, { op: 'lock', key: 'lun-cena' }).slots['lun-cena'].locked, false);
});

test('normalizePlan descarta sobras huérfanas y valores raros', () => {
  const p = normalizePlan({ meals: 'cena', slots: { 'lun-cena': { leftoverOf: 'dom-cena' }, 'mar-cena': 'hola', 'mie-cena': R('x', 2) } });
  assert.equal(p.slots['lun-cena'], null);
  assert.equal(p.slots['mar-cena'], null);
  assert.deepEqual(p.slots['jue-cena'], { leftoverOf: 'mie-cena' });
});

test('cambiar a comida y cena conserva las cenas; volver a solo cena quita las comidas', () => {
  let p = setRecipe(emptyPlan('cena'), 'lun-cena', 'x');
  p = changeMealMode(p, 'comida-cena');
  assert.equal(p.meals, 'comida-cena');
  assert.equal(p.slots['lun-cena'].recipeId, 'x');
  assert.equal(p.slots['lun-comida'], null);
  p = setRecipe(p, 'mar-comida', 'y');
  p = changeMealMode(p, 'cena');
  assert.equal(Object.hasOwn(p.slots, 'mar-comida'), false);
  assert.equal(p.slots['lun-cena'].recipeId, 'x');
});
