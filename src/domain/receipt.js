// Lectura de tickets: del texto que devuelve el OCR a líneas de producto.
//
// Todo lo que entra aquí viene de una foto y puede estar mal leído o ser
// basura, así que se trata como texto no fiable:
//  - se limita el tamaño (caracteres, líneas, productos) y se quitan los
//    caracteres de control;
//  - los números se validan con rangos (precio, cantidad, peso, total);
//  - nada de esto se interpreta como HTML: la vista lo pinta con textContent.
//
// Formatos que entiende (los de Mercadona, Lidl, Dia, Carrefour y Eroski
// varían, así que el análisis es tolerante y el usuario revisa siempre):
//   1 PECHUGA POLLO            4,35       cantidad delante e importe
//   3 TOMATE TRITURADO  0,65   1,95       cantidad, precio unidad e importe
//   Leche entera          1,78 A          letra de IVA al final (Lidl)
//   2 x 0,89                              cantidad x precio en otra línea
//   PLATANO / 1,234 kg 1,99 €/kg  2,46    peso y precio por kilo
//   DTO 3X2 MUSLOS POLLO      -3,60       descuentos (importe negativo)

import { cleanText } from './shopping.js';
import { round2 } from './pricing.js';
import { isIsoDate } from './validate.js';
import { searchKey } from './user-recipes.js';

export const RECEIPT_LIMITS = Object.freeze({
  chars: 20000, lines: 400, lineChars: 120, items: 80, name: 60, maxPrice: 500, maxTotal: 5000, maxQty: 99, maxKg: 50,
});

const CHAIN_PATTERNS = [
  ['mercadona', /\bMERCADONA\b/],
  ['lidl', /\bLIDL\b/],
  ['carrefour', /\bCARREFOUR\b/],
  ['eroski', /\bEROSKI\b/],
  ['dia', /\bDIA\s*(RETAIL|%)|SUPERMERCADOS\s+DIA\b|\bDIA\.ES\b|^\s*DIA\s*$/m],
];

const TOTAL_RE = /^(TOTAL|IMPORTE\s+TOTAL|TOTAL\s+A\s+PAGAR|TOTAL\s+COMPRA|TOTAL\s+EUR|SUBTOTAL)\b/;
const SKIP_RE = /\b(IVA|I\.V\.A|BASE|CUOTA|TARJETA|EFECTIVO|CAMBIO|ENTREGADO|VISA|MASTERCARD|MAESTRO|NIF|N\.I\.F|CIF|C\.I\.F|TELEF|TELEFONO|TLF|FACTURA|OPERACION|OP:|AUT|AUTORIZ|APROBAD|CONTACTLESS|DEVOLUCION|PUNTOS|SALDO|CAJA|CAJERO|ATENDIDO|GRACIAS|HORARIO|DESCRIPCION|P\.\s*UNIT|IMPORTE|ARTICULOS|UNIDADES|COPIA|CLIENTE|PAGO|EUROS?)\b/;
const DISCOUNT_RE = /\b(DTO|DTO\.|DESC|DESCUENTO|DESCTO|AHORRO|PROMO|PROMOCION|OFERTA|REBAJA|CUPON|LIDL\s*PLUS|CLUB|BONIFICACION)\b/;
const MONEY_RE = /(-?)(\d{1,4})[.,](\d{2})(-?)(?![\d.,])/g;

/** Corrige confusiones típicas del OCR dentro de números (O→0, l→1, S→5…). */
function fixDigits(line) {
  return line.replace(/[\dOoIl|SB]{1,4}[.,][\dOoIl|SB]{2,3}\b/g, (tok) => {
    if (!/\d/.test(tok)) return tok;
    return tok.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
  });
}

/** Normaliza una línea del OCR: sin controles, guiones unificados, mayúsculas. */
export function normalizeLine(raw) {
  let s = cleanText(String(raw), RECEIPT_LIMITS.lineChars);
  s = s.replace(/[‒-―−]/g, '-').replace(/[“”"«»‘’'`´_~^]/g, ' ').replace(/\s*€\s*/g, ' € ');
  s = fixDigits(s);
  return s.replace(/\s+/g, ' ').trim();
}

function upper(s) {
  return searchKey(s).toUpperCase();
}

function toNumber(intPart, dec) {
  return Number(`${intPart}.${dec}`);
}

/** Importes de una línea, en orden. */
function amounts(line) {
  const out = [];
  for (const m of line.matchAll(MONEY_RE)) {
    const value = toNumber(m[2], m[3]);
    // "-3,60" o "3,60-": negativo solo si el guion va pegado al número.
    const before = line[m.index - 1];
    const neg = (m[1] === '-' && (m.index === 0 || before === ' ')) || m[4] === '-';
    out.push({ value: neg ? -value : value, index: m.index, end: m.index + m[0].length });
  }
  return out;
}

function parseDate(text, today) {
  for (const m of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const iso = `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    if (isIsoDate(iso) && iso >= '2000-01-01' && iso <= today) return iso;
  }
  return null;
}

function detectChain(text) {
  const head = upper(text.split('\n').slice(0, 15).join('\n'));
  const all = upper(text);
  for (const [id, re] of CHAIN_PATTERNS) if (re.test(head)) return id;
  for (const [id, re] of CHAIN_PATTERNS) if (id !== 'dia' && re.test(all)) return id;
  return null;
}

/** Oferta escrita en una línea de descuento: 3X2, 2X1, 2ª UD AL 50 %. */
export function detectOffer(line) {
  const u = upper(line);
  const nxm = /(?:^|[^\d,.])([2-9])\s*X\s*([1-8])(?![\d,.])/.exec(u);
  if (nxm && Number(nxm[1]) > Number(nxm[2])) return { kind: 'nxm', n: Number(nxm[1]), m: Number(nxm[2]) };
  const seg = /2\s*[ªºA]?\s*(?:UD|UDS|UNIDAD|UNID|U)\.?\s*(?:AL\s*)?(\d{1,3})\s*%/.exec(u);
  if (seg && Number(seg[1]) >= 1 && Number(seg[1]) <= 100) return { kind: 'segunda', pct: Number(seg[1]) };
  return null;
}

function cleanName(s) {
  const name = s
    .replace(/\b\d{1,4}[.,]\d{2,3}\b/g, ' ')
    .replace(/€|\bEUR\b|\/\s*KG\b/gi, ' ')
    .replace(/[^\p{L}\p{N}%.,/ -]/gu, ' ')
    .replace(/\s+[A-E*]$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleanText(name, RECEIPT_LIMITS.name);
}

function validPrice(v) {
  return Number.isFinite(v) && v > 0 && v <= RECEIPT_LIMITS.maxPrice;
}

function letters(s) {
  return (s.match(/\p{L}/gu) ?? []).length;
}

/** Comparte palabras (≥ 4 letras) con el nombre de un producto. */
function sharesWords(a, b) {
  const words = new Set(upper(b).split(/[^A-Z]+/).filter((w) => w.length >= 4));
  return upper(a).split(/[^A-Z]+/).some((w) => w.length >= 4 && words.has(w));
}

/**
 * Analiza el texto del OCR.
 * @returns {{chainId: string|null, date: string|null, total: number|null,
 *   items: object[], lineSum: number, text: string}}
 */
export function parseReceipt(rawText, { today }) {
  const text = String(rawText ?? '').slice(0, RECEIPT_LIMITS.chars);
  const lines = text.split(/\r?\n/).slice(0, RECEIPT_LIMITS.lines).map(normalizeLine).filter(Boolean);
  const items = [];
  let total = null;
  let pendingName = null; // línea solo con nombre (el precio viene en la siguiente)
  let pendingQty = null; // "2 x 0,89" antes del producto

  for (const line of lines) {
    const u = upper(line);
    const money = amounts(line);
    const last = money.at(-1);

    if (TOTAL_RE.test(u)) {
      if (last && last.value > 0 && last.value <= RECEIPT_LIMITS.maxTotal) total = round2(last.value);
      if (!/^SUBTOTAL/.test(u)) break;
      continue;
    }

    // Descuentos: importe negativo o palabra clave.
    if (last && (last.value < 0 || DISCOUNT_RE.test(u) || detectOffer(line))) {
      const amount = Math.abs(last.value);
      if (amount > 0 && amount <= RECEIPT_LIMITS.maxPrice && items.length > 0) {
        const target = [...items].reverse().find((it) => sharesWords(line, it.name)) ?? items.at(-1);
        target.discount = round2(target.discount + amount);
        target.offer ??= detectOffer(line);
        target.discountText ??= cleanText(line, RECEIPT_LIMITS.lineChars);
      }
      pendingName = null;
      continue;
    }

    // Peso: "1,234 kg 1,99 €/kg 2,46" (o "0,678 kg x 2,99 EUR/kg").
    const weight = /(\d{1,2}[.,]\d{3})\s*KGS?\b.*?(\d{1,3}[.,]\d{2})\s*(?:€|EUR)?\s*\/\s*KG/.exec(u);
    if (weight && last) {
      const kg = Number(weight[1].replace(',', '.'));
      const perKg = Number(weight[2].replace(',', '.'));
      const amount = last.value;
      const before = cleanName(line.slice(0, weight.index));
      const name = letters(before) >= 3 ? before : pendingName;
      const prev = items.at(-1);
      if (kg > 0 && kg <= RECEIPT_LIMITS.maxKg && validPrice(perKg) && validPrice(amount)) {
        if (!name && prev && prev.amount === null) {
          Object.assign(prev, { weightKg: kg, perKg, amount: round2(amount), unitPrice: round2(amount) });
        } else if (name) {
          items.push(newItem(line, name, 1, round2(amount), { weightKg: kg, perKg }));
        }
      }
      pendingName = null;
      continue;
    }

    // "2 x 0,89" sola en su línea.
    const qtyOnly = /^(\d{1,2})\s*[X*]\s*(\d{1,3}[.,]\d{2})(?:\s+(\d{1,4}[.,]\d{2}))?\s*[A-E]?$/.exec(u);
    if (qtyOnly) {
      const qty = Number(qtyOnly[1]);
      const unit = Number(qtyOnly[2].replace(',', '.'));
      const prev = items.at(-1);
      if (qty >= 1 && qty <= RECEIPT_LIMITS.maxQty && validPrice(unit)) {
        if (pendingName) {
          items.push(newItem(line, pendingName, qty, round2(qty * unit), { unitPrice: unit }));
        } else if (prev && Math.abs(prev.amount - qty * unit) < 0.02 && prev.qty === 1) {
          Object.assign(prev, { qty, unitPrice: unit });
        } else {
          pendingQty = { qty, unit };
        }
      }
      pendingName = null;
      continue;
    }

    if (SKIP_RE.test(u) && !(last && letters(line) >= 3 && !/\b(IVA|BASE|CUOTA|TARJETA|EFECTIVO|CAMBIO|ENTREGADO|VISA)\b/.test(u))) {
      pendingName = null;
      continue;
    }

    if (last && last.value > 0) {
      // Producto con importe al final.
      let head = line.slice(0, money[0].index);
      let qty = 1;
      let unitPrice = null;
      const lead = /^(\d{1,2})\s+(?=\p{L})/u.exec(head);
      if (lead) { qty = Number(lead[1]); head = head.slice(lead[0].length); }
      const inline = /(\d{1,2})\s*[xX*]\s*$/.exec(head);
      if (inline && money.length >= 2) { qty = Number(inline[1]); head = head.slice(0, inline.index); }
      if (money.length >= 2 && validPrice(money.at(-2).value)) unitPrice = money.at(-2).value;
      const name = cleanName(head);
      if (letters(name) < 3 || !validPrice(last.value) || qty < 1 || qty > RECEIPT_LIMITS.maxQty) { pendingName = null; continue; }
      if (pendingQty && Math.abs(pendingQty.qty * pendingQty.unit - last.value) < 0.02) {
        qty = pendingQty.qty;
        unitPrice = pendingQty.unit;
      }
      pendingQty = null;
      if (unitPrice === null || Math.abs(unitPrice * qty - last.value) > 0.05) unitPrice = round2(last.value / qty);
      items.push(newItem(line, name, qty, round2(last.value), { unitPrice }));
      pendingName = null;
    } else if (!last && letters(line) >= 3) {
      // Solo nombre: el peso o la cantidad vienen en la línea siguiente.
      const name = cleanName(line.replace(/^\d{1,2}\s+(?=\p{L})/u, ''));
      pendingName = letters(name) >= 3 ? name : null;
      if (pendingName && /^\d{1,2}\s+\p{L}/u.test(line)) {
        // Mercadona: "1 PLATANO" y debajo el peso.
        items.push(newItem(line, pendingName, Number(/^\d{1,2}/.exec(line)[0]), null, {}));
        pendingName = null;
      }
    }
    if (items.length >= RECEIPT_LIMITS.items) break;
  }

  const kept = items.filter((it) => it.amount !== null);
  const lineSum = round2(kept.reduce((s, it) => s + it.amount - it.discount, 0));
  return {
    chainId: detectChain(text),
    date: parseDate(text, today),
    total: total ?? (lineSum > 0 && lineSum <= RECEIPT_LIMITS.maxTotal ? lineSum : null),
    items: kept.map((it, i) => ({ ...it, id: i })),
    lineSum,
    text: lines.join('\n'),
  };
}

function newItem(line, name, qty, amount, extra) {
  return {
    text: cleanText(line, RECEIPT_LIMITS.lineChars),
    name,
    qty,
    amount,
    unitPrice: extra.unitPrice ?? (amount !== null ? round2(amount / qty) : null),
    weightKg: extra.weightKg ?? null,
    perKg: extra.perKg ?? null,
    discount: 0,
    offer: null,
    discountText: null,
  };
}

// --- Emparejado con el catálogo -------------------------------------------

const STOP = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'en', 'con', 'al', 'y', 'para', 'a', 'sin', 'por', 'bote', 'lata', 'pack', 'bandeja', 'bdja', 'kg', 'gr', 'g', 'ml', 'l', 'ud', 'uds', 'u', 'hacendado', 'deliplus', 'milbona', 'carrefour', 'eroski', 'dia', 'bosque', 'verde']);
const ALIASES = Object.freeze({ hvos: 'huevos', pll: 'pollo', tom: 'tomate', trit: 'triturado', pech: 'pechuga', esp: 'espinacas', zanah: 'zanahoria', champ: 'champinon', ac: 'aceite', oliv: 'oliva', jam: 'jamon' });

function tokens(s) {
  return searchKey(s).replace(/ñ/g, 'n').split(/[^a-z]+/).filter((t) => t.length >= 2 && !STOP.has(t)).map((t) => ALIASES[t] ?? t);
}

/** 1 si coinciden; 0,9 si una es abreviatura de la otra; 0 si no. */
function tokenScore(r, c) {
  if (r === c) return 1;
  if (r.length >= 3 && c.startsWith(r)) return 0.9; // abreviatura del ticket: "PECH" → pechuga
  if (c.length >= 3 && r.startsWith(c) && r.length - c.length <= 2) return 0.9; // plurales
  return 0;
}

/**
 * Ingrediente del catálogo que mejor encaja con el nombre de una línea.
 * @returns {{ingId: string|null, score: number}}
 */
export function matchIngredient(name, ingredients) {
  const rt = tokens(name);
  if (rt.length === 0) return { ingId: null, score: 0 };
  let best = { ingId: null, score: 0, len: 0 };
  for (const ing of ingredients) {
    for (const phrase of [ing.name, ...ing.kw]) {
      const pt = tokens(phrase);
      if (pt.length === 0) continue;
      let phraseHits = 0;
      const used = new Set();
      for (const p of pt) {
        let top = 0;
        let at = -1;
        rt.forEach((r, i) => { const s = tokenScore(r, p); if (s > top) { top = s; at = i; } });
        phraseHits += top;
        if (at >= 0) used.add(at);
      }
      const score = 0.7 * (phraseHits / pt.length) + 0.3 * (used.size / rt.length);
      if (score > best.score + 1e-9 || (Math.abs(score - best.score) < 1e-9 && pt.length > best.len)) best = { ingId: ing.id, score, len: pt.length };
    }
  }
  return best.score >= 0.6 ? { ingId: best.ingId, score: round2(best.score) } : { ingId: null, score: round2(best.score) };
}

/**
 * Precio de paquete que se guarda como "tuyo" a partir de una línea.
 * - Por peso (ingrediente en g): el paquete es lo que pesaste.
 * - Por unidades: el precio por unidad del ticket, con el tamaño de paquete
 *   que la app ya usa para ese ingrediente.
 * @returns {{price: number, packQty: number} | null}
 */
export function priceFromLine(item, ing, currentPackQty) {
  if (!ing) return null;
  if (item.weightKg && ing.unit === 'g') {
    const packQty = Math.round(item.weightKg * 1000);
    return validPrice(item.amount) && packQty > 0 ? { price: round2(item.amount), packQty } : null;
  }
  if (item.weightKg) return null; // a peso, pero en la app va por unidades: no se puede convertir
  const price = item.unitPrice;
  if (!validPrice(price) || !(currentPackQty > 0)) return null;
  return { price: round2(price), packQty: currentPackQty };
}
