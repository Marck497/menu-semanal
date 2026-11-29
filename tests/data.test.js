import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INGREDIENTS, getIngredient } from '../src/data/ingredients.js';
import { RECIPES, APPLIANCES, RECIPE_TYPES } from '../src/data/recipes.js';
import { CHAINS, AISLES } from '../src/data/chains.js';
import { ZONES } from '../src/data/zones.js';

test('ingredientes: ids únicos y campos válidos', () => {
  const ids = new Set();
  for (const i of INGREDIENTS) {
    assert.ok(!ids.has(i.id), `id repetido ${i.id}`);
    ids.add(i.id);
    assert.match(i.id, /^[a-z0-9-]+$/);
    assert.ok(Object.hasOwn(AISLES, i.aisle), `${i.id}: pasillo ${i.aisle}`);
    assert.ok(['g', 'ml', 'ud'].includes(i.unit), `${i.id}: unidad`);
    assert.ok(i.pack > 0 && i.price > 0, `${i.id}: paquete y precio`);
    assert.equal(i.n.length, 4, `${i.id}: macros`);
    for (const v of i.n) assert.ok(Number.isFinite(v) && v >= 0);
    for (const f of i.flags) assert.ok(['meat', 'fish', 'dairy', 'egg', 'gluten'].includes(f), `${i.id}: flag ${f}`);
    assert.ok(i.kw.length > 0);
    for (const c of i.notIn) assert.ok(CHAINS.some((ch) => ch.id === c), `${i.id}: cadena ${c}`);
  }
});

test('recetas: 104, ids únicos, ingredientes conocidos y cantidades positivas', () => {
  assert.equal(RECIPES.length, 104);
  const ids = new Set();
  for (const r of RECIPES) {
    assert.ok(!ids.has(r.id), `id repetido ${r.id}`);
    ids.add(r.id);
    assert.ok(Object.hasOwn(RECIPE_TYPES, r.type), `${r.id}: tipo ${r.type}`);
    assert.ok(r.time > 0 && r.time <= 240);
    assert.ok(r.steps.length >= 2, `${r.id}: pasos`);
    assert.ok(r.ingredients.length >= 2, `${r.id}: ingredientes`);
    const seen = new Set();
    for (const { id, qty } of r.ingredients) {
      assert.ok(getIngredient(id), `${r.id}: ingrediente desconocido ${id}`);
      assert.ok(!seen.has(id), `${r.id}: ingrediente repetido ${id}`);
      seen.add(id);
      assert.ok(qty > 0, `${r.id}: cantidad de ${id}`);
    }
    for (const group of r.needs) {
      assert.ok(group.length > 0);
      for (const a of group) assert.ok(Object.hasOwn(APPLIANCES, a), `${r.id}: electrodoméstico ${a}`);
    }
  }
});

test('hay recetas para dietas vegetariana y vegana', () => {
  const ok = (excl) => RECIPES.filter((r) => r.ingredients.every(({ id }) => !getIngredient(id).flags.some((f) => excl.includes(f))));
  assert.ok(ok(['meat', 'fish']).length >= 10);
  assert.ok(ok(['meat', 'fish', 'dairy', 'egg']).length >= 7);
});

test('cadenas: cinco, con índice y todos los pasillos ordenados', () => {
  assert.deepEqual(CHAINS.map((c) => c.id), ['mercadona', 'lidl', 'dia', 'carrefour', 'eroski']);
  for (const c of CHAINS) {
    assert.ok(c.index > 0.5 && c.index < 2);
    assert.deepEqual([...c.aisles].sort(), Object.keys(AISLES).sort(), `${c.id}: pasillos`);
  }
  assert.deepEqual(ZONES.map((z) => z.id), ['mad', 'cac', 'bad']);
});

test('recetas asiáticas: al menos 20, con su cocina marcada y salsas asiáticas en uso', () => {
  const asian = RECIPES.filter((r) => r.cuisine === 'asiatica');
  assert.ok(asian.length >= 20);
  const used = new Set(asian.flatMap((r) => r.ingredients.map((i) => i.id)));
  for (const id of ['salsa-ostras', 'gochujang', 'aceite-sesamo', 'jengibre', 'kimchi', 'pasta-curry-rojo', 'fideos-arroz', 'noodles']) {
    assert.ok(used.has(id), `sin receta con ${id}`);
  }
  // Ningún ingrediente del catálogo queda sin usar.
  const all = new Set(RECIPES.flatMap((r) => r.ingredients.map((i) => i.id)));
  for (const i of INGREDIENTS) assert.ok(all.has(i.id), `${i.id} sin usar`);
});
