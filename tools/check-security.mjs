#!/usr/bin/env node
// Control de seguridad estático. Corre en CI en cada push y falla si:
//  - aparece una API que inserta HTML o ejecuta texto como código
//    (innerHTML, outerHTML, insertAdjacentHTML, document.write, eval,
//    new Function, setTimeout con texto);
//  - aparece una API de red (fetch, XMLHttpRequest, WebSocket, EventSource,
//    sendBeacon) fuera del service worker, del worker de OCR y del módulo de
//    la app Android (src/native/android.js, que solo baja el pack firmado y la
//    versión de GitHub Pages; en la PWA la CSP connect-src 'none' lo bloquea);
//  - hay URLs externas no permitidas en el código;
//  - index.html pierde la CSP o contiene scripts, estilos o eventos en línea.
//
// Es un control simple a propósito: complementa la revisión, no la sustituye.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const JS_RULES = [
  { re: /\binnerHTML\b/, msg: 'innerHTML' },
  { re: /\bouterHTML\b/, msg: 'outerHTML' },
  { re: /\binsertAdjacentHTML\b/, msg: 'insertAdjacentHTML' },
  { re: /\bdocument\.write(ln)?\b/, msg: 'document.write' },
  { re: /\beval\s*\(/, msg: 'eval' },
  { re: /\bnew\s+Function\b/, msg: 'new Function' },
  { re: /\bset(Timeout|Interval)\s*\(\s*['"`]/, msg: 'setTimeout/setInterval con texto' },
  { re: /\bcreateContextualFragment\b/, msg: 'createContextualFragment' },
  { re: /\bDOMParser\b/, msg: 'DOMParser' },
  { re: /javascript:/i, msg: 'URL javascript:' },
  { re: /\bXMLHttpRequest\b/, msg: 'XMLHttpRequest', allowIn: ['src/ocr/ocr-worker.js'] }, // el worker de OCR solo lo nombra para borrarlo
  { re: /\bWebSocket\b/, msg: 'WebSocket', allowIn: ['src/ocr/ocr-worker.js'] }, // el worker de OCR solo lo nombra para borrarlo
  { re: /\bEventSource\b/, msg: 'EventSource', allowIn: ['src/ocr/ocr-worker.js'] }, // el worker de OCR solo lo nombra para borrarlo
  { re: /\bsendBeacon\b/, msg: 'sendBeacon' },
  // El worker de OCR descarga sus ficheros de vendor/tesseract/ (mismo origen,
  // con huella SHA-256) y después se queda sin red: ver src/ocr/ocr-worker.js.
  // La app Android baja el pack de precios firmado de GitHub Pages.
  { re: /\bfetch\b(?!\w)/, msg: 'fetch', allowIn: ['sw.js', 'src/ocr/ocr-worker.js', 'src/native/android.js'] },
  { re: /\bimportScripts\s*\(/, msg: 'importScripts', allowIn: ['sw.js', 'src/ocr/ocr-worker.js'] },
  { re: /\blocalStorage\b|\bsessionStorage\b/, msg: 'localStorage/sessionStorage (usa IndexedDB)' },
  { re: /\bhttp:\/\//, msg: 'URL http:// (sin cifrar)' },
  { re: /(?<!new\s)\bFunction\s*\(/, msg: 'Function()' },
  { re: /\bimport\s*\(\s*[^'"\s]/, msg: 'import() dinámico con una variable' },
  { re: /\.(href|src|action|formAction)\s*=(?!=)/, msg: 'asignación directa de URL (usa h(), que la valida)', allowIn: ['src/ui/share.js'] },
  { re: /\bsetAttribute\s*\(\s*['"`]on/i, msg: 'setAttribute de un evento' },
  { re: /\bwindow\.open\s*\(/, msg: 'window.open' },
  { re: /\bpostMessage\s*\([^)]*['"]\*['"]/, msg: "postMessage a '*'" },
  { re: /\bdocument\.domain\b/, msg: 'document.domain' },
];

// Únicas URLs externas que pueden aparecer en el código (enlaces que el
// usuario abre a mano; la app nunca se conecta a ellas).
const ALLOWED_URLS = new Set([
  'https://github.com/Marck497/menu-semanal',
  'https://github.com/Marck497/menu-semanal/releases/latest',
  // Solo en la app Android (src/native/android.js): pack firmado y versión.
  'https://marck497.github.io/menu-semanal/',
]);

const REQUIRED_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "require-trusted-types-for 'script'",
];

/** Quita comentarios para no dar falsos positivos con la documentación. */
export function stripComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[\s;{}()])\/\/.*$/gm, '$1');
}

export function scanJs(file, code) {
  const problems = [];
  const lines = stripComments(code).split('\n');
  lines.forEach((line, i) => {
    for (const rule of JS_RULES) {
      if (rule.allowIn?.includes(file)) continue;
      if (rule.re.test(line)) problems.push(`${file}:${i + 1}: ${rule.msg}`);
    }
    for (const m of line.matchAll(/https:\/\/[^\s'"`)<>]+/g)) {
      if (!ALLOWED_URLS.has(m[0])) problems.push(`${file}:${i + 1}: URL externa no permitida: ${m[0]}`);
    }
  });
  return problems;
}

export function scanHtml(file, html) {
  const problems = [];
  const csp = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(html);
  if (!csp) problems.push(`${file}: falta la Content-Security-Policy`);
  else {
    for (const d of REQUIRED_CSP) if (!csp[1].includes(d)) problems.push(`${file}: la CSP no incluye ${d}`);
    if (/unsafe-(inline|eval|hashes)/.test(csp[1])) problems.push(`${file}: la CSP permite unsafe-*`);
  }
  if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html)) problems.push(`${file}: script en línea`);
  if (/<style[\s>]/i.test(html)) problems.push(`${file}: <style> en línea`);
  if (/\sstyle\s*=/i.test(html)) problems.push(`${file}: atributo style`);
  if (/\son[a-z]+\s*=/i.test(html)) problems.push(`${file}: evento en línea (on…=)`);
  if (/(src|href)\s*=\s*"(https?:)?\/\//i.test(html)) problems.push(`${file}: recurso externo`);
  return problems;
}

export function scanCss(file, css) {
  const problems = [];
  if (/url\(\s*['"]?(https?:)?\/\//i.test(css)) problems.push(`${file}: url() externa`);
  if (/@import/i.test(css)) problems.push(`${file}: @import`);
  return problems;
}

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

export function scanRepo(root = ROOT) {
  const rel = (f) => relative(root, f).split(sep).join('/');
  const problems = [];
  const jsFiles = [...walk(join(root, 'src')), join(root, 'sw.js')].filter((f) => f.endsWith('.js'));
  for (const f of jsFiles) problems.push(...scanJs(rel(f), readFileSync(f, 'utf8')));
  problems.push(...scanHtml('index.html', readFileSync(join(root, 'index.html'), 'utf8')));
  for (const f of walk(join(root, 'styles'))) problems.push(...scanCss(rel(f), readFileSync(f, 'utf8')));
  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const problems = scanRepo();
  if (problems.length > 0) {
    console.error('Control de seguridad: problemas encontrados\n');
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log('Control de seguridad: sin problemas.');
}
