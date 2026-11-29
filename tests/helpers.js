import { CHAINS, CHAIN_IDS, getChain } from '../src/data/chains.js';
import { ZONE_IDS } from '../src/data/zones.js';
import { INGREDIENT_IDS, getIngredient } from '../src/data/ingredients.js';
import { APPLIANCES, RECIPE_TYPES } from '../src/data/recipes.js';
import { createPriceContext } from '../src/domain/pricing.js';
import { validatePricePack } from '../src/domain/validate.js';

export const CATALOG = {
  chainIds: CHAIN_IDS,
  zoneIds: ZONE_IDS,
  ingredientIds: INGREDIENT_IDS,
  applianceIds: Object.keys(APPLIANCES),
  typeIds: Object.keys(RECIPE_TYPES),
  getIngredient,
};

export const TODAY = '2026-11-29';

export function entry(price, qty, extra = {}) {
  return { price, pack: { qty, unit: extra.unit ?? 'g' }, kind: 'real', source: 'test', regular: true, observedAt: '2026-11-27', ...extra };
}

/** Pack mínimo válido. chains: { chainId: { zoneId: { ingId: entry } } } */
export function rawPack(chains, extra = {}) {
  const out = {};
  for (const [c, zones] of Object.entries(chains)) {
    out[c] = { zones: {} };
    for (const [z, items] of Object.entries(zones)) out[c].zones[z] = { items };
  }
  return {
    format: 'menu-semanal/prices',
    version: 1,
    id: 'test-pack',
    generatedAt: '2026-11-28T06:00:00Z',
    currency: 'EUR',
    source: { summary: 'test', license: 'ODbL-1.0' },
    zones: ['mad', 'cac', 'bad'],
    chains: out,
    ...extra,
  };
}

export function pack(chains) {
  const r = validatePricePack(rawPack(chains), CATALOG);
  if (!r.ok) throw new Error(r.error);
  return r.pack;
}

export function ctx({ chainId = 'mercadona', zoneId = 'mad', pack: p = null, overrides = {}, today = TODAY } = {}) {
  return createPriceContext({
    chain: getChain(chainId), zoneId, chains: CHAINS, zoneIds: ZONE_IDS, pack: p, overrides, today, getIngredient,
  });
}

export const BASE_PROFILE = Object.freeze({
  budget: 60,
  budgetMode: 'weekly',
  chainId: 'mercadona',
  zoneId: 'mad',
  people: 1,
  meals: 'cena',
  diet: 'omnivora',
  glutenFree: false,
  appliances: ['placa', 'horno', 'microondas'],
  avoid: [],
  preferredTypes: [],
  saveFirst: false,
});
