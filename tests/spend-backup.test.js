import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSpend, sanitizeSpend, spendSummary, weekStart } from '../src/domain/spend.js';
import { parseBackup, buildBackup, parsePhotoDataUrl, magicMatches, bytesToBase64 } from '../src/domain/backup.js';
import { createStore, initialState, loadState, sanitizeSettings, TAB_IDS } from '../src/store/state.js';
import { normalizeProfile } from '../src/domain/profile.js';
import { INGREDIENT_IDS } from '../src/data/ingredients.js';
import { RECIPES } from '../src/data/recipes.js';
import { CHAIN_IDS } from '../src/data/chains.js';
import { priceNeeds } from '../src/domain/pricing.js';
import { CATALOG, BASE_PROFILE, ctx, TODAY } from './helpers.js';

const O = { chainIds: CHAIN_IDS, today: TODAY };
const LOAD = { normalizeProfile: (p) => normalizeProfile(p, CATALOG), defaultPantry: ['aceite-oliva'], ingredientIds: INGREDIENT_IDS, recipeIds: RECIPES.map((r) => r.id) };

test('validateSpend acepta importes con coma y rechaza fechas futuras o importes raros', () => {
  const ok = validateSpend({ id: 'a1', date: '2026-11-28', amount: '42,357', chainId: 'dia', note: ' semana\u202e ' }, O);
  assert.deepEqual(ok.entry, { id: 'a1', date: '2026-11-28', amount: 42.36, chainId: 'dia', note: 'semana' });
  assert.equal(validateSpend({ id: 'a1', date: '2026-12-05', amount: 10, chainId: 'dia' }, O).ok, false);
  assert.equal(validateSpend({ id: 'a1', date: '2026-11-28', amount: 0, chainId: 'dia' }, O).ok, false);
  assert.equal(validateSpend({ id: 'a1', date: '2026-11-28', amount: 1e6, chainId: 'dia' }, O).ok, false);
  assert.equal(validateSpend({ id: 'a1', date: '2026-11-28', amount: 5, chainId: 'aldi' }, O).ok, false);
  assert.equal(validateSpend({ id: 'A B', date: '2026-11-28', amount: 5, chainId: 'dia' }, O).ok, false);
  assert.equal(sanitizeSpend([{ id: 'x', date: '2026-11-20', amount: 5, chainId: 'dia' }, { id: 'x', date: '2026-11-21', amount: 6, chainId: 'dia' }, 'mal'], O).length, 1);
});

test('spendSummary agrupa por semana (lunes) y calcula media y ahorro de semanas cerradas', () => {
  assert.equal(weekStart('2026-11-29'), '2026-11-23'); // domingo → lunes anterior
  assert.equal(weekStart('2026-11-23'), '2026-11-23');
  const entries = [
    { id: '1', date: '2026-11-17', amount: 40, chainId: 'dia', note: '' },
    { id: '2', date: '2026-11-21', amount: 15, chainId: 'dia', note: '' }, // semana del 16: 55
    { id: '3', date: '2026-11-10', amount: 45, chainId: 'dia', note: '' }, // semana del 9: 45
    { id: '4', date: '2026-11-25', amount: 30, chainId: 'dia', note: '' }, // semana actual
    { id: '5', date: '2025-01-01', amount: 99, chainId: 'dia', note: '' }, // fuera del rango
  ];
  const s = spendSummary(entries, { today: TODAY, weekly: 50 });
  assert.equal(s.weeks.length, 12);
  assert.equal(s.weeks.at(-1).start, '2026-11-23');
  assert.equal(s.thisWeek.total, 30);
  assert.equal(s.closedWeeks, 2);
  assert.equal(s.avg, 50);
  assert.equal(s.savedTotal, 0); // (50-55) + (50-45)
});

test('estado: tickets, precios propios, despensa y ajustes', () => {
  const store = createStore(initialState(['aceite-oliva']));
  store.dispatch({ type: 'ADD_SPEND', today: TODAY, entry: { id: 'a', date: '2026-11-28', amount: '20', chainId: 'dia' } });
  store.dispatch({ type: 'ADD_SPEND', today: TODAY, entry: { id: 'b', date: '2026-11-27', amount: 'x', chainId: 'dia' } });
  assert.equal(store.getState().spend.length, 1);
  store.dispatch({ type: 'SET_OVERRIDES', items: [
    { chainId: 'mercadona', ingId: 'arroz', price: 0.99, packQty: 1000, at: '2026-11-28' },
    { chainId: 'mercadona', ingId: 'inventado', price: 1 },
    { chainId: 'aldi', ingId: 'arroz', price: 1 },
    { chainId: 'mercadona', ingId: 'patata', price: 9999 },
  ] });
  assert.deepEqual(store.getState().overrides, { mercadona: { arroz: { price: 0.99, packQty: 1000, at: '2026-11-28' } } });
  // El precio tuyo manda en el ticket.
  const priced = priceNeeds(new Map([['arroz', 500]]), ctx({ overrides: store.getState().overrides }), new Set());
  assert.equal(priced.lines[0].origin, 'manual');
  assert.equal(priced.ticket, 0.99);
  store.dispatch({ type: 'CLEAR_OVERRIDE', chainId: 'mercadona', ingId: 'arroz' });
  assert.deepEqual(store.getState().overrides, {});
  store.dispatch({ type: 'TOGGLE_PANTRY', id: 'arroz' });
  store.dispatch({ type: 'TOGGLE_PANTRY', id: 'aceite-oliva' });
  store.dispatch({ type: 'TOGGLE_PANTRY', id: 'nope' });
  assert.deepEqual(store.getState().pantry, ['arroz']);
  store.undo();
  assert.deepEqual(store.getState().pantry, ['aceite-oliva', 'arroz']);
  store.dispatch({ type: 'SET_SETTINGS', settings: { accent: 'morado', fontSize: 'xl', compact: true, tabOrder: ['recetas', 'semana', 'compra', 'gasto', 'ajustes'] } });
  assert.deepEqual(store.getState().settings, { theme: 'auto', accent: 'morado', fontSize: 'xl', compact: true, tabOrder: ['recetas', 'semana', 'compra', 'gasto', 'ajustes'] });
  store.dispatch({ type: 'SET_SETTINGS', settings: { accent: 'neón', tabOrder: ['semana', 'semana', 'compra', 'gasto', 'ajustes'] } });
  assert.equal(store.getState().settings.accent, 'verde');
  assert.deepEqual(store.getState().settings.tabOrder, TAB_IDS);
  assert.deepEqual(sanitizeSettings({ compact: 'sí', fontSize: 'enorme' }).compact, false);
});

// JPEG mínimo de 1×1 (cabecera real).
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
const jpegUrl = `data:image/jpeg;base64,${bytesToBase64(JPEG)}`;

function fullState() {
  const mine = { id: 'u-1', name: 'Mi tortilla', type: 'huevo', time: 20, needs: [['placa']], ingredients: [{ id: 'huevo', qty: 2 }], steps: ['Bate'], origin: 'mine', mine: true, photo: true };
  return { ...initialState(['aceite-oliva']), profile: normalizeProfile(BASE_PROFILE, CATALOG).profile, myRecipes: [mine, { ...mine, id: 'u-2', photo: true }], spend: [{ id: 'a', date: '2026-11-28', amount: 20, chainId: 'dia', note: '' }] };
}

test('copia de seguridad: ida y vuelta con fotos', () => {
  const backup = buildBackup(fullState(), { 'u-1': jpegUrl }, { appVersion: '0.4.0', createdAt: TODAY });
  const r = parseBackup(JSON.stringify(backup), (raw) => loadState(raw, LOAD));
  assert.equal(r.ok, true);
  assert.equal(r.state.myRecipes.length, 2);
  assert.equal(r.photos.length, 1);
  assert.deepEqual([...r.photos[0].bytes], [...JPEG]);
  assert.equal(r.state.myRecipes.find((x) => x.id === 'u-2').photo, false, 'sin foto en la copia → sin foto');
  assert.equal(r.state.spend.length, 1);
});

test('copia de seguridad: rechaza o limpia lo sospechoso', () => {
  const parse = (o) => parseBackup(typeof o === 'string' ? o : JSON.stringify(o), (raw) => loadState(raw, LOAD));
  const good = buildBackup(fullState(), {}, { appVersion: '0.4.0', createdAt: TODAY });
  assert.equal(parse('{').ok, false);
  assert.equal(parse({ ...good, format: 'otra' }).ok, false);
  assert.equal(parse({ ...good, version: 2 }).ok, false);
  assert.equal(parse({ ...good, extra: 1 }).ok, false);
  assert.equal(parse({ ...good, state: { schema: 1 } }).ok, false, 'sin perfil');
  assert.equal(parse({ ...good, photos: [] }).ok, false);
  // Fotos malas: tipo no permitido, SVG, bytes que no son JPEG, receta inexistente.
  const r = parse({ ...good, photos: {
    'u-1': 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    'u-2': `data:image/jpeg;base64,${btoa('<html>no soy un jpeg</html>')}`,
    'u-99': jpegUrl,
  } });
  assert.equal(r.ok, true);
  assert.equal(r.photos.length, 0);
  assert.equal(r.dropped, 3);
  assert.ok(r.state.myRecipes.every((x) => x.photo === false));
  assert.equal(parsePhotoDataUrl('data:image/png;base64,AAAA').ok, false);
  assert.equal(parsePhotoDataUrl('javascript:alert(1)').ok, false);
  assert.equal(magicMatches(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0]), 'webp'), true);
  // Estado hostil dentro de la copia: se sanea igual que lo guardado.
  const hostile = JSON.parse(JSON.stringify(good));
  hostile.state.myRecipes[0].name = '<img src=x onerror=alert(1)>';
  hostile.state.myRecipes[1].ingredients = [{ id: '__proto__', qty: 1 }];
  hostile.state.settings = { accent: 'url(javascript:alert(1))' };
  const h2 = parse(hostile);
  assert.equal(h2.ok, true);
  assert.equal(h2.state.myRecipes.length, 1);
  assert.equal(h2.state.myRecipes[0].name, '<img src=x onerror=alert(1)>', 'se guarda como texto; se pinta con textContent');
  assert.equal(h2.state.settings.accent, 'verde');
});

test('cambios fijos: se aplican a todas las recetas, recalculan y se pueden quitar', async () => {
  const { applySwaps, sanitizeSwaps } = await import('../src/domain/swaps.js');
  const { getIngredient } = await import('../src/data/ingredients.js');
  const { recipeAllowed } = await import('../src/domain/profile.js');
  const { getBaseRecipe } = await import('../src/data/recipes.js');
  const ings = new Set(INGREDIENT_IDS);
  assert.deepEqual(sanitizeSwaps([{ from: 'chorizo', to: 'tofu' }, { from: 'chorizo', to: 'bacon' }, { from: 'tofu', to: 'huevo' }, { from: 'x', to: 'tofu' }], ings), [], 'sin cadenas: tofu es destino y origen');
  assert.deepEqual(sanitizeSwaps([{ from: 'chorizo', to: 'tofu' }, { from: 'chorizo', to: 'bacon' }], ings), [{ from: 'chorizo', to: 'tofu' }]);
  const r = getBaseRecipe('lentejas-chorizo');
  const s = applySwaps(r, [{ from: 'chorizo', to: 'tofu' }], getIngredient);
  assert.equal(s.ingredients.find((i) => i.id === 'tofu').qty, r.ingredients.find((i) => i.id === 'chorizo').qty);
  assert.deepEqual(s.swapped, [{ from: 'chorizo', to: 'tofu' }]);
  assert.equal(applySwaps(getBaseRecipe('tortilla-patatas'), [{ from: 'chorizo', to: 'tofu' }], getIngredient), getBaseRecipe('tortilla-patatas'));
  // Una vegetariana ya puede comerla.
  const veg = normalizeProfile({ ...BASE_PROFILE, diet: 'vegetariana' }, CATALOG).profile;
  assert.equal(recipeAllowed(r, veg, getIngredient), false);
  assert.equal(recipeAllowed(s, veg, getIngredient), true);
  // g → ud: cantidad típica.
  assert.equal(applySwaps(r, [{ from: 'chorizo', to: 'huevo' }], getIngredient).ingredients.find((i) => i.id === 'huevo').qty, 1);
  // Estado.
  const store = createStore(initialState());
  store.dispatch({ type: 'ADD_SWAP', from: 'chorizo', to: 'tofu' });
  store.dispatch({ type: 'ADD_SWAP', from: 'tofu', to: 'huevo' });
  assert.deepEqual(store.getState().swaps, [{ from: 'chorizo', to: 'tofu' }]);
  store.dispatch({ type: 'REMOVE_SWAP', from: 'chorizo' });
  assert.deepEqual(store.getState().swaps, []);
  store.undo();
  assert.deepEqual(store.getState().swaps, [{ from: 'chorizo', to: 'tofu' }]);
});
