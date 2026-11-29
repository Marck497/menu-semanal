import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateOffer, sanitizeOffers, offerCost, buyWithOffer, offerUnitPrice, activeOffer, offerLabel, offerLineText } from '../src/domain/offers.js';
import { priceNeeds, costPerServing, resolvePrice } from '../src/domain/pricing.js';
import { createStore, initialState, loadState } from '../src/store/state.js';
import { buildBackup, parseBackup } from '../src/domain/backup.js';
import { normalizeProfile } from '../src/domain/profile.js';
import { INGREDIENT_IDS } from '../src/data/ingredients.js';
import { RECIPES, getBaseRecipe } from '../src/data/recipes.js';
import { CHAIN_IDS } from '../src/data/chains.js';
import { euros } from '../src/ui/format.js';
import { ctx, CATALOG, BASE_PROFILE, TODAY } from './helpers.js';

const O = { chainIds: CHAIN_IDS, ingredientIds: new Set(INGREDIENT_IDS), today: TODAY };
const ING = 'patata';
const offer = (extra) => ({ id: 'o1', chainId: 'dia', ingId: ING, until: '2099-12-31', ...extra });

test('validateOffer: tipos, fechas y límites', () => {
  assert.deepEqual(validateOffer(offer({ kind: 'nxm', n: 3, m: 2 }), O).offer, { id: 'o1', chainId: 'dia', ingId: ING, kind: 'nxm', from: TODAY, until: '2099-12-31', n: 3, m: 2 });
  assert.equal(validateOffer(offer({ kind: 'nxm', n: 2, m: 2 }), O).ok, false);
  assert.equal(validateOffer(offer({ kind: 'segunda', pct: 50 }), O).offer.pct, 50);
  assert.equal(validateOffer(offer({ kind: 'segunda', pct: 150 }), O).ok, false);
  assert.equal(validateOffer(offer({ kind: 'precio', price: '1.499' }), O).offer.price, 1.5);
  assert.equal(validateOffer(offer({ kind: 'precio', price: 0 }), O).ok, false);
  assert.equal(validateOffer(offer({ kind: 'nxm', n: 3, m: 2, until: '2026-11-01' }), O).ok, false, 'caducada');
  assert.equal(validateOffer(offer({ kind: 'nxm', n: 3, m: 2, chainId: 'aldi' }), O).ok, false);
  assert.equal(validateOffer(offer({ kind: 'nxm', n: 3, m: 2, id: '<x>' }), O).ok, false);
  assert.equal(validateOffer(offer({ kind: 'magia' }), O).ok, false);
});

test('3x2: con 2 necesarios compras 3 y pagas 2; con 1, solo 1', () => {
  const o = { kind: 'nxm', n: 3, m: 2 };
  assert.equal(offerCost(3, 1, o), 2);
  assert.equal(offerCost(4, 1, o), 3);
  assert.deepEqual(buyWithOffer(2, 1, o), { packs: 3, cost: 2, saving: 1, extra: 1 });
  assert.deepEqual(buyWithOffer(1, 1, o), { packs: 1, cost: 1, saving: 0, extra: 0 });
  assert.deepEqual(buyWithOffer(5, 1, o), { packs: 6, cost: 4, saving: 2, extra: 1 });
  assert.equal(offerUnitPrice(3, o), 2);
});

test('2ª unidad al 50 % y 2x1; precio rebajado', () => {
  assert.equal(offerCost(2, 2, { kind: 'segunda', pct: 50 }), 3);
  assert.deepEqual(buyWithOffer(1, 2, { kind: 'segunda', pct: 50 }), { packs: 1, cost: 2, saving: 0, extra: 0 });
  assert.deepEqual(buyWithOffer(1, 2, { kind: 'segunda', pct: 100 }), { packs: 2, cost: 2, saving: 2, extra: 1 });
  assert.equal(offerCost(2, 2, { kind: 'precio', price: 1.5 }), 3);
  assert.equal(offerCost(2, 1, { kind: 'precio', price: 1.5 }), 2, 'una "rebaja" más cara no sube el precio');
  assert.equal(offerLabel({ kind: 'nxm', n: 3, m: 2 }), '3x2');
  assert.equal(offerLabel({ kind: 'segunda', pct: 50 }), '2ª al 50 %');
  assert.equal(offerLabel({ kind: 'segunda', pct: 100 }), '2x1');
  assert.equal(offerLabel({ kind: 'precio', price: 1.5 }, euros), `Rebajado a ${euros(1.5)}`);
});

test('el ticket y el coste por ración aplican la oferta vigente', () => {
  const base = ctx({ chainId: 'dia' });
  const p = resolvePrice(ING, base);
  const needs = new Map([[ING, p.packQty * 1.5]]); // 2 paquetes
  const without = priceNeeds(needs, base, new Set());
  const offers = [{ id: 'o1', chainId: 'dia', ingId: ING, kind: 'nxm', n: 3, m: 2, from: TODAY, until: '2099-12-31' }];
  const withOffer = priceNeeds(needs, { ...ctx({ chainId: 'dia' }), offers }, new Set());
  const line = withOffer.lines[0];
  assert.equal(line.packs, 3);
  assert.equal(line.extraPacks, 1);
  assert.equal(Math.round(line.ticketCost * 100), Math.round(without.lines[0].ticketCost * 100));
  assert.ok(line.saving > 0);
  assert.match(offerLineText(line, euros), /^Oferta 3x2 · 1 de más sin pagar más · ahorras/);
  // Otra cadena o fuera de fechas: no aplica.
  assert.equal(activeOffer(offers, 'lidl', ING, TODAY), null);
  assert.equal(activeOffer(offers, 'dia', ING, '2100-01-01'), null);
  const recipe = RECIPES.find((r) => r.ingredients.some((i) => i.id === ING));
  assert.ok(costPerServing(recipe, { ...ctx({ chainId: 'dia' }), offers }) < costPerServing(recipe, ctx({ chainId: 'dia' })));
  assert.ok(getBaseRecipe(recipe.id));
});

test('ADD_OFFER sustituye la de la misma cadena e ingrediente; DELETE_OFFER; deshacer', () => {
  const store = createStore(initialState());
  store.dispatch({ type: 'ADD_OFFER', offer: offer({ kind: 'nxm', n: 3, m: 2 }) });
  store.dispatch({ type: 'ADD_OFFER', offer: offer({ id: 'o2', kind: 'segunda', pct: 50 }) });
  assert.deepEqual(store.getState().offers.map((o) => o.id), ['o2']);
  store.dispatch({ type: 'ADD_OFFER', offer: offer({ id: 'o3', kind: 'nxm', n: 1, m: 1 }) });
  assert.equal(store.getState().offers.length, 1, 'inválida: no cambia');
  store.dispatch({ type: 'DELETE_OFFER', id: 'o2' });
  assert.deepEqual(store.getState().offers, []);
  store.undo();
  assert.equal(store.getState().offers.length, 1);
});

test('las ofertas se sanean al cargar (caducadas fuera) y viajan en la copia', () => {
  const raw = [offer({ kind: 'nxm', n: 3, m: 2 }), offer({ id: 'old', ingId: 'arroz', kind: 'nxm', n: 3, m: 2, until: '2026-01-01' }), { id: 'x', kind: 'nxm' }, 'mal'];
  assert.deepEqual(sanitizeOffers(raw, O).map((o) => o.id), ['o1']);
  const state = { ...initialState(), profile: normalizeProfile(BASE_PROFILE, CATALOG).profile, offers: sanitizeOffers(raw, O) };
  const LOAD = { normalizeProfile: (p) => normalizeProfile(p, CATALOG), defaultPantry: [], ingredientIds: INGREDIENT_IDS, recipeIds: RECIPES.map((r) => r.id) };
  const r = parseBackup(JSON.stringify(buildBackup(state, {}, { appVersion: '0.8.0', createdAt: TODAY })), (s) => loadState(s, LOAD));
  assert.equal(r.ok, true);
  assert.deepEqual(r.state.offers, state.offers);
});
