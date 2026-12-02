import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startPickSession, currentKey, pickQueue, acceptPick, rejectPick, skipSlot, backPick, pickBudget, urgentUses } from '../src/domain/pick.js';
import { fitsMeal } from '../src/domain/moments.js';
import { generatePlan } from '../src/domain/generator.js';
import { isRecipeSlot } from '../src/domain/plan.js';
import { RECIPES, getBaseRecipe } from '../src/data/recipes.js';
import { getIngredient } from '../src/data/ingredients.js';
import { ctx, BASE_PROFILE } from './helpers.js';

const profile = { ...BASE_PROFILE, meals: 'comida-cena', budget: 70 };
const O = { recipes: RECIPES, profile, getIngredient, getRecipe: getBaseRecipe, discarded: new Set(), favorites: new Set(['gazpacho']) };

test('la sesión va hueco a hueco y respeta lo fijado', () => {
  const locked = { meals: 'comida-cena', slots: { 'lun-comida': { recipeId: 'lentejas-chorizo', covers: 1, locked: true }, 'lun-cena': { recipeId: 'gazpacho', covers: 1, locked: false } } };
  let s = startPickSession(locked, 'comida-cena', 3);
  assert.equal(s.keys.length, 13);
  assert.equal(currentKey(s), 'lun-cena');
  const q = pickQueue(s, O);
  assert.ok(q.length > 10);
  assert.ok(q.every((r) => fitsMeal(r, 'cena') && r.id !== 'lentejas-chorizo'));
  assert.equal(q[0].id, 'gazpacho', 'favorita primero');
  s = rejectPick(s, q[0].id);
  assert.notEqual(pickQueue(s, O)[0].id, 'gazpacho');
  s = acceptPick(s, q[1].id);
  assert.equal(currentKey(s), 'mar-comida');
  assert.ok(pickQueue(s, O).every((r) => r.id !== q[1].id), 'sin repetir');
  s = skipSlot(s);
  assert.equal(currentKey(s), 'mar-cena');
  s = backPick(backPick(s));
  assert.equal(currentKey(s), 'lun-cena');
  assert.equal(s.plan.slots['lun-cena'], null);
});

test('presupuesto: lo gastado sube con cada plato y se calcula lo que añade', () => {
  const s0 = startPickSession(null, 'comida-cena', 1);
  const common = { budget: 70, priceCtx: ctx({ chainId: 'dia' }), pantry: new Set(), getRecipe: getBaseRecipe, people: 2 };
  const r = pickQueue(s0, O)[0];
  const b0 = pickBudget(s0, { ...common, recipe: r });
  assert.equal(b0.spent, 0);
  assert.ok(b0.add > 0);
  const s1 = acceptPick(s0, r.id);
  const b1 = pickBudget(s1, common);
  assert.equal(b1.spent, b0.add);
  assert.equal(b1.left, Math.round((70 - b1.spent) * 100) / 100);
  assert.equal(b1.freeSlots, 13);
});

test('al terminar, el generador conserva lo elegido y rellena el resto', () => {
  let s = startPickSession(null, 'comida-cena', 2);
  for (let i = 0; i < 3; i += 1) s = acceptPick(s, pickQueue(s, O)[0].id);
  const chosen = Object.values(s.plan.slots).filter(isRecipeSlot).map((v) => v.recipeId);
  const out = generatePlan({ recipes: RECIPES, profile, currentPlan: s.plan, priceCtx: ctx({ chainId: 'dia' }), pantry: new Set(), getIngredient, seed: 4, attempts: 80, fillOnly: true, discarded: [...s.rejected] });
  const ids = Object.values(out.plan.slots).filter(isRecipeSlot).map((v) => v.recipeId);
  for (const id of chosen) assert.ok(ids.includes(id));
  assert.equal(ids.length, 14);
});

test('menú desde la nevera: lo que caduca pronto sale primero y se marca', async () => {
  const { fridgeUrgent, expiryWhen } = await import('../src/domain/fridge.js');
  const ingId = RECIPES.find((r) => fitsMeal(r, 'comida') && r.id !== 'gazpacho').ingredients[0].id;
  // 2026-12-02 es miércoles; caduca el viernes (2 días).
  const urgent = fridgeUrgent([{ id: 'a', ingId, until: '2026-12-04' }, { id: 'b', ingId: 'x', until: '2026-12-30' }, { id: 'c', ingId: 'y', until: '2026-11-01' }], '2026-12-02');
  assert.deepEqual([...urgent.keys()], [ingId], 'solo lo que caduca en una semana y no ha caducado');
  assert.equal(expiryWhen('2026-12-04', 2), 'el viernes');
  assert.equal(expiryWhen('2026-12-03', 1), 'mañana');
  let s = startPickSession(null, 'comida-cena', 5);
  const q = pickQueue(s, { ...O, urgent });
  assert.ok(q[0].ingredients.some((i) => i.id === ingId), 'primero un plato que lo usa');
  assert.deepEqual(urgentUses(s, q[0], urgent, getBaseRecipe).map((u) => u.days), [2]);
  // Una vez gastado, deja de empujar.
  s = acceptPick(s, q[0].id);
  const other = RECIPES.find((r) => r.id !== q[0].id && r.ingredients.some((i) => i.id === ingId));
  if (other) assert.equal(urgentUses(s, other, urgent, getBaseRecipe).length, 0);
  // En un hueco posterior a la fecha de caducidad ya no cuenta.
  const late = { ...startPickSession(null, 'comida-cena', 5), index: 10 };
  assert.equal(currentKey(late), 'sab-comida');
  assert.equal(urgentUses(late, q[0], urgent, getBaseRecipe).length, 0);
});
