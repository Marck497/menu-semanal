// Comparar cuánto costaría la lista de la semana en cada cadena.
//
// Usa las mismas necesidades (recetas × personas, menos la despensa) y la
// misma resolución de precios que el ticket: tus precios, reales, índice…,
// con las ofertas de cada cadena. También calcula la compra repartida: cada
// ingrediente donde sale más barato.

import { priceNeeds, round2 } from './pricing.js';

/**
 * @param {object} o
 * @param {Map<string, number>} o.needs
 * @param {readonly {id: string, name: string}[]} o.chains
 * @param {(chainId: string) => object} o.makeCtx   contexto de precios de esa cadena
 * @param {Set<string>} o.pantry
 * @param {(id: string) => any} o.getIngredient
 * @param {string} o.currentId
 */
export function compareChains({ needs, chains, makeCtx, pantry, getIngredient, currentId }) {
  const rows = chains.map((chain) => {
    const priced = priceNeeds(needs, makeCtx(chain.id), pantry);
    const bought = priced.lines.filter((l) => !l.inPantry);
    return {
      chainId: chain.id,
      name: chain.name,
      ticket: priced.ticket,
      realShare: priced.realShare,
      scarce: bought.filter((l) => getIngredient(l.ingId)?.notIn.includes(chain.id)).length,
      offers: bought.filter((l) => l.offer).length,
      lines: new Map(bought.map((l) => [l.ingId, l.ticketCost])),
    };
  });
  const current = rows.find((r) => r.chainId === currentId) ?? rows[0];
  const sorted = [...rows].sort((a, b) => a.ticket - b.ticket || a.name.localeCompare(b.name, 'es'));

  // Compra repartida: cada ingrediente en la cadena más barata (de las que lo tienen).
  const split = new Map();
  for (const r of rows) {
    for (const [ingId, cost] of r.lines) {
      if (getIngredient(ingId)?.notIn.includes(r.chainId)) continue; // no suele tenerlo
      const best = split.get(ingId);
      if (!best || cost < best.cost) split.set(ingId, { chainId: r.chainId, cost });
    }
  }
  // Lo que ninguna cadena suele tener: al precio de la tuya.
  const currentLines = rows.find((r) => r.chainId === currentId)?.lines ?? new Map();
  for (const [ingId, cost] of currentLines) if (!split.has(ingId)) split.set(ingId, { chainId: currentId, cost });
  const splitTotal = round2([...split.values()].reduce((s, x) => s + x.cost, 0));
  const splitChains = new Set([...split.values()].map((x) => x.chainId));

  return {
    rows: sorted.map(({ lines, ...r }) => ({ ...r, diff: round2(r.ticket - current.ticket) })),
    cheapest: sorted[0].chainId,
    split: { total: splitTotal, chains: splitChains.size, saving: round2(current.ticket - splitTotal) },
  };
}
