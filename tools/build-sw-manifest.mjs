#!/usr/bin/env node
// Genera precache-manifest.js: la lista de ficheros que el service worker
// guarda para funcionar sin conexión, con dos huellas:
//   dataHash  huella de los datos que cambian solos (src/data/prices.js)
//   codeHash  huella de todo lo demás
// y el SHA-256 de cada fichero, que el service worker comprueba al instalar.
// Si entre dos versiones solo cambia dataHash, la app aplica la actualización
// sin preguntar. Si cambia codeHash, pide confirmación.
//
// Uso:  node tools/build-sw-manifest.mjs           (escribe el fichero)
//       node tools/build-sw-manifest.mjs --check   (falla si está desactualizado)

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'precache-manifest.js');
const DATA_FILES = new Set(['src/data/prices.js']);
const ROOT_FILES = ['index.html', 'manifest.webmanifest'];
const DIRS = ['src', 'styles', 'icons'];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

export function buildManifest() {
  const files = [
    ...ROOT_FILES.map((f) => join(ROOT, f)),
    ...DIRS.flatMap((d) => walk(join(ROOT, d))),
  ].map((f) => relative(ROOT, f).split(sep).join('/'));

  const code = createHash('sha256');
  const data = createHash('sha256');
  const hashes = {};
  for (const f of files) {
    const h = sha256(readFileSync(join(ROOT, f)));
    hashes[`./${f}`] = h;
    (DATA_FILES.has(f) ? data : code).update(`${f}\0${h}\n`);
  }
  // './' es index.html.
  hashes['./'] = hashes['./index.html'];
  // sw.js no se precachea (lo gestiona el navegador) pero cambia el código.
  code.update(`sw.js\0${sha256(readFileSync(join(ROOT, 'sw.js')))}\n`);

  const codeHash = code.digest('hex').slice(0, 16);
  const dataHash = data.digest('hex').slice(0, 16);
  const version = sha256(`${codeHash}${dataHash}`).slice(0, 12);
  const list = ['./', ...files.map((f) => `./${f}`)];

  return `// Generado por tools/build-sw-manifest.mjs. No editar a mano.
self.PRECACHE = Object.freeze({
  version: '${version}',
  codeHash: '${codeHash}',
  dataHash: '${dataHash}',
  files: Object.freeze(${JSON.stringify(list, null, 2).replace(/\n/g, '\n  ')}),
  // SHA-256 de cada fichero: el service worker no instala una versión si
  // algún fichero descargado no coincide (despliegue a medias o corrupto).
  hashes: Object.freeze(${JSON.stringify(hashes, null, 2).replace(/\n/g, '\n  ')}),
});
`;
}

export function writeManifest() {
  writeFileSync(OUT, buildManifest());
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const content = buildManifest();
  if (process.argv.includes('--check')) {
    const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
    if (current !== content) {
      console.error('precache-manifest.js está desactualizado. Ejecuta: npm run build:sw');
      process.exit(1);
    }
    console.log('precache-manifest.js al día.');
  } else {
    writeManifest();
    console.log('precache-manifest.js generado.');
  }
}
