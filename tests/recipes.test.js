import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateRecipe, sanitizeRecipes, sanitizeCollections, filterRecipes, discoverQueue, whyNotAllowed, macroShares, RECIPE_LIMITS,
} from '../src/domain/user-recipes.js';
import { parseRecipeText, parseIngredientLine, parseNumber, buildKeywordIndex, substitutionDraft, guessType } from '../src/domain/recipe-import.js';
import { INGREDIENTS, getIngredient } from '../src/data/ingredients.js';
import { RECIPES, APPLIANCES, RECIPE_TYPES, getBaseRecipe } from '../src/data/recipes.js';
import { normalizeProfile } from '../src/domain/profile.js';
import { CATALOG, BASE_PROFILE, ctx } from './helpers.js';

const RC = { getIngredient, applianceIds: Object.keys(APPLIANCES), typeIds: Object.keys(RECIPE_TYPES) };
const PROFILE = normalizeProfile(BASE_PROFILE, CATALOG).profile;
const base = (extra = {}) => ({
  id: 'u-abc', name: 'Mi tortilla', type: 'huevo', time: 20, servings: 2, needs: [['placa']],
  ingredients: [{ id: 'huevo', qty: 4 }, { id: 'patata', qty: 400 }, { id: 'huevo', qty: 2 }], steps: 'Bate\n\nCuaja', ...extra,
});

test('validateRecipe guarda por ración, junta repetidos y limpia textos', () => {
  const r = validateRecipe(base({ name: '  Mi\u202e tortilla\n ' }), RC);
  assert.equal(r.ok, true);
  assert.deepEqual(r.recipe.ingredients.map((i) => [i.id, i.qty]), [['huevo', 3], ['patata', 200]]);
  assert.deepEqual(r.recipe.steps, ['Bate', 'Cuaja']);
  assert.equal(r.recipe.name, 'Mi tortilla');
  assert.equal(r.recipe.mine, true);
  assert.equal(r.recipe.origin, 'mine');
});

test('validateRecipe rechaza datos malos', () => {
  const bad = (extra) => validateRecipe(base(extra), RC).ok;
  assert.equal(bad({ id: 'tortilla-patatas' }), false, 'no puede pisar una receta base');
  assert.equal(bad({ id: 'u-<script>' }), false);
  assert.equal(bad({ name: 'x' }), false);
  assert.equal(bad({ type: 'postre' }), false);
  assert.equal(bad({ time: 0 }), false);
  assert.equal(bad({ servings: 13 }), false);
  assert.equal(bad({ ingredients: [] }), false);
  assert.equal(bad({ ingredients: [{ id: 'unicornio', qty: 1 }] }), false);
  assert.equal(bad({ ingredients: [{ id: 'huevo', qty: -1 }] }), false);
  assert.equal(bad({ ingredients: [{ id: 'arroz', qty: 1e9 }] }), false);
  assert.equal(bad({ ingredients: Array.from({ length: RECIPE_LIMITS.ingredients + 1 }, () => ({ id: 'huevo', qty: 1 })) }), false);
  // Electrodomésticos desconocidos se ignoran.
  assert.deepEqual(validateRecipe(base({ needs: [['placa', 'tostadora'], ['nevera']] }), RC).recipe.needs, [['placa']]);
});

test('sanitizeRecipes y sanitizeCollections descartan lo que no valida', () => {
  const ok = validateRecipe(base(), RC).recipe;
  const list = sanitizeRecipes([ok, { ...ok }, { ...ok, id: 'u-2', type: 'x' }, 'hola', JSON.parse('{"__proto__":{"a":1}}')], RC);
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].ingredients, ok.ingredients, 'lo guardado ya está por ración: no se vuelve a dividir');
  const cols = sanitizeCollections([
    { id: 'c1', name: 'Rápidas', recipeIds: ['u-abc', 'nope', 'u-abc'] },
    { id: 'c1', name: 'Duplicada', recipeIds: [] },
    { id: 'X!', name: 'Mala', recipeIds: [] },
    { id: 'c2', name: '   ', recipeIds: [] },
  ], new Set(['u-abc']));
  assert.deepEqual(cols, [{ id: 'c1', name: 'Rápidas', recipeIds: ['u-abc'] }]);
});

test('filterRecipes: búsqueda sin tildes, tipos, tiempo, favoritas y orden por coste', () => {
  const o = { profile: PROFILE, favorites: new Set(['lentejas-chorizo']), discarded: new Set(['lentejas-verduras']), priceCtx: ctx(), getIngredient };
  const names = (f) => filterRecipes(RECIPES, f, o).map((r) => r.recipe.id);
  assert.ok(names({ q: 'LENTÉJAS' }).includes('lentejas-chorizo'));
  assert.ok(!names({ q: 'lentejas' }).includes('lentejas-verduras'), 'las descartadas se ocultan');
  assert.ok(names({ q: 'lentejas', showDiscarded: true }).includes('lentejas-verduras'));
  assert.deepEqual(names({ onlyFavorites: true }), ['lentejas-chorizo']);
  assert.ok(filterRecipes(RECIPES, { types: ['pescado'] }, o).every((r) => r.recipe.type === 'pescado'));
  assert.ok(filterRecipes(RECIPES, { maxTime: 20 }, o).every((r) => r.recipe.time <= 20));
  const costs = filterRecipes(RECIPES, { sort: 'coste' }, o).map((r) => r.cost);
  assert.deepEqual(costs, [...costs].sort((a, b) => a - b));
  // Búsqueda por ingrediente.
  assert.ok(filterRecipes(RECIPES, { q: 'salmón' }, o).length >= 1);
  // Filtro y búsqueda de cocina asiática.
  const asian = filterRecipes(RECIPES, { onlyAsian: true }, o);
  assert.ok(asian.length >= 15 && asian.every((r) => r.recipe.cuisine === 'asiatica'));
  assert.ok(names({ q: 'asiatica' }).includes('yakisoba-cerdo'));
});

test('perfil vegetariano: whyNotAllowed explica y discoverQueue no la propone', () => {
  const veg = normalizeProfile({ ...BASE_PROFILE, diet: 'vegetariana' }, CATALOG).profile;
  const chorizo = getBaseRecipe('lentejas-chorizo');
  assert.match(whyNotAllowed(chorizo, veg, getIngredient, APPLIANCES).join(' '), /chorizo/);
  const q = discoverQueue(RECIPES, { profile: veg, favorites: new Set(), discarded: new Set(), getIngredient });
  assert.ok(!q.some((r) => r.id === 'lentejas-chorizo'));
  const s = macroShares({ protein: 10, carbs: 10, fat: 0 });
  assert.equal(s.protein, 0.5);
});

test('parseNumber entiende fracciones, decimales y palabras', () => {
  assert.equal(parseNumber('1,5 kg').value, 1.5);
  assert.equal(parseNumber('1 1/2 taza').value, 1.5);
  assert.equal(parseNumber('\u00bd limon').value, 0.5);
  assert.equal(parseNumber('una cebolla').value, 1);
  assert.equal(parseNumber('sal'), null);
});

test('parseIngredientLine convierte unidades al catálogo', () => {
  const idx = buildKeywordIndex(INGREDIENTS);
  const p = (l) => parseIngredientLine(l, idx);
  assert.deepEqual([p('500 g de arroz').ingId, p('500 g de arroz').qty], ['arroz', 500]);
  assert.equal(p('1,5 kg de patatas').qty, 1500);
  assert.equal(p('2 cucharadas de aceite de oliva').qty, 30);
  assert.equal(p('3 huevos').qty, 3);
  assert.equal(p('2 tomates').qty, 240);
  assert.equal(p('1 lata de atún').qty, 1);
  assert.equal(p('1 bote de garbanzos').qty, 400);
  assert.equal(p('Pimiento verde').guess, true);
  assert.equal(p('Cilantro fresco').ingId, null);
  assert.equal(p('Sal').ignored, true);
  assert.equal(p('tomate frito 200 g').ingId, 'tomate-frito', 'gana la palabra clave más larga');
});

test('parseRecipeText: título, raciones, tiempo, ingredientes y pasos', () => {
  const r = parseRecipeText('Pollo al curry\nPara 4 personas · 35 minutos\n\nIngredientes:\n- 600 g de pechuga de pollo\n- 2 cucharadas de curry\n- Sal\n\nPreparación:\n1. Corta el pollo.\n2. Cocina 15 min.', { ingredients: INGREDIENTS, getIngredient });
  assert.equal(r.ok, true);
  const d = r.draft;
  assert.equal(d.name, 'Pollo al curry');
  assert.equal(d.servings, 4);
  assert.equal(d.time, 35);
  assert.equal(d.type, 'carne');
  assert.deepEqual(d.ingredients.map((i) => i.ingId), ['pollo-pechuga', 'curry']);
  assert.deepEqual(d.ignored, ['Sal']);
  assert.deepEqual(d.steps, ['Corta el pollo.', 'Cocina 15 min.']);
  // Y se puede guardar tal cual.
  const v = validateRecipe({ ...d, id: 'u-x', ingredients: d.ingredients.map((i) => ({ id: i.ingId, qty: i.qty })) }, RC);
  assert.equal(v.ok, true);
  assert.equal(v.recipe.ingredients[0].qty, 150);
  assert.equal(v.recipe.origin, 'importada');
});

test('parseRecipeText sin encabezados y con texto hostil', () => {
  const r = parseRecipeText('Ensalada\n200 g de lechuga\n2 tomates\nMezcla todo y aliña.', { ingredients: INGREDIENTS, getIngredient });
  assert.equal(r.ok, true);
  assert.deepEqual(r.draft.ingredients.map((i) => i.ingId), ['lechuga', 'tomate']);
  assert.deepEqual(r.draft.steps, ['Mezcla todo y aliña.']);
  const x = parseRecipeText('<img src=x onerror=alert(1)>\nIngredientes\n100 g arroz', { ingredients: INGREDIENTS, getIngredient });
  assert.equal(x.draft.name, '<img src=x onerror=alert(1)>', 'el texto se guarda como texto; nunca se interpreta como HTML');
  assert.equal(parseRecipeText('a'.repeat(20_001), { ingredients: INGREDIENTS, getIngredient }).ok, false);
  assert.equal(parseRecipeText('Solo un título', { ingredients: INGREDIENTS, getIngredient }).ok, false);
});

test('substitutionDraft cambia el ingrediente y conserva el resto', () => {
  const r = getBaseRecipe('lentejas-chorizo');
  const d = substitutionDraft(r, 'chorizo', 'tofu', getIngredient);
  assert.match(d.name, /con tofu/);
  assert.equal(d.replaces, 'lentejas-chorizo');
  const tofu = d.ingredients.find((i) => i.ingId === 'tofu');
  assert.equal(tofu.qty, r.ingredients.find((i) => i.id === 'chorizo').qty);
  assert.equal(d.ingredients.some((i) => i.ingId === 'chorizo'), false);
  // g → ud: cantidad propuesta y marcada para revisar.
  assert.equal(substitutionDraft(r, 'chorizo', 'huevo', getIngredient).ingredients.find((i) => i.ingId === 'huevo').guess, true);
  assert.equal(substitutionDraft(r, 'chorizo', 'chorizo', getIngredient), null);
  assert.equal(guessType(['merluza', 'patata'], getIngredient), 'pescado');
  assert.equal(guessType(['pollo-pechuga', 'salsa-ostras', 'arroz-jazmin'], getIngredient), 'carne');
  assert.equal(guessType(['noodles', 'kimchi', 'huevo'], getIngredient), 'pasta');
});
