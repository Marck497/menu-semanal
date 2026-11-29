import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { preparePack, moduleSource } from '../tools/import-price-pack.mjs';
import { rawPack, entry } from './helpers.js';

const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
const KEYS = { k1: Buffer.from(await webcrypto.subtle.exportKey('raw', kp.publicKey)).toString('base64') };
const NOW = new Date('2026-11-29T12:00:00Z');

async function envelope(packObj) {
  const payload = JSON.stringify(packObj);
  const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, new TextEncoder().encode(payload))).toString('base64');
  return { payload, sig, keyId: 'k1' };
}

const PACK = rawPack({ dia: { mad: { lentejas: entry(1.4, 1000) }, cac: { lentejas: entry(1.4, 1000, { zoneFrom: 'mad' }) } } });

test('acepta un pack firmado, válido y más reciente', async () => {
  const env = await envelope(PACK);
  const r = await preparePack(JSON.stringify(env), { keys: KEYS, current: null, now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.unchanged, false);
  assert.equal(r.pack.count, 2);
  // El módulo generado exporta exactamente el sobre.
  const mod = await import(`data:text/javascript,${encodeURIComponent(r.source)}`);
  assert.deepEqual({ ...mod.default }, env);
});

test('mismo pack: sin cambios; pack más viejo: rechazado', async () => {
  const current = await envelope(PACK);
  const same = await preparePack(JSON.stringify(current), { keys: KEYS, current, now: NOW });
  assert.deepEqual(same, { ok: true, unchanged: true });
  const older = await envelope({ ...PACK, id: 'viejo', generatedAt: '2026-11-01T06:00:00Z' });
  const r = await preparePack(JSON.stringify(older), { keys: KEYS, current, now: NOW });
  assert.equal(r.ok, false);
});

test('rechaza firma mala, clave desconocida, avisos y fechas futuras', async () => {
  const env = await envelope(PACK);
  const tampered = { ...env, payload: env.payload.replace('1.4', '0.1') };
  assert.equal((await preparePack(JSON.stringify(tampered), { keys: KEYS, current: null, now: NOW })).ok, false);
  assert.equal((await preparePack(JSON.stringify(env), { keys: {}, current: null, now: NOW })).ok, false);
  const withWarning = await envelope(rawPack({ dia: { mad: { lentejas: entry(1.4, 1000), noexiste: entry(1, 1) } } }));
  assert.equal((await preparePack(JSON.stringify(withWarning), { keys: KEYS, current: null, now: NOW })).ok, false);
  const future = await envelope({ ...PACK, generatedAt: '2027-01-01T00:00:00Z' });
  assert.equal((await preparePack(JSON.stringify(future), { keys: KEYS, current: null, now: NOW })).ok, false);
  assert.equal((await preparePack('no json', { keys: KEYS, current: null, now: NOW })).ok, false);
});

test('el módulo generado escapa caracteres peligrosos', () => {
  const src = moduleSource({ payload: '</script>\u2028x', sig: 'AA==', keyId: 'k1' });
  assert.ok(!src.includes('</script>'));
  assert.ok(!src.includes('\u2028'));
});
