// Pruebas de "fuzzing": miles de entradas mutadas al azar (con semilla fija,
// reproducibles) para todo lo que llega de fuera. Ninguna debe lanzar una
// excepción, y lo que se acepta debe cumplir las reglas (textos limpios,
// ids válidos, tamaños dentro de los límites).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/domain/rng.js';
import { parseShoppingFile } from '../src/domain/shopping.js';
import { parseBackup, buildBackup } from '../src/domain/backup.js';
import { parseRecipeText } from '../src/domain/recipe-import.js';
import { validateRecipe } from '../src/domain/user-recipes.js';
import { loadState, initialState, createStore } from '../src/store/state.js';
import { normalizeProfile } from '../src/domain/profile.js';
import { AISLES } from '../src/data/chains.js';
import { INGREDIENTS, INGREDIENT_IDS, getIngredient } from '../src/data/ingredients.js';
import { RECIPES, APPLIANCES, RECIPE_TYPES } from '../src/data/recipes.js';
import { CATALOG, BASE_PROFILE } from './helpers.js';

const N = 1500;
const LOAD = { normalizeProfile: (p) => normalizeProfile(p, CATALOG), defaultPantry: [], ingredientIds: INGREDIENT_IDS, recipeIds: RECIPES.map((r) => r.id) };
const RC = { getIngredient, applianceIds: Object.keys(APPLIANCES), typeIds: Object.keys(RECIPE_TYPES) };
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/;

const NASTY = [
  null, undefined, true, 0, -1, 1e308, NaN, '', ' ', '\u202e', '\u0000', '<script>alert(1)</script>', 'javascript:alert(1)',
  '__proto__', 'constructor', '%00', '../../etc/passwd', 'a'.repeat(5000), [], {}, [[[]]], { __proto__: { x: 1 } }, '2026-02-30', 'u-ok',
];

function mutate(value, rand, depth = 0) {
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const r = rand();
  if (r < 0.12) return pick(NASTY);
  if (Array.isArray(value)) {
    const out = value.map((v) => (rand() < 0.3 ? mutate(v, rand, depth + 1) : v)).filter(() => rand() > 0.05);
    if (rand() < 0.2) out.push(pick(NASTY));
    return out;
  }
  if (value && typeof value === 'object' && depth < 6) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (rand() < 0.05) continue;
      out[rand() < 0.03 ? pick(['__proto__', 'constructor', 'extra', 'html']) : k] = rand() < 0.3 ? mutate(v, rand, depth + 1) : v;
    }
    return out;
  }
  if (typeof value === 'string' && r < 0.4) return value + pick(['\u202e', '\u0000x', '<img src=x>', 'ñ', ' '.repeat(10)]);
  return value;
}

function deepStrings(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => deepStrings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => deepStrings(x, out));
  return out;
}

test('fuzz: lista de la compra importada', () => {
  const rand = createRng(11);
  const base = { format: 'menu-semanal/shopping-list', version: 1, createdAt: '2026-11-29', chain: 'Dia', items: [{ aisle: 'carne', text: 'Pollo', detail: '1 kg' }, { aisle: 'otros', text: 'Pan' }] };
  let accepted = 0;
  for (let i = 0; i < N; i += 1) {
    const r = parseShoppingFile(JSON.stringify(mutate(base, rand)), AISLES);
    if (!r.ok) continue;
    accepted += 1;
    for (const it of r.list.items) {
      assert.ok(!UNSAFE.test(it.text) && !UNSAFE.test(it.detail));
      assert.ok(Object.hasOwn(AISLES, it.aisle) || it.aisle === 'otros');
    }
  }
  assert.ok(accepted > 50, `se aceptan las válidas (${accepted})`);
});

test('fuzz: copia de seguridad', () => {
  const rand = createRng(22);
  const state = { ...initialState([]), profile: normalizeProfile(BASE_PROFILE, CATALOG).profile, myRecipes: [{ id: 'u-1', name: 'Mía', type: 'huevo', time: 10, needs: [['placa']], ingredients: [{ id: 'huevo', qty: 2 }], steps: ['x'], origin: 'mine', mine: true, photo: false }] };
  const base = JSON.parse(JSON.stringify(buildBackup(state, {}, { appVersion: '1', createdAt: '2026-11-29' })));
  for (let i = 0; i < N; i += 1) {
    const r = parseBackup(JSON.stringify(mutate(base, rand)), (raw) => loadState(raw, LOAD));
    if (!r.ok) continue;
    // Lo aceptado se puede usar sin romper: el store arranca y el saneado es estable.
    const s = createStore(r.state).getState();
    assert.deepEqual(loadState(JSON.parse(JSON.stringify(s)), LOAD).myRecipes, JSON.parse(JSON.stringify(s.myRecipes)));
    for (const rec of s.myRecipes) assert.ok(/^u-[a-z0-9-]+$/.test(rec.id) && !UNSAFE.test(rec.name));
    assert.equal(Object.getPrototypeOf(s.overrides), Object.prototype);
  }
  assert.equal({}.x, undefined, 'sin contaminación del prototipo');
});

test('fuzz: receta pegada como texto y validación de recetas', () => {
  const rand = createRng(33);
  const words = ['Ingredientes', 'Preparación', '200 g de arroz', '1/2 cebolla', '\u00bd limón', '2 huevos', 'Sal', 'Para 4 personas', '30 min', '\u202e', '<b>', '1.', '-', '\u0000', 'aceite', '1e9 kg de patata', '9999999 g de pollo'];
  for (let i = 0; i < N; i += 1) {
    const lines = Array.from({ length: 1 + Math.floor(rand() * 15) }, () => words[Math.floor(rand() * words.length)] + (rand() < 0.3 ? ` ${words[Math.floor(rand() * words.length)]}` : ''));
    const r = parseRecipeText(lines.join(rand() < 0.5 ? '\n' : '\r\n'), { ingredients: INGREDIENTS, getIngredient });
    if (!r.ok) continue;
    assert.ok(deepStrings(r.draft).every((s) => !UNSAFE.test(s)));
    const v = validateRecipe({ ...r.draft, id: 'u-f', ingredients: r.draft.ingredients.filter((x) => x.ingId).map((x) => ({ id: x.ingId, qty: x.qty })) }, RC);
    if (v.ok) for (const it of v.recipe.ingredients) assert.ok(it.qty > 0 && it.qty <= 3000);
  }
});

test('fuzz: estado guardado corrupto nunca rompe el arranque', () => {
  const rand = createRng(44);
  const base = JSON.parse(JSON.stringify({ ...initialState([]), profile: BASE_PROFILE, plan: { meals: 'cena', slots: { 'lun-cena': { recipeId: 'tortilla-patatas', covers: 2, locked: true }, 'mar-cena': { leftoverOf: 'lun-cena' } } }, spend: [{ id: 'a', date: '2026-11-20', amount: 10, chainId: 'dia', note: '' }], swaps: [{ from: 'chorizo', to: 'tofu' }], settings: { theme: 'dark', accent: 'azul', fontSize: 'l', compact: true, tabOrder: ['gasto', 'semana', 'compra', 'recetas', 'ajustes'] } }));
  for (let i = 0; i < N; i += 1) {
    const s = loadState(mutate(base, rand), LOAD);
    assert.ok(s && typeof s === 'object');
    assert.equal(s.settings.tabOrder.length, 5);
  }
});
