#!/usr/bin/env node
// Prepara la carpeta con los ficheros de la app que se publican.
//
//   node tools/build-site.mjs _site          web para GitHub Pages
//   node tools/build-site.mjs www --android  web que va dentro del APK
//
// Web (GitHub Pages): copia la app y añade dos ficheros que solo lee la app
// Android: pack-precios.json (el sobre firmado de src/data/prices.js, tal
// cual) y app-version.json ({ version }).
//
// Android: misma app, sin service worker (los ficheros ya están en el móvil)
// y con dos cambios en index.html:
//  - CSP connect-src limitado a https://marck497.github.io (en la web sigue
//    siendo 'none'): es la única conexión de la app, para bajar el pack firmado.
//  - Sin viewport-fit=cover: Capacitor coloca la web debajo de la barra de
//    estado en lugar de pintar por detrás.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const COMMON = ['index.html', 'icons', 'styles', 'src', 'vendor'];
const WEB_ONLY = ['manifest.webmanifest', 'sw.js', 'precache-manifest.js'];
export const ANDROID_CONNECT = 'https://marck497.github.io';

export function androidIndex(html) {
  const csp = "connect-src 'none'";
  if (!html.includes(csp)) throw new Error(`index.html no contiene ${csp}`);
  if (!html.includes(', viewport-fit=cover')) throw new Error('index.html no contiene viewport-fit=cover');
  // Sin manifiesto web: es una app instalada, no una PWA.
  return html
    .replace(csp, `connect-src ${ANDROID_CONNECT}`)
    .replace(', viewport-fit=cover', '')
    .replace(/\s*<link rel="manifest" href="\.\/manifest\.webmanifest">/, '');
}

export async function buildSite(outDir, { android = false } = {}) {
  const out = resolve(outDir);
  if (out === resolve(ROOT)) throw new Error('La carpeta de salida no puede ser la raíz del repo.');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const f of [...COMMON, ...(android ? [] : WEB_ONLY)]) {
    cpSync(join(ROOT, f), join(out, f), { recursive: true });
  }
  if (android) {
    writeFileSync(join(out, 'index.html'), androidIndex(readFileSync(join(ROOT, 'index.html'), 'utf8')));
  } else {
    const { default: pack } = await import(pathToFileURL(join(ROOT, 'src/data/prices.js')).href);
    if (pack) writeFileSync(join(out, 'pack-precios.json'), `${JSON.stringify({ payload: pack.payload, sig: pack.sig, keyId: pack.keyId })}\n`);
    const { APP_VERSION } = await import(pathToFileURL(join(ROOT, 'src/version.js')).href);
    writeFileSync(join(out, 'app-version.json'), `${JSON.stringify({ version: APP_VERSION })}\n`);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Uso: node tools/build-site.mjs <carpeta> [--android]');
    process.exit(1);
  }
  const out = await buildSite(dir, { android: process.argv.includes('--android') });
  console.log(`Listo: ${out}${existsSync(join(out, 'pack-precios.json')) ? ' (con pack-precios.json)' : ''}`);
}
