import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReceipt, matchIngredient, detectOffer, priceFromLine, normalizeLine, RECEIPT_LIMITS } from '../src/domain/receipt.js';
import { INGREDIENTS, getIngredient } from '../src/data/ingredients.js';

const today = '2026-11-29';

// Texto tal cual lo devolvió el OCR (con su ruido) para un ticket de prueba.
const MERCADONA = `MERCADONA, S.A. A-46103834
C/ MAYOR 12, 10001 CACERES
TELEFONO: 927000000
29/11/2026 18:42 OP: 123456
FACTURA SIMPLIFICADA: 2345-011-123456
Descripción          P. Unit Importe
1 PECHUGA POLLO              4,35
3 TOMATE TRITURADO “0,65 — 1,95
1 LECHE ENTERA               0,89
1 PLATANO
1,234 kg 1,99 €/kg        2,46
2 MUSLOS POLLO       3,60 7,20
DTO 3X2 MUSLOS POLLO        -3,60
1 ARROZ REDONDO              1,35
TOTAL (€)                   14,60
TARJETA BANCARIA            14,60
IVA BASE IMPONIBLE CUOTA
4% 10,10           0,40`;

test('Mercadona: cabecera, líneas, peso, descuento y total', () => {
  const r = parseReceipt(MERCADONA, { today });
  assert.equal(r.chainId, 'mercadona');
  assert.equal(r.date, '2026-11-29');
  assert.equal(r.total, 14.6);
  assert.deepEqual(r.items.map((i) => [i.name, i.qty, i.amount, i.unitPrice]), [
    ['PECHUGA POLLO', 1, 4.35, 4.35],
    ['TOMATE TRITURADO', 3, 1.95, 0.65],
    ['LECHE ENTERA', 1, 0.89, 0.89],
    ['PLATANO', 1, 2.46, 2.46],
    ['MUSLOS POLLO', 2, 7.2, 3.6],
    ['ARROZ REDONDO', 1, 1.35, 1.35],
  ]);
  const platano = r.items[3];
  assert.equal(platano.weightKg, 1.234);
  assert.equal(platano.perKg, 1.99);
  const muslos = r.items[4];
  assert.equal(muslos.discount, 3.6);
  assert.deepEqual(muslos.offer, { kind: 'nxm', n: 3, m: 2 });
  assert.equal(r.lineSum, 14.6);
});

test('Lidl: letra de IVA, "2 x precio" en otra línea y cupón', () => {
  const text = `LIDL SUPERMERCADOS S.A.U.
EUR
Pechuga pollo         4,49 A
Leche entera          1,78 A
2 x 0,89
Platanos
0,678 kg x 2,99 EUR/kg  2,03 A
Descuento Lidl Plus  -0,50
Total                 7,80
28.11.26`;
  const r = parseReceipt(text, { today });
  assert.equal(r.chainId, 'lidl');
  assert.equal(r.date, '2026-11-28');
  assert.equal(r.total, 7.8);
  assert.deepEqual(r.items.map((i) => [i.name, i.qty, i.amount]), [
    ['Pechuga pollo', 1, 4.49], ['Leche entera', 2, 1.78], ['Platanos', 1, 2.03],
  ]);
  assert.equal(r.items[1].unitPrice, 0.89);
  assert.equal(r.items[2].discount, 0.5);
  assert.equal(r.items[2].offer, null);
});

test('Dia y Carrefour: cantidad x precio en la misma línea y 2ª unidad', () => {
  const text = `SUPERMERCADOS DIA S.A.
POLLO ENTERO 2 x 3,95 7,90
2A UD AL 50% POLLO -1,98
HUEVOS L 12 UDS 2,60
TOTAL A PAGAR 8,52`;
  const r = parseReceipt(text, { today });
  assert.equal(r.chainId, 'dia');
  assert.equal(r.items[0].qty, 2);
  assert.equal(r.items[0].unitPrice, 3.95);
  assert.deepEqual(r.items[0].offer, { kind: 'segunda', pct: 50 });
  assert.equal(r.items[1].name, 'HUEVOS L 12 UDS');
  assert.equal(r.total, 8.52);
  assert.equal(parseReceipt('CARREFOUR EXPRESS\nTOMATE 1,20', { today }).chainId, 'carrefour');
  assert.equal(parseReceipt('EROSKI CITY\nTOMATE 1,20', { today }).chainId, 'eroski');
});

test('ofertas: 3x2, 2x1 y 2ª unidad; nunca "3 x 0,65"', () => {
  assert.deepEqual(detectOffer('DTO 2X1 YOGUR'), { kind: 'nxm', n: 2, m: 1 });
  assert.deepEqual(detectOffer('PROMO 2ª UNIDAD 70%'), { kind: 'segunda', pct: 70 });
  assert.equal(detectOffer('3 x 0,65'), null);
  assert.equal(detectOffer('1X3 RARO'), null);
});

test('sin total: usa la suma de líneas; fechas futuras o absurdas no valen', () => {
  const r = parseReceipt('TOMATE 1,20\nCEBOLLA 0,80\n01/01/2031', { today });
  assert.equal(r.total, 2);
  assert.equal(r.date, null);
  assert.equal(parseReceipt('31/02/2026', { today }).date, null);
});

test('OCR: arregla O/l/S en números y ignora guiones sueltos', () => {
  assert.equal(normalizeLine('PAN 0,6O'), 'PAN 0,60');
  assert.equal(normalizeLine('CEBOLLA l,2S'), 'CEBOLLA 1,25');
  const r = parseReceipt('ZANAHORIA — 1,10', { today });
  assert.equal(r.items[0].amount, 1.1);
});

test('entrada hostil: límites, controles y HTML como texto', () => {
  const evil = `<img src=x onerror=alert(1)> 1,00\n\u0000\u202eTOMATE\u0007 2,00\n${'A'.repeat(5000)} 3,00`;
  const r = parseReceipt(evil, { today });
  for (const it of r.items) {
    assert.ok(it.name.length <= RECEIPT_LIMITS.name);
    assert.ok(it.text.length <= RECEIPT_LIMITS.lineChars);
    assert.ok(!/[\u0000-\u001f\u202e]/.test(it.name + it.text));
    assert.ok(!/[<>=]/.test(it.name));
  }
  const many = Array.from({ length: 5000 }, (_, i) => `PRODUCTO ${i} 1,00`).join('\n');
  assert.ok(parseReceipt(many, { today }).items.length <= RECEIPT_LIMITS.items);
  assert.ok(parseReceipt('x'.repeat(1e6), { today }).text.length <= RECEIPT_LIMITS.chars);
  assert.deepEqual(parseReceipt(null, { today }).items, []);
  assert.equal(parseReceipt('CAVIAR 999,99', { today }).items.length, 0);
  assert.equal(parseReceipt('TOTAL 99999,00', { today }).total, null);
});

test('emparejado con el catálogo', () => {
  const m = (s) => matchIngredient(s, INGREDIENTS).ingId;
  assert.equal(m('PECHUGA POLLO'), 'pollo-pechuga');
  assert.equal(m('MUSLOS POLLO'), 'pollo-muslos');
  assert.equal(m('TOMATE TRITURADO'), 'tomate-triturado');
  assert.equal(m('TOM. TRIT. HACENDADO'), 'tomate-triturado');
  assert.equal(m('ARROZ REDONDO'), 'arroz');
  assert.equal(m('PLATANO'), 'platano');
  assert.equal(m('Platanos'), 'platano');
  assert.equal(m('HUEVOS L 12 UDS'), 'huevo');
  assert.equal(m('CHAMPIÑON LAMINADO'), 'champinon');
  assert.equal(m('PANCETA TACOS'), 'bacon');
  assert.equal(m('LECHE ENTERA'), null);
  assert.equal(m('BOLSA'), null);
  assert.equal(m(''), null);
});

test('precio que se guarda: por peso usa lo pesado; por unidad, el paquete actual', () => {
  const platano = { weightKg: 1.234, amount: 2.46, unitPrice: 2.46 };
  assert.deepEqual(priceFromLine(platano, getIngredient('patata'), 3000), { price: 2.46, packQty: 1234 });
  assert.equal(priceFromLine(platano, getIngredient('platano'), 6), null); // a peso pero va por unidades
  assert.deepEqual(priceFromLine({ unitPrice: 0.65 }, getIngredient('tomate-triturado'), 400), { price: 0.65, packQty: 400 });
  assert.equal(priceFromLine({ unitPrice: 0 }, getIngredient('arroz'), 1000), null);
  assert.equal(priceFromLine({ unitPrice: 1 }, null, 1000), null);
});
