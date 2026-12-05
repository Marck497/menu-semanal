import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkEnvelope, acceptNewer, newestEnvelope, parseEnvelopeText, compareVersions } from '../src/domain/price-sync.js';
import { isNative, fetchPackText, fetchLatestVersion } from '../src/native/android.js';
import { androidIndex, buildSite } from '../tools/build-site.mjs';
import { scanHtml } from '../tools/check-security.mjs';
import { rawPack, entry, CATALOG } from './helpers.js';

const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
const KEYS = { k1: Buffer.from(await webcrypto.subtle.exportKey('raw', kp.publicKey)).toString('base64') };
const NOW = new Date('2026-11-29T12:00:00Z');
const OPTS = { keys: KEYS, catalog: CATALOG, now: NOW };

async function envelope(packObj) {
  const payload = JSON.stringify(packObj);
  const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, new TextEncoder().encode(payload))).toString('base64');
  return { payload, sig, keyId: 'k1' };
}

const ITEMS = { dia: { mad: { lentejas: entry(1.4, 1000) } } };
const OLD = rawPack(ITEMS, { id: 'viejo', generatedAt: '2026-11-20T06:00:00Z' });
const NEW = rawPack(ITEMS, { id: 'nuevo', generatedAt: '2026-11-28T06:00:00Z' });

test('acepta solo un pack firmado, sin avisos y más reciente que el actual', async () => {
  const oldEnv = await envelope(OLD);
  const newEnv = await envelope(NEW);
  const current = (await checkEnvelope(oldEnv, OPTS)).pack;

  const r = await acceptNewer({ ...newEnv, extra: 'x' }, current, OPTS);
  assert.equal(r.ok, true);
  assert.equal(r.pack.id, 'nuevo');
  assert.deepEqual(Object.keys(r.envelope).sort(), ['keyId', 'payload', 'sig']); // solo se guarda el sobre

  const same = await acceptNewer(oldEnv, current, OPTS);
  assert.equal(same.ok, false);
  assert.equal(same.unchanged, true);
  assert.equal((await acceptNewer(oldEnv, r.pack, OPTS)).ok, false); // no se vuelve atrás
});

test('rechaza firma mala, clave desconocida, avisos y fecha futura', async () => {
  const env = await envelope(NEW);
  assert.equal((await acceptNewer({ ...env, payload: env.payload.replace('1.4', '0.1') }, null, OPTS)).ok, false);
  assert.equal((await acceptNewer(env, null, { ...OPTS, keys: {} })).ok, false);
  const warn = await envelope(rawPack({ dia: { mad: { lentejas: entry(1.4, 1000), noexiste: entry(1, 1) } } }));
  assert.equal((await acceptNewer(warn, null, OPTS)).ok, false);
  const future = await envelope(rawPack(ITEMS, { generatedAt: '2027-01-01T00:00:00Z' }));
  assert.equal((await acceptNewer(future, null, OPTS)).ok, false);
});

test('al arrancar usa el más reciente entre el de la app y el guardado', async () => {
  const oldEnv = await envelope(OLD);
  const newEnv = await envelope(NEW);
  assert.equal((await newestEnvelope([oldEnv, newEnv], OPTS)).pack.id, 'nuevo');
  assert.equal((await newestEnvelope([newEnv, oldEnv], OPTS)).pack.id, 'nuevo');
  // Un guardado manipulado se ignora y queda el de la app.
  assert.equal((await newestEnvelope([oldEnv, { ...newEnv, sig: oldEnv.sig }], OPTS)).pack.id, 'viejo');
  assert.equal(await newestEnvelope([null, undefined], OPTS), null);
  assert.equal((await newestEnvelope([{ payload: 'x' }], OPTS)).ok, false);
});

test('lee el sobre con límite de tamaño', () => {
  assert.equal(parseEnvelopeText('{"a":1}').ok, true);
  assert.equal(parseEnvelopeText('[]').ok, false);
  assert.equal(parseEnvelopeText('no').ok, false);
  assert.equal(parseEnvelopeText('x'.repeat(5 * 1024 * 1024)).ok, false);
});

test('compara versiones', () => {
  assert.ok(compareVersions('0.16.0', '0.15.9') > 0);
  assert.ok(compareVersions('1.0.0', '0.99.99') > 0);
  assert.equal(compareVersions('0.15.0', '0.15.0'), 0);
  assert.ok(compareVersions('0.9.0', '0.10.0') < 0);
});

test('fuera de Android no hay puente nativo', () => {
  assert.equal(isNative(), false);
  globalThis.Capacitor = { isNativePlatform: () => true };
  try {
    assert.equal(isNative(), true);
  } finally {
    delete globalThis.Capacitor;
  }
});

test('descarga sin cookies ni referer, solo de GitHub Pages y con límite de tamaño', async () => {
  const calls = [];
  const fake = (body, status = 200) => async (url, opts) => {
    calls.push({ url, opts });
    return { ok: status === 200, status, headers: new Map([['content-length', String(body.length)]]), text: async () => body };
  };
  assert.equal(await fetchPackText(fake('{"x":1}')), '{"x":1}');
  assert.equal(calls[0].url, 'https://marck497.github.io/menu-semanal/pack-precios.json');
  assert.equal(calls[0].opts.credentials, 'omit');
  assert.equal(calls[0].opts.referrerPolicy, 'no-referrer');
  assert.equal(calls[0].opts.redirect, 'error');
  await assert.rejects(fetchPackText(fake('x', 404)));
  await assert.rejects(fetchPackText(fake('x'.repeat(5 * 1024 * 1024))));
  assert.equal(await fetchLatestVersion(fake('{"version":"0.16.0"}')), '0.16.0');
  assert.equal(await fetchLatestVersion(fake('{"version":"<b>"}')), null);
});

test('build Android: CSP con una sola conexión permitida y sin service worker', async () => {
  const html = androidIndex(readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
  assert.ok(html.includes('connect-src https://marck497.github.io;'));
  assert.ok(!html.includes("connect-src 'none'"));
  assert.ok(!html.includes('viewport-fit=cover'));
  assert.ok(!html.includes('rel="manifest"'));
  // El resto de la CSP y de las reglas de index.html siguen igual.
  const problems = scanHtml('www/index.html', html);
  assert.deepEqual(problems, ["www/index.html: la CSP no incluye connect-src 'none'"]);

  const dir = mkdtempSync(join(tmpdir(), 'menu-android-'));
  try {
    await buildSite(join(dir, 'www'), { android: true });
    assert.ok(existsSync(join(dir, 'www/src/app.js')));
    assert.ok(existsSync(join(dir, 'www/vendor')));
    assert.ok(!existsSync(join(dir, 'www/sw.js')));
    await buildSite(join(dir, 'site'));
    assert.ok(existsSync(join(dir, 'site/sw.js')));
    assert.ok(existsSync(join(dir, 'site/vendor')));
    assert.match(readFileSync(join(dir, 'site/app-version.json'), 'utf8'), /"version":"\d+\.\d+\.\d+"/);
    const env = JSON.parse(readFileSync(join(dir, 'site/pack-precios.json'), 'utf8'));
    assert.deepEqual(Object.keys(env).sort(), ['keyId', 'payload', 'sig']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
