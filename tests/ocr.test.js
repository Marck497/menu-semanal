import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { buildManifest } from '../tools/build-sw-manifest.mjs';

const root = new URL('../', import.meta.url);
const worker = readFileSync(new URL('src/ocr/ocr-worker.js', root), 'utf8');

test('OCR: las huellas del worker coinciden con vendor/tesseract/', () => {
  const pinned = Object.fromEntries([...worker.matchAll(/'([a-z.-]+\.(?:js|wasm|gz))': '([0-9a-f]{64})'/g)].map((m) => [m[1], m[2]]));
  assert.equal(Object.keys(pinned).length, 5);
  for (const [name, hash] of Object.entries(pinned)) {
    const actual = createHash('sha256').update(readFileSync(new URL(`vendor/tesseract/${name}`, root))).digest('hex');
    assert.equal(actual, hash, name);
  }
  // Nada en vendor/tesseract/ sin huella (salvo licencia y README).
  const extra = readdirSync(new URL('vendor/tesseract/', root)).filter((f) => !pinned[f] && !/^(LICENSE|README\.md)$/.test(f));
  assert.deepEqual(extra, []);
});

test('OCR: el motor no se precachea (solo se descarga si se usa)', () => {
  const files = JSON.stringify(buildManifest());
  assert.ok(!files.includes('vendor/'));
  assert.ok(files.includes('src/ocr/ocr-worker.js'));
});

test('OCR: el worker se queda sin red antes de procesar imágenes', () => {
  const load = worker.slice(worker.indexOf('async function load()'), worker.indexOf('function toPgm'));
  assert.ok(load.includes('lockDown();'));
  for (const api of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts']) assert.ok(worker.includes(`'${api}'`), api);
  assert.ok(!/https?:\/\//.test(worker.replace(/\/\/.*$/gm, '')));
});

test('CSP: solo añade la política de Trusted Types del worker de OCR', () => {
  const html = readFileSync(new URL('index.html', root), 'utf8');
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /trusted-types menu-sw menu-ocr"/);
  assert.doesNotMatch(html, /wasm-unsafe-eval|unsafe-eval/);
});
