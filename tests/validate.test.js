import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { validatePricePack, parsePricePack, verifyEnvelope, priceKey, isIsoDate, LIMITS } from '../src/domain/validate.js';
import { CATALOG, rawPack, entry } from './helpers.js';

test('acepta un pack válido y normaliza sus entradas', () => {
  const r = validatePricePack(rawPack({ mercadona: { mad: { lentejas: entry(1.35, 1000) } } }), CATALOG);
  assert.equal(r.ok, true);
  assert.equal(r.pack.count, 1);
  const e = r.pack.entries.get(priceKey('mercadona', 'mad', 'lentejas'));
  assert.deepEqual({ ...e }, { price: 1.35, packQty: 1000, kind: 'real', source: 'test', observedAt: '2026-11-27', zoneFrom: null });
  assert.deepEqual(r.warnings, []);
});

test('rechaza estructura no válida', () => {
  for (const bad of [null, [], 'x', { ...rawPack({}), format: 'otro' }, { ...rawPack({}), version: 2 },
    { ...rawPack({}), currency: 'USD' }, { ...rawPack({}), id: '../x y' }, { ...rawPack({}), generatedAt: 'ayer' },
    { ...rawPack({}), chains: [] }]) {
    assert.equal(validatePricePack(bad, CATALOG).ok, false);
  }
});

test('descarta entradas sueltas no válidas con aviso, sin rechazar el pack', () => {
  const r = validatePricePack(rawPack({
    mercadona: {
      mad: {
        lentejas: entry(0, 1000), // precio fuera de rango
        arroz: entry(1.2, 1000, { regular: false }), // oferta
        huevo: entry(2.6, 12), // unidad g en un ingrediente en ud
        patata: entry(3.9, 3000, { zoneFrom: 'mad' }), // zoneFrom = su propia zona
        cebolla: entry(2.5, 2000, { observedAt: '2026-02-30' }), // fecha imposible
        tomate: entry(Number.NaN, 1000),
        zanahoria: entry(1.1, 1000, { kind: 'raro' }),
        noexiste: entry(1, 1),
        pimenton: entry(1.2, 75),
      },
      xx: { arroz: entry(1, 1000) },
    },
    hipercor: { mad: { arroz: entry(1, 1000) } },
  }), CATALOG);
  assert.equal(r.ok, true);
  assert.equal(r.pack.count, 1);
  assert.ok(r.pack.entries.has(priceKey('mercadona', 'mad', 'pimenton')));
  assert.equal(r.warnings.length, 10);
});

test('ignora claves peligrosas (__proto__) y no contamina prototipos', () => {
  const text = '{"format":"menu-semanal/prices","version":1,"id":"p","generatedAt":"2026-11-28T06:00:00Z","currency":"EUR",'
    + '"chains":{"__proto__":{"polluted":true},"mercadona":{"zones":{"mad":{"items":{"__proto__":{"x":1},"arroz":{"price":1.3,"pack":{"qty":1000,"unit":"g"},"kind":"real","regular":true,"observedAt":"2026-11-27"}}}}}}}';
  const r = parsePricePack(text, CATALOG);
  assert.equal(r.ok, true);
  assert.equal(r.pack.count, 1);
  assert.equal({}.polluted, undefined);
});

test('rechaza packs demasiado grandes o que no son JSON', () => {
  assert.equal(parsePricePack('x'.repeat(LIMITS.packBytes + 1), CATALOG).ok, false);
  assert.equal(parsePricePack('{no json', CATALOG).ok, false);
  assert.equal(parsePricePack(42, CATALOG).ok, false);
});

test('source: solo copia campos conocidos y URLs https', () => {
  const r = validatePricePack(rawPack({}, { source: { summary: 's', url: 'javascript:alert(1)', extra: 'x' } }), CATALOG);
  assert.deepEqual({ ...r.pack.source }, { summary: 's' });
  const r2 = validatePricePack(rawPack({}, { source: { url: 'https://example.org/datos' } }), CATALOG);
  assert.equal(r2.pack.source.url, 'https://example.org/datos');
});

test('isIsoDate', () => {
  assert.equal(isIsoDate('2026-11-29'), true);
  assert.equal(isIsoDate('2026-13-01'), false);
  assert.equal(isIsoDate('29/11/2026'), false);
});

async function keypair() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const raw = Buffer.from(await webcrypto.subtle.exportKey('raw', kp.publicKey)).toString('base64');
  return { kp, raw };
}

async function sign(kp, text) {
  const sig = await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, new TextEncoder().encode(text));
  return Buffer.from(sig).toString('base64');
}

test('verifica sobres firmados con Ed25519', async () => {
  const { kp, raw } = await keypair();
  const payload = JSON.stringify(rawPack({}));
  const env = { payload, sig: await sign(kp, payload), keyId: 'k1' };
  const ok = await verifyEnvelope(env, { k1: raw }, webcrypto.subtle);
  assert.equal(ok.ok, true);
  assert.equal(ok.payload, payload);

  const tampered = await verifyEnvelope({ ...env, payload: payload.replace('test-pack', 'evil-pack') }, { k1: raw }, webcrypto.subtle);
  assert.equal(tampered.ok, false);

  const unknown = await verifyEnvelope({ ...env, keyId: 'k2' }, { k1: raw }, webcrypto.subtle);
  assert.equal(unknown.ok, false);

  const { raw: other } = await keypair();
  const wrongKey = await verifyEnvelope(env, { k1: other }, webcrypto.subtle);
  assert.equal(wrongKey.ok, false);

  const proto = await verifyEnvelope({ ...env, keyId: 'constructor' }, { k1: raw }, webcrypto.subtle);
  assert.equal(proto.ok, false);

  assert.equal((await verifyEnvelope({ ...env, sig: 'no base64!' }, { k1: raw }, webcrypto.subtle)).ok, false);
  assert.equal((await verifyEnvelope(null, { k1: raw }, webcrypto.subtle)).ok, false);
});
