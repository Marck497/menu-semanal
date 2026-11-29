// Ofertas temporales por ingrediente y cadena.
//
// state.offers = [{ id, chainId, ingId, kind, from, until, n?, m?, pct?, price? }]
//   kind 'nxm'     : te llevas n y pagas m (3x2 → n 3, m 2)
//   kind 'segunda' : la 2ª unidad con pct % de descuento (2ª al 50 % → pct 50)
//   kind 'precio'  : precio rebajado del paquete (price, en €)
// from y until son fechas ISO; until incluida. Una oferta por cadena e
// ingrediente: añadir otra la sustituye. Las caducadas se quitan al cargar.
//
// El ticket redondea hacia arriba cuando la unidad de más sale gratis (con un
// 3x2 y 2 paquetes necesarios, compras 3: pagas lo mismo y te sobra uno), y el
// coste por ración usa el precio medio con la oferta, así que el generador y
// el orden por coste de las recetas la aprovechan.

import { isPlainObject, isIsoDate } from './validate.js';

export const OFFER_KINDS = Object.freeze({ nxm: 'Lleva N, paga M', segunda: '2ª unidad con descuento', precio: 'Precio rebajado' });
export const MAX_OFFERS = 200;
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

/** Valida una oferta (de la UI, del escáner o de una copia). */
export function validateOffer(input, { chainIds, ingredientIds, today }) {
  if (!isPlainObject(input)) return { ok: false, error: 'Oferta no válida.' };
  const { id, chainId, ingId, kind } = input;
  if (typeof id !== 'string' || !ID_RE.test(id)) return { ok: false, error: 'Identificador no válido.' };
  if (!chainIds.includes(chainId)) return { ok: false, error: 'Elige el supermercado.' };
  if (!ingredientIds.has(ingId)) return { ok: false, error: 'Elige el ingrediente.' };
  const until = typeof input.until === 'string' ? input.until : '';
  if (!isIsoDate(until)) return { ok: false, error: 'Pon hasta qué día dura la oferta.' };
  if (until < today) return { ok: false, error: 'Esa oferta ya ha terminado.' };
  const from = input.from === undefined || input.from === null || input.from === '' ? today : input.from;
  if (typeof from !== 'string' || !isIsoDate(from) || from > until) return { ok: false, error: 'Revisa las fechas de la oferta.' };
  const base = { id, chainId, ingId, kind, from, until };
  if (kind === 'nxm') {
    const n = Number(input.n);
    const m = Number(input.m);
    if (!Number.isInteger(n) || !Number.isInteger(m) || n < 2 || n > 10 || m < 1 || m >= n) return { ok: false, error: 'Revisa la promoción: por ejemplo 3x2 (llevas 3, pagas 2).' };
    return { ok: true, offer: { ...base, n, m } };
  }
  if (kind === 'segunda') {
    const pct = Number(input.pct);
    if (!Number.isInteger(pct) || pct < 1 || pct > 100) return { ok: false, error: 'El descuento de la 2ª unidad va de 1 a 100 %.' };
    return { ok: true, offer: { ...base, pct } };
  }
  if (kind === 'precio') {
    const price = Math.round(Number(input.price) * 100) / 100;
    if (!(price > 0 && price <= 500)) return { ok: false, error: 'Pon el precio rebajado (hasta 500 €).' };
    return { ok: true, offer: { ...base, price } };
  }
  return { ok: false, error: 'Elige el tipo de oferta.' };
}

export function sanitizeOffers(raw, o) {
  if (!Array.isArray(raw)) return [];
  const out = new Map();
  for (const item of raw.slice(0, MAX_OFFERS * 2)) {
    const v = validateOffer(item, o);
    if (v.ok) out.set(`${v.offer.chainId}|${v.offer.ingId}`, v.offer);
  }
  return [...out.values()].slice(-MAX_OFFERS);
}

export function isActive(offer, today) {
  return offer.from <= today && today <= offer.until;
}

/** Oferta vigente hoy de un ingrediente en una cadena, o null. */
export function activeOffer(offers, chainId, ingId, today) {
  if (!offers) return null;
  for (const o of offers) if (o.chainId === chainId && o.ingId === ingId && isActive(o, today)) return o;
  return null;
}

/** Lo que pagas por `packs` paquetes a `price` con la oferta. */
export function offerCost(packs, price, offer) {
  if (!offer || packs <= 0) return packs * price;
  if (offer.kind === 'nxm') return (Math.floor(packs / offer.n) * offer.m + (packs % offer.n)) * price;
  if (offer.kind === 'segunda') return packs * price - Math.floor(packs / 2) * price * (offer.pct / 100);
  if (offer.kind === 'precio') return packs * Math.min(price, offer.price);
  return packs * price;
}

/** Precio medio por paquete con la oferta, comprando para aprovecharla. */
export function offerUnitPrice(price, offer) {
  if (!offer) return price;
  if (offer.kind === 'nxm') return (price * offer.m) / offer.n;
  if (offer.kind === 'segunda') return price * (1 - offer.pct / 200);
  if (offer.kind === 'precio') return Math.min(price, offer.price);
  return price;
}

/**
 * Paquetes a comprar: los necesarios, o más si los de más salen gratis
 * (p. ej. 3x2 con 2 necesarios → 3).
 * @returns {{packs: number, cost: number, saving: number, extra: number}}
 */
export function buyWithOffer(neededPacks, price, offer) {
  let packs = neededPacks;
  let cost = offerCost(packs, price, offer);
  if (offer && neededPacks > 0) {
    for (let more = packs + 1; more <= packs + (offer.n ?? 2); more += 1) {
      const c = offerCost(more, price, offer);
      if (c <= cost + 1e-9) { packs = more; cost = c; }
    }
  }
  return { packs, cost, saving: packs * price - cost, extra: packs - neededPacks };
}

/** "3x2", "2ª al 50 %", "Rebajado a 1,99 €" (sin el precio formateado). */
export function offerLabel(offer, euros) {
  if (offer.kind === 'nxm') return `${offer.n}x${offer.m}`;
  if (offer.kind === 'segunda') return offer.pct === 100 ? '2x1' : `2ª al ${offer.pct} %`;
  return `Rebajado a ${euros(offer.price)}`;
}

/** Texto para una línea del ticket con oferta: "3x2 · 1 de regalo · ahorras 1,20 €". */
export function offerLineText(line, euros) {
  if (!line.offer) return '';
  const parts = [`Oferta ${offerLabel(line.offer, euros)}`];
  if (line.extraPacks > 0) parts.push(`${line.extraPacks} de más sin pagar más`);
  if (line.saving > 0) parts.push(`ahorras ${euros(line.saving)}`);
  return parts.join(' · ');
}
