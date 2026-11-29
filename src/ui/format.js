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
