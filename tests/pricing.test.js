import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePrice, priceNeeds, weeklyBudget, costPerServing, packAgeDays, daysBetween } from '../src/domain/pricing.js';
import { getBaseRecipe } from '../src/data/recipes.js';
import { ctx, pack, entry, TODAY } from './helpers.js';

test('presupuesto mensual se reparte por semanas (× 12 / 52)', () => {
  assert.equal(weeklyBudget({ budget: 52, budgetMode: 'weekly' }), 52);
  assert.equal(weeklyBudget({ budget: 260, budgetMode: 'monthly' }), 60);
  assert.equal(weeklyBudget(null), 0);
});

test('sin pack: estimado = referencia × índice de la cadena', () => {
  const p = resolvePrice('arroz', ctx({ chainId: 'eroski' }));
  assert.equal(p.origin, 'estimado');
  assert.equal(p.price, 1.44); // 1,35 × 1,07
  assert.equal(p.packQty, 1000);
});

test('orden de resolución: manual > real > otra zona > índice > estimado', () => {
  const pk = pack({
    mercadona: {
      mad: { arroz: entry(1.1, 1000), lentejas: entry(1.5, 1000) },
      cac: { patata: entry(3.5, 3000, { zoneFrom: 'mad' }) },
    },
    lidl: { cac: { cebolla: entry(2.0, 2000) }, mad: { tomate: entry(2.0, 1000, { kind: 'indice' }) } },
    carrefour: { cac: { zanahoria: entry(1.0, 1000, { kind: 'indice' }) } },
  });
  const overrides = { mercadona: { arroz: { price: 0.99, at: '2026-11-20' } } };

  const m = ctx({ pack: pk, overrides });
  assert.equal(resolvePrice('arroz', m).origin, 'manual');
  assert.equal(resolvePrice('arroz', m).price, 0.99);
  assert.equal(resolvePrice('lentejas', m).origin, 'real');

  // En Cáceres: lentejas solo hay real en Madrid → otra zona
  const c = ctx({ pack: pk, zoneId: 'cac' });
  assert.equal(resolvePrice('lentejas', c).origin, 'otra-zona');
  assert.equal(resolvePrice('lentejas', c).price, 1.5);
  // patata declarada con zoneFrom
  assert.equal(resolvePrice('patata', c).origin, 'otra-zona');
  // cebolla: real de Lidl en Cáceres corregido por índices (1,00 / 0,97)
  const ceb = resolvePrice('cebolla', c);
  assert.equal(ceb.origin, 'indice');
  assert.equal(ceb.price, 2.06);
  // zanahoria: entrada de índice de otra cadena no se usa para derivar (no es real)
  assert.equal(resolvePrice('zanahoria', c).origin, 'estimado');

  // Entrada de índice propia de la cadena
  const l = ctx({ pack: pk, chainId: 'lidl' });
  assert.equal(resolvePrice('tomate', l).origin, 'indice');
  assert.equal(resolvePrice('tomate', l).price, 2.0);
});

test('precios reales antiguos se usan pero se marcan', () => {
  const pk = pack({ mercadona: { mad: { arroz: entry(1.1, 1000, { observedAt: '2026-08-01' }) } } });
  const p = resolvePrice('arroz', ctx({ pack: pk }));
  assert.equal(p.origin, 'real');
  assert.equal(p.stale, true);
});

test('ticket: paquetes enteros, despensa excluida; lo comido: proporcional', () => {
  const needs = new Map([['arroz', 1500], ['aceite-oliva', 100]]);
  const r = priceNeeds(needs, ctx(), new Set(['aceite-oliva']));
  const arroz = r.lines.find((l) => l.ingId === 'arroz');
  assert.equal(arroz.packs, 2);
  assert.equal(arroz.ticketCost, 2.7);
  const aceite = r.lines.find((l) => l.ingId === 'aceite-oliva');
  assert.equal(aceite.inPantry, true);
  assert.equal(aceite.ticketCost, 0);
  assert.equal(r.ticket, 2.7);
  assert.equal(r.eaten, Math.round((1.5 * 1.35 + 0.1 * 6) * 100) / 100);
});

test('paquete exacto no redondea hacia arriba por error de coma flotante', () => {
  const r = priceNeeds(new Map([['huevo', 0.1 * 3 * 40]]), ctx(), new Set());
  assert.equal(r.lines[0].packs, 1);
});

test('porcentaje del ticket con precios reales recientes', () => {
  const pk = pack({ mercadona: { mad: { arroz: entry(2, 1000) } } });
  const r = priceNeeds(new Map([['arroz', 500], ['lentejas', 500]]), ctx({ pack: pk }), new Set());
  // arroz real 2 €, lentejas estimadas 1,80 €
  assert.equal(r.ticket, 3.8);
  assert.ok(Math.abs(r.realShare - 2 / 3.8) < 1e-9);
});

test('coste por ración de una receta', () => {
  const c = costPerServing(getBaseRecipe('tortilla-patatas'), ctx());
  // 2 huevos + 200 g patata + 50 g cebolla + 30 ml aceite
  const expected = (2 / 12) * 2.6 + (200 / 3000) * 3.9 + (50 / 2000) * 2.5 + (30 / 1000) * 6;
  assert.ok(Math.abs(c - expected) < 1e-9);
});

test('edad del pack y diferencia de días', () => {
  assert.equal(daysBetween('2026-11-01', '2026-11-29'), 28);
  assert.equal(packAgeDays({ generatedAt: '2026-11-28T06:00:00Z' }, TODAY), 1);
  assert.equal(packAgeDays(null, TODAY), null);
});

test('ingrediente que no suele estar en la cadena: precio medio en España, sin índice', () => {
  // Kimchi en Lidl (índice 0,97): se compra en otro sitio.
  const l = resolvePrice('kimchi', ctx({ chainId: 'lidl' }));
  assert.equal(l.origin, 'media');
  assert.equal(l.price, 3.5);
  // En Carrefour sí suele estar: estimado con su índice.
  assert.equal(resolvePrice('kimchi', ctx({ chainId: 'carrefour' })).origin, 'estimado');
  // Un precio real de esa misma cadena manda (la tienda lo tiene).
  const pk = pack({ lidl: { mad: { kimchi: entry(2.99, 300) } }, mercadona: { mad: { kimchi: entry(2.5, 300) } } });
  assert.equal(resolvePrice('kimchi', ctx({ chainId: 'lidl', pack: pk })).origin, 'real');
  // Uno de otra cadena no se traslada con índices.
  assert.equal(resolvePrice('kimchi', ctx({ chainId: 'lidl', zoneId: 'cac', pack: pack({ mercadona: { cac: { kimchi: entry(2.5, 300) } } }) })).origin, 'media');
  // Y el precio manual sigue por encima de todo.
  assert.equal(resolvePrice('kimchi', ctx({ chainId: 'lidl', overrides: { lidl: { kimchi: { price: 4, at: '2026-11-20' } } } })).origin, 'manual');
});
