// Gasto real: lo que de verdad pagas en el súper, semana a semana.
//
// Cada apunte: { id, date: 'AAAA-MM-DD', amount, chainId, note }. Se agrupa por
// semana (de lunes a domingo) para compararlo con el presupuesto semanal.

import { isPlainObject, isIsoDate } from './validate.js';
import { cleanText } from './shopping.js';
import { round2 } from './pricing.js';

export const SPEND_LIMITS = Object.freeze({ entries: 1000, maxAmount: 5000, note: 80, weeks: 12 });

const ID_RE = /^[a-z0-9-]{1,40}$/;

/** Lunes de la semana de una fecha ISO. */
export function weekStart(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7; // 0 = lunes
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Valida un apunte.
 * @returns {{ok: true, entry: object} | {ok: false, errors: string[]}}
 */
export function validateSpend(input, { chainIds, today }) {
  if (!isPlainObject(input)) return { ok: false, errors: ['Apunte no válido.'] };
  const errors = [];
  if (typeof input.id !== 'string' || !ID_RE.test(input.id)) errors.push('Identificador no válido.');
  const amount = typeof input.amount === 'number' ? input.amount : Number(String(input.amount ?? '').replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0 || amount > SPEND_LIMITS.maxAmount) errors.push(`El importe debe estar entre 0,01 y ${SPEND_LIMITS.maxAmount} €.`);
  if (typeof input.date !== 'string' || !isIsoDate(input.date)) errors.push('Fecha no válida.');
  else if (input.date > addDays(today, 1)) errors.push('La fecha no puede ser futura.');
  else if (input.date < '2000-01-01') errors.push('Fecha demasiado antigua.');
  const chainId = chainIds.includes(input.chainId) ? input.chainId : null;
  if (!chainId) errors.push('Elige el supermercado.');
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, entry: { id: input.id, date: input.date, amount: round2(amount), chainId, note: cleanText(input.note ?? '', SPEND_LIMITS.note) } };
}

export function sanitizeSpend(raw, o) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const e of raw.slice(-SPEND_LIMITS.entries)) {
    const v = validateSpend(e, o);
    if (v.ok && !seen.has(v.entry.id)) {
      seen.add(v.entry.id);
      out.push(v.entry);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Resumen de las últimas semanas (incluida la actual, aunque no tenga gasto).
 * @returns {{weeks: {start: string, total: number, count: number}[], avg: number, savedTotal: number, thisWeek: object}}
 */
export function spendSummary(entries, { today, weekly, weeks = SPEND_LIMITS.weeks }) {
  const current = weekStart(today);
  const starts = Array.from({ length: weeks }, (_, i) => addDays(current, -7 * (weeks - 1 - i)));
  const byWeek = new Map(starts.map((s) => [s, { start: s, total: 0, count: 0 }]));
  for (const e of entries) {
    const w = byWeek.get(weekStart(e.date));
    if (w) { w.total = round2(w.total + e.amount); w.count += 1; }
  }
  const list = [...byWeek.values()];
  // Media y ahorro: solo semanas cerradas con algún apunte.
  const closed = list.filter((w) => w.start !== current && w.count > 0);
  const avg = closed.length > 0 ? round2(closed.reduce((s, w) => s + w.total, 0) / closed.length) : 0;
  const savedTotal = round2(closed.reduce((s, w) => s + (weekly - w.total), 0));
  return { weeks: list, avg, savedTotal, closedWeeks: closed.length, thisWeek: byWeek.get(current) };
}
