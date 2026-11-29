import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unitPrice, recordPrices, lastChange, recentChanges, sanitizePriceHistory, historyKey, HISTORY_POINTS } from '../src/domain/price-history.js';
import { priceChange } from '../src/ui/format.js';
import { createStore, initialState, loadState } from '../src/store/state.js';
import { buildBackup, parseBackup } from '../src/domain/backup.js';
import { normalizeProfile } from '../src/domain/profile.js';
import { INGREDIENT_IDS } from '../src/data/ingredients.js';
import { RECIPES } from '../src/data/recipes.js';
import { CHAIN_IDS } from '../src/data/chains.js';
import { ZONE_IDS } from '../src/data/zones.js';
import { CATALOG, BASE_PROFILE, TODAY } from './helpers.js';

const KEY = historyKey('dia', ZONE_IDS[0]);
const LOAD = { normalizeProfile: (p) => normalizeProfile(p, CATALOG), defaultPantry: [], ingredientIds: INGREDIENT_IDS, recipeIds: RECIPES.map((r) => r.id) };
const ING = INGREDIENT_IDS[0];

test('precio por kg, litro o unidad', () => {
  assert.equal(unitPrice(1.5, 1500, 'g'), 1);
  assert.equal(unitPrice(0.99, 1000, 'ml'), 0.99);
  assert.equal(unitPrice(2.4, 12, 'ud'), 0.2);
  assert.equal(unitPrice(0, 1000, 'g'), null);
});

test('apunta solo los cambios y calcula subida en €/kg y %', () => {
  let hst = {};
  hst = recordPrices(hst, { key: KEY, today: '2026-11-01', items: [{ id: 'patata', unitPrice: 1, origin: 'estimado' }] });
  const same = recordPrices(hst, { key: KEY, today: '2026-11-02', items: [{ id: 'patata', unitPrice: 1.004, origin: 'real' }] });
  assert.equal(same, hst, 'menos de un céntimo no cuenta');
  hst = recordPrices(hst, { key: KEY, today: '2026-11-29', items: [{ id: 'patata', unitPrice: 2, origin: 'manual' }] });
  const c = lastChange(hst[KEY].patata);
  assert.deepEqual(c, { from: 1, to: 2, delta: 1, pct: 100, date: '2026-11-29', origin: 'manual' });
  assert.equal(priceChange(c, '€/kg'), '+1,00 €/kg (+100 %)');
  assert.equal(priceChange(lastChange([['2026-11-01', 2, 'real'], ['2026-11-08', 1.5, 'real']]), '€/l'), '−0,50 €/l (−25 %)');
  assert.equal(lastChange(hst[KEY].patata.slice(0, 1)), null);
  assert.deepEqual(recentChanges(hst[KEY], { since: '2026-11-15' }).map((x) => x.id), ['patata']);
  assert.deepEqual(recentChanges(hst[KEY], { since: '2026-12-01' }), []);
});

test('el historial tiene un tope por ingrediente', () => {
  let hst = {};
  for (let i = 1; i <= 30; i += 1) hst = recordPrices(hst, { key: KEY, today: '2026-11-01', items: [{ id: ING, unitPrice: i, origin: 'real' }] });
  assert.equal(hst[KEY][ING].length, HISTORY_POINTS);
  assert.equal(hst[KEY][ING].at(-1)[1], 30);
});

test('RECORD_PRICES no entra en deshacer y deshacer un precio no deja rastro falso', () => {
  const store = createStore(initialState());
  store.dispatch({ type: 'SET_OVERRIDES', items: [{ chainId: 'dia', ingId: ING, price: 2, packQty: 1000, at: TODAY }] });
  store.dispatch({ type: 'RECORD_PRICES', key: KEY, today: TODAY, items: [{ id: ING, unitPrice: 2, origin: 'manual' }] });
  assert.equal(store.getState().priceHistory[KEY][ING].length, 1);
  store.dispatch({ type: 'RECORD_PRICES', key: 'mal', today: 'ayer', items: [] });
  store.undo(); // deshace SET_OVERRIDES (y con él lo apuntado después)
  assert.deepEqual(store.getState().overrides, {});
});

test('ticket: el origen se conserva en los precios propios', () => {
  const store = createStore(initialState());
  store.dispatch({ type: 'SET_OVERRIDES', items: [{ chainId: 'dia', ingId: ING, price: 2, packQty: 1000, at: TODAY, via: 'ticket' }] });
  assert.equal(store.getState().overrides.dia[ING].via, 'ticket');
  store.dispatch({ type: 'SET_OVERRIDES', items: [{ chainId: 'dia', ingId: ING, price: 3, packQty: 1000, at: TODAY, via: 'evil' }] });
  assert.equal(store.getState().overrides.dia[ING].via, undefined);
});

test('saneado al cargar y en la copia de seguridad', () => {
  const raw = {
    [KEY]: { [ING]: [['2026-11-01', 1, 'real'], ['2099-01-01', 5, 'real'], ['2026-11-02', -1, 'real'], ['2026-11-03', 2, 'hack'], ['2026-11-04', 3, 'manual']], 'no-existe': [['2026-11-01', 1, 'real']] },
    'dia|marte': { [ING]: [['2026-11-01', 1, 'real']] },
    'dia|madrid|x': {},
  };
  const clean = sanitizePriceHistory(JSON.parse(JSON.stringify(raw)), { chainIds: CHAIN_IDS, zoneIds: ZONE_IDS, ingredientIds: INGREDIENT_IDS, today: TODAY });
  assert.deepEqual(clean, { [KEY]: { [ING]: [['2026-11-01', 1, 'real'], ['2026-11-04', 3, 'manual']] } });
  const state = { ...initialState(), profile: normalizeProfile(BASE_PROFILE, CATALOG).profile, priceHistory: clean };
  const r = parseBackup(JSON.stringify(buildBackup(state, {}, { appVersion: '0.7.0', createdAt: TODAY })), (s) => loadState(s, LOAD));
  assert.equal(r.ok, true);
  assert.deepEqual(r.state.priceHistory, clean);
});
