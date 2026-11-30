// Resolución de precios, ticket y coste por raciones.
//
// Orden de fiabilidad de un precio (de más a menos):
//   1. manual     el precio que el usuario ha editado
//   2. real       precio real del pack para su cadena y su zona
//   3. otra-zona  precio real de su cadena en otra zona
//   4. indice     entrada de índice del pack, o precio real de otra cadena
//                 corregido por la relación entre índices
//   5. media      el ingrediente no suele estar en esa cadena (notIn): se
//                 compra en otro sitio, así que se usa el precio medio
//                 aproximado en España, sin el índice de la cadena
//   6. estimado   precio de referencia por índice de cadena

import { priceKey } from './validate.js';
import { activeOffer, buyWithOffer, offerUnitPrice } from './offers.js';

export const FRESH_DAYS = 60; // más viejo: se usa pero se marca "antiguo"
export const REAL_SHARE_DAYS = 30; // para la cifra "% del ticket con precios reales"
export const STALE_PACK_DAYS = 14; // pack más viejo: aviso de que la actualización ha fallado

export const ORIGIN_LABELS = Object.freeze({
  manual: 'Tu precio',
  real: 'Real',
  'otra-zona': 'Real de otra zona',
  indice: 'Índice',
  media: 'Media España',
  estimado: 'Estimado',
});

const DAY_MS = 86400000;

export function daysBetween(isoA, isoB) {
  return Math.floor((Date.parse(`${isoB.slice(0, 10)}T00:00:00Z`) - Date.parse(`${isoA.slice(0, 10)}T00:00:00Z`)) / DAY_MS);
}

export function todayIso(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

/** Presupuesto semanal: si es mensual, semanal = mensual × 12 / 52. */
export function weeklyBudget(profile) {
  if (!profile) return 0;
  return profile.budgetMode === 'monthly' ? (profile.budget * 12) / 52 : profile.budget;
}

/** Días desde que se generó el pack, o null si no hay pack. */
export function packAgeDays(pack, today) {
  if (!pack) return null;
  return daysBetween(pack.generatedAt, today);
}

/**
 * @param {object} o
 * @param {{id: string, index: number}} o.chain
 * @param {string} o.zoneId
 * @param {readonly {id: string, index: number}[]} o.chains
 * @param {readonly string[]} o.zoneIds
 * @param {object|null} o.pack   pack validado (ver validatePricePack)
 * @param {object} o.overrides  { [chainId]: { [ingId]: { price, packQty, at } } }
 * @param {string} o.today      fecha ISO
 * @param {readonly object[]} [o.offers]  ofertas (ver offers.js)
 * @param {Map<string, number>|null} [o.stock]  lo que hay en la nevera (ver fridge.js)
 * @param {(id: string) => any} o.getIngredient
 */
export function createPriceContext({ chain, zoneId, chains, zoneIds, pack, overrides, today, getIngredient, offers = [], stock = null }) {
  return { chain, zoneId, chains, zoneIds, pack, overrides: overrides ?? {}, today, getIngredient, offers, stock, cache: new Map() };
}

function freshness(observedAt, today) {
  const age = daysBetween(observedAt, today);
  return { age, stale: age > FRESH_DAYS };
}

function packEntry(ctx, chainId, zoneId, ingId) {
  return ctx.pack?.entries.get(priceKey(chainId, zoneId, ingId)) ?? null;
}

function isReal(e) {
  return e && (e.kind === 'real' || e.kind === 'manual');
}

/**
 * Precio resuelto de un ingrediente en la cadena y zona del contexto.
 * @returns {{price: number, packQty: number, origin: string, observedAt: string|null, stale: boolean, age: number|null}}
 */
export function resolvePrice(ingId, ctx) {
  const cached = ctx.cache.get(ingId);
  if (cached) return cached;
  const result = resolveUncached(ingId, ctx);
  ctx.cache.set(ingId, result);
  return result;
}

function resolveUncached(ingId, ctx) {
  const ing = ctx.getIngredient(ingId);
  if (!ing) throw new Error(`Ingrediente desconocido: ${ingId}`);
  const chainId = ctx.chain.id;

  // 1. Manual
  const ov = ctx.overrides?.[chainId]?.[ingId];
  if (ov && Number.isFinite(ov.price) && ov.price > 0) {
    return {
      price: ov.price,
      packQty: Number.isFinite(ov.packQty) && ov.packQty > 0 ? ov.packQty : ing.pack,
      origin: 'manual',
      observedAt: ov.at ?? null,
      stale: false,
      age: ov.at ? daysBetween(ov.at, ctx.today) : null,
    };
  }

  if (ctx.pack) {
    // 2. Real de su zona
    const own = packEntry(ctx, chainId, ctx.zoneId, ingId);
    if (isReal(own) && !own.zoneFrom) {
      return { price: own.price, packQty: own.packQty, origin: 'real', observedAt: own.observedAt, ...freshness(own.observedAt, ctx.today) };
    }

    // 3. Real de otra zona (declarado con zoneFrom o tomado de otra zona de la misma cadena)
    if (isReal(own) && own.zoneFrom) {
      return { price: own.price, packQty: own.packQty, origin: 'otra-zona', observedAt: own.observedAt, ...freshness(own.observedAt, ctx.today) };
    }
    const otherZone = freshest(
      ctx.zoneIds.filter((z) => z !== ctx.zoneId).map((z) => packEntry(ctx, chainId, z, ingId)).filter((e) => isReal(e) && !e.zoneFrom),
    );
    if (otherZone) {
      return { price: otherZone.price, packQty: otherZone.packQty, origin: 'otra-zona', observedAt: otherZone.observedAt, ...freshness(otherZone.observedAt, ctx.today) };
    }

    // Si no suele estar en esta cadena, su índice no aplica (paso 5).
    if (ing.notIn.includes(chainId)) return spainAverage(ing);

    // 4. Índice: entrada de índice del pack…
    if (own && own.kind === 'indice') {
      return { price: own.price, packQty: own.packQty, origin: 'indice', observedAt: own.observedAt, ...freshness(own.observedAt, ctx.today) };
    }
    // …o precio real de otra cadena corregido por índices (misma zona primero)
    for (const zones of [[ctx.zoneId], ctx.zoneIds.filter((z) => z !== ctx.zoneId)]) {
      for (const other of ctx.chains) {
        if (other.id === chainId) continue;
        const e = freshest(zones.map((z) => packEntry(ctx, other.id, z, ingId)).filter((x) => isReal(x) && !x.zoneFrom));
        if (e) {
          return {
            price: round2(e.price * (ctx.chain.index / other.index)),
            packQty: e.packQty,
            origin: 'indice',
            observedAt: e.observedAt,
            ...freshness(e.observedAt, ctx.today),
          };
        }
      }
    }
  }

  if (ing.notIn.includes(chainId)) return spainAverage(ing);

  // 6. Estimado
  return { price: round2(ing.price * ctx.chain.index), packQty: ing.pack, origin: 'estimado', observedAt: null, stale: false, age: null };
}

function spainAverage(ing) {
  return { price: ing.price, packQty: ing.pack, origin: 'media', observedAt: null, stale: false, age: null };
}

function freshest(entries) {
  let best = null;
  for (const e of entries) if (!best || e.observedAt > best.observedAt) best = e;
  return best;
}

export function round2(x) {
  return Math.round(x * 100) / 100;
}

/**
 * Coste de los ingredientes necesarios.
 * @param {Map<string, number>} needs  ingId -> cantidad en unidad base
 * @param {object} ctx  contexto de precios
 * @param {Set<string>} pantry  ingredientes que el usuario siempre tiene
 * @returns {{lines: object[], ticket: number, eaten: number, realShare: number}}
 */
export function priceNeeds(needs, ctx, pantry) {
  const lines = [];
  let ticket = 0;
  let eaten = 0;
  let realTicket = 0;
  for (const [ingId, need] of needs) {
    if (!(need > 0)) continue;
    const p = resolvePrice(ingId, ctx);
    // Lo de la nevera se descuenta; si cubre todo, no se compra (como la despensa).
    const inStock = ctx.stock?.get(ingId) ?? 0;
    const toBuy = Math.max(0, need - inStock);
    const inFridge = inStock > 0 && toBuy <= 1e-9;
    const inPantry = pantry.has(ingId) || inFridge;
    const needed = Math.ceil(toBuy / p.packQty - 1e-9);
    const offer = inPantry ? null : activeOffer(ctx.offers, ctx.chain.id, ingId, ctx.today);
    // Con oferta se compra para aprovecharla (3x2 y 2 necesarios → 3).
    const buy = buyWithOffer(needed, p.price, offer);
    const packs = inPantry ? 0 : buy.packs;
    const ticketCost = inPantry ? 0 : buy.cost;
    const eatenCost = (need / p.packQty) * (buy.packs > 0 ? buy.cost / buy.packs : p.price);
    ticket += ticketCost;
    eaten += eatenCost;
    if (countsAsReal(p)) realTicket += ticketCost;
    lines.push({
      ingId, need, packs, inPantry, inFridge, fromFridge: Math.min(need, inStock), ticketCost, eatenCost, ...p,
      offer, saving: inPantry ? 0 : round2(buy.saving), extraPacks: inPantry ? 0 : buy.extra,
    });
  }
  return {
    lines,
    ticket: round2(ticket),
    eaten: round2(eaten),
    realShare: ticket > 0 ? realTicket / ticket : 0,
  };
}

function countsAsReal(p) {
  if (p.origin === 'manual') return true;
  return p.origin === 'real' && p.age !== null && p.age <= REAL_SHARE_DAYS;
}

/** Coste de una ración de una receta (lo que se come, no paquetes enteros). */
export function costPerServing(recipe, ctx) {
  let total = 0;
  for (const { id, qty } of recipe.ingredients) {
    const p = resolvePrice(id, ctx);
    total += (qty / p.packQty) * offerUnitPrice(p.price, activeOffer(ctx.offers, ctx.chain.id, id, ctx.today));
  }
  return total;
}
