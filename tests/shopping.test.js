import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShoppingList, shoppingText, shoppingFile, parseShoppingFile, sanitizeShopping, cleanText, SHOPPING_LIMITS,
} from '../src/domain/shopping.js';
import { planNeeds, setRecipe, setCovers, emptyPlan } from '../src/domain/plan.js';
import { priceNeeds } from '../src/domain/pricing.js';
import { AISLES, getChain } from '../src/data/chains.js';
import { getIngredient } from '../src/data/ingredients.js';
import { getBaseRecipe, RECIPES } from '../src/data/recipes.js';
import { quantity } from '../src/ui/format.js';
import { ctx } from './helpers.js';

function listFor(plan, shopping = { checked: {}, custom: [] }, pantry = new Set()) {
  const priced = priceNeeds(planNeeds(plan, getBaseRecipe, 2), ctx(), pantry);
  return {
    priced,
    list: buildShoppingList({
      lines: priced.lines, aisleOrder: getChain('mercadona').aisles, aisles: AISLES, getIngredient, shopping, formatQty: quantity,
    }),
  };
}

// Dos recetas que comparten algún ingrediente.
function sharedPair() {
  for (const a of RECIPES) {
    for (const b of RECIPES) {
      if (a.id >= b.id) continue;
      const common = a.ingredients.find((x) => b.ingredients.some((y) => y.id === x.id));
      if (common) return { a, b, ingId: common.id };
    }
  }
  throw new Error('sin recetas con ingredientes comunes');
}

test('la lista suma ingredientes repetidos y redondea a paquetes enteros', () => {
  const { a, b, ingId } = sharedPair();
  let plan = setRecipe(emptyPlan('cena'), 'lun-cena', a.id);
  plan = setRecipe(plan, 'mar-cena', b.id);
  const { priced, list } = listFor(plan);
  const items = list.groups.flatMap((g) => g.items).filter((i) => i.key === `ing:${ingId}`);
  assert.equal(items.length, 1);
  const line = priced.lines.find((l) => l.ingId === ingId);
  assert.equal(items[0].detail, `${line.packs} × ${quantity(line.packQty, getIngredient(ingId).unit)}`);
  assert.equal(list.total, priced.ticket);
});

test('agrupa por pasillos en el orden de la cadena y aparta la despensa', () => {
  let plan = emptyPlan('cena');
  RECIPES.slice(0, 7).forEach((r, i) => { plan = setRecipe(plan, `${['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'][i]}-cena`, r.id); });
  const pantryId = RECIPES[0].ingredients[0].id;
  const { list } = listFor(plan, undefined, new Set([pantryId]));
  const order = getChain('mercadona').aisles;
  const idx = list.groups.map((g) => order.indexOf(g.aisle));
  assert.deepEqual(idx, [...idx].sort((x, y) => x - y));
  assert.ok(list.pantry.some((p) => p.key === `ing:${pantryId}`));
  assert.ok(!list.groups.some((g) => g.items.some((i) => i.key === `ing:${pantryId}`)));
});

test('raciones para varias comidas multiplican la compra', () => {
  const r = RECIPES[0];
  const one = listFor(setRecipe(emptyPlan('cena'), 'lun-cena', r.id)).priced;
  const three = listFor(setCovers(setRecipe(emptyPlan('cena'), 'lun-cena', r.id), 'lun-cena', 3)).priced;
  const id = r.ingredients[0].id;
  assert.equal(three.lines.find((l) => l.ingId === id).need, one.lines.find((l) => l.ingId === id).need * 3);
});

test('marcados, artículos propios y texto para compartir', () => {
  const plan = setRecipe(emptyPlan('cena'), 'lun-cena', RECIPES[0].id);
  const first = listFor(plan).list.groups[0].items[0];
  const shopping = { checked: { [first.key]: true }, custom: [{ id: 'c1', text: 'Papel de cocina', aisle: 'otros' }] };
  const { list } = listFor(plan, shopping);
  assert.equal(list.pendingCount, list.count - 1);
  assert.equal(list.groups.at(-1).name, 'Otros');
  const text = shoppingText(list, { title: 'Lista', aisles: AISLES });
  assert.ok(text.includes('- Papel de cocina'));
  assert.ok(!text.includes(`- ${first.name} (`), 'lo marcado no se comparte');
  assert.ok(text.includes('OTROS'));
});

test('el fichero exportado se vuelve a importar igual', () => {
  const plan = setRecipe(emptyPlan('cena'), 'lun-cena', RECIPES[1].id);
  const { list } = listFor(plan, { checked: {}, custom: [{ id: 'c1', text: 'Pan', aisle: 'panaderia' }] });
  const file = shoppingFile(list, { chain: 'Mercadona', createdAt: '2026-11-29' });
  const back = parseShoppingFile(JSON.stringify(file), AISLES);
  assert.equal(back.ok, true);
  assert.deepEqual(back.list.items, file.items);
  assert.deepEqual(back.list.checked, []);
});

test('importar rechaza ficheros raros', () => {
  const ok = { format: 'menu-semanal/shopping-list', version: 1, createdAt: '2026-11-29', chain: 'Dia', items: [{ aisle: 'carne', text: 'Pollo', detail: '1 kg' }] };
  const bad = (o) => parseShoppingFile(typeof o === 'string' ? o : JSON.stringify(o), AISLES).ok;
  assert.equal(bad(ok), true);
  assert.equal(bad('no json'), false);
  assert.equal(bad({ ...ok, format: 'otra-cosa' }), false);
  assert.equal(bad({ ...ok, version: 2 }), false);
  assert.equal(bad({ ...ok, createdAt: '2026-02-30' }), false);
  assert.equal(bad({ ...ok, items: [] }), false);
  assert.equal(bad({ ...ok, extra: 1 }), false);
  assert.equal(bad({ ...ok, items: [{ aisle: 'carne', text: 'x', html: '<b>' }] }), false);
  assert.equal(bad({ ...ok, items: [{ aisle: 'carne', text: 42 }] }), false);
  assert.equal(bad({ ...ok, items: [{ aisle: 'carne', text: '\u202e\u0000 ' }] }), false);
  assert.equal(bad({ ...ok, items: Array.from({ length: SHOPPING_LIMITS.items + 1 }, () => ok.items[0]) }), false);
  assert.equal(bad(' '.repeat(SHOPPING_LIMITS.fileBytes + 1)), false);
  assert.equal(bad('{"__proto__":{"x":1},"format":"menu-semanal/shopping-list"}'), false);
});

test('importar limpia textos y pasillos desconocidos', () => {
  const r = parseShoppingFile(JSON.stringify({
    format: 'menu-semanal/shopping-list', version: 1, createdAt: '2026-11-29',
    items: [{ aisle: 'nave-espacial', text: '  <img src=x onerror=alert(1)>\u202egnp.exe ', detail: 'a'.repeat(500) }],
  }), AISLES);
  assert.equal(r.ok, true);
  assert.equal(r.list.items[0].aisle, 'otros');
  assert.equal(r.list.items[0].text, '<img src=x onerror=alert(1)> gnp.exe'.slice(0, SHOPPING_LIMITS.text));
  assert.equal(r.list.items[0].detail.length, SHOPPING_LIMITS.detail);
  assert.equal(r.list.chain, '');
});

test('sanitizeShopping descarta claves y artículos no válidos', () => {
  const s = sanitizeShopping(JSON.parse('{"checked":{"ing:arroz":true,"__proto__":true,"x":true,"ing:pollo":"si"},"custom":[{"id":"a","text":"Pan","aisle":"panaderia"},{"id":"a","text":"Dup"},{"id":"B!","text":"x"},{"id":"c","text":"   "},{"id":"d","text":"Leche","aisle":"luna"}]}'), AISLES);
  assert.deepEqual(s.checked, { 'ing:arroz': true });
  assert.deepEqual(s.custom, [{ id: 'a', text: 'Pan', aisle: 'panaderia' }, { id: 'd', text: 'Leche', aisle: 'otros' }]);
  assert.equal(cleanText('a\nb\tc', 10), 'a b c');
});

test('la lista avisa de lo que la cadena elegida no suele tener', () => {
  const plan = setRecipe(emptyPlan('cena'), 'lun-cena', 'arroz-frito-kimchi');
  const priced = priceNeeds(planNeeds(plan, getBaseRecipe, 2), ctx(), new Set());
  const build = (chainId) => buildShoppingList({
    lines: priced.lines, aisleOrder: getChain('dia').aisles, aisles: AISLES, getIngredient, shopping: { checked: {}, custom: [] }, formatQty: quantity, chainId,
  }).groups.flatMap((g) => g.items);
  const kimchi = (chainId) => build(chainId).find((i) => i.key === 'ing:kimchi');
  assert.equal(kimchi('dia').scarce, true);
  assert.equal(kimchi('carrefour').scarce, false);
  assert.equal(kimchi(undefined).scarce, false);
  assert.equal(build('dia').find((i) => i.key === 'ing:huevo').scarce, false);
});
