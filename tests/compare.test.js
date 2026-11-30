import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareChains } from '../src/domain/compare.js';
import { planNeeds } from '../src/domain/plan.js';
import { generatePlan } from '../src/domain/generator.js';
import { priceNeeds } from '../src/domain/pricing.js';
import { RECIPES, getBaseRecipe } from '../src/data/recipes.js';
import { CHAINS } from '../src/data/chains.js';
import { getIngredient } from '../src/data/ingredients.js';
import { ctx, BASE_PROFILE, TODAY } from './helpers.js';

const pantry = new Set(['aceite-oliva']);

function weekNeeds() {
  const r = generatePlan({ recipes: RECIPES, profile: { ...BASE_PROFILE, budget: 200 }, priceCtx: ctx({ chainId: 'dia' }), pantry, getIngredient, seed: 3, attempts: 50 });
  return planNeeds(r.plan, getBaseRecipe, 2);
}

test('compara las 5 cadenas con el mismo ticket que la semana', () => {
  const needs = weekNeeds();
  const cmp = compareChains({ needs, chains: CHAINS, makeCtx: (chainId) => ctx({ chainId }), pantry, getIngredient, currentId: 'dia' });
  assert.equal(cmp.rows.length, CHAINS.length);
  for (let i = 1; i < cmp.rows.length; i += 1) assert.ok(cmp.rows[i - 1].ticket <= cmp.rows[i].ticket);
  const dia = cmp.rows.find((r) => r.chainId === 'dia');
  assert.equal(dia.ticket, priceNeeds(needs, ctx({ chainId: 'dia' }), pantry).ticket);
  assert.equal(dia.diff, 0);
  assert.equal(cmp.cheapest, cmp.rows[0].chainId);
  assert.ok(cmp.split.total <= cmp.rows[0].ticket + 0.01, 'repartir nunca sale más caro que la más barata');
});

test('las ofertas de una cadena bajan su ticket en la comparación', () => {
  const needs = weekNeeds();
  const [ingId] = [...needs.keys()].filter((id) => id !== 'aceite-oliva');
  const offers = [{ id: 'o', chainId: 'lidl', ingId, kind: 'precio', price: 0.01, from: TODAY, until: '2099-12-31' }];
  const base = compareChains({ needs, chains: CHAINS, makeCtx: (chainId) => ctx({ chainId }), pantry, getIngredient, currentId: 'dia' });
  const off = compareChains({ needs, chains: CHAINS, makeCtx: (chainId) => ({ ...ctx({ chainId }), offers }), pantry, getIngredient, currentId: 'dia' });
  const t = (c) => c.rows.find((r) => r.chainId === 'lidl');
  assert.ok(t(off).ticket < t(base).ticket);
  assert.equal(t(off).offers, 1);
});
