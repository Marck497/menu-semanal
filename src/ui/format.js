// Formato de números para mostrar (español de España).

const EUR = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const NUM1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const NUM2 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const PCT = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 0 });

export const euros = (x) => EUR.format(x);
export const percent = (x) => PCT.format(x);

export function quantity(qty, unit) {
  if (unit === 'ud') return `${NUM2.format(qty)} ud`;
  if (qty >= 1000) return `${NUM1.format(qty / 1000)} ${unit === 'g' ? 'kg' : 'l'}`;
  return `${Math.round(qty)} ${unit}`;
}

export function parseDecimal(value) {
  return Number(String(value).trim().replace(',', '.'));
}

export function dateEs(iso) {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

const MONEY2 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "+1,00 €/kg (+100 %)" o "−0,25 €/l (−10 %)". */
export function priceChange(change, label) {
  const sign = change.delta > 0 ? '+' : '−';
  return `${sign}${MONEY2.format(Math.abs(change.delta))}${label ? ` ${label}` : ''} (${sign}${NUM1.format(Math.abs(change.pct))} %)`;
}

/** "1,25 €/kg" */
export function unitPriceText(u, label) {
  return `${MONEY2.format(u)} ${label}`;
}
