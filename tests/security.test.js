import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanRepo, scanJs, scanHtml, scanCss, stripComments } from '../tools/check-security.mjs';
import { safeUrl } from '../src/ui/dom.js';

test('el repositorio pasa el control de seguridad', () => {
  assert.deepEqual(scanRepo(), []);
});

test('detecta APIs peligrosas y de red', () => {
  const code = [
    'el.innerHTML = x;',
    'document.write(x);',
    'eval(code);',
    'new Function("a", b);',
    'setTimeout("alert(1)", 1);',
    'fetch("/x");',
    'new XMLHttpRequest();',
    'navigator.sendBeacon(u);',
    'const u = "https://evil.example/track";',
    'const v = "http://example.org";',
    'localStorage.setItem("a", 1);',
  ].join('\n');
  const problems = scanJs('src/x.js', code);
  assert.equal(problems.length, 11);
});

test('fetch e importScripts solo se permiten en el service worker', () => {
  assert.deepEqual(scanJs('sw.js', 'importScripts("./a.js"); fetch(req);'), []);
});

test('no da falsos positivos en comentarios', () => {
  assert.deepEqual(scanJs('src/x.js', '// nunca uses innerHTML\n/* ni eval( */\nconst a = 1;'), []);
  assert.equal(stripComments('const u = "https://github.com/Marck497/menu-semanal";').includes('https://'), true);
});

test('index.html: exige CSP y prohíbe código en línea', () => {
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'">`;
  assert.deepEqual(scanHtml('i.html', `${csp}<script type="module" src="./a.js"></script>`), []);
  assert.ok(scanHtml('i.html', '<p>sin csp</p>').length > 0);
  assert.ok(scanHtml('i.html', `${csp}<script>alert(1)</script>`).length > 0);
  assert.ok(scanHtml('i.html', `${csp}<div onclick="x()"></div>`).length > 0);
  assert.ok(scanHtml('i.html', `${csp}<div style="color:red"></div>`).length > 0);
  assert.ok(scanHtml('i.html', csp.replace("'self'; style", "'self' 'unsafe-inline'; style")).length > 0);
  assert.ok(scanHtml('i.html', `${csp}<script src="https://cdn.example/x.js"></script>`).length > 0);
});

test('CSS sin recursos externos', () => {
  assert.ok(scanCss('a.css', 'a{background:url(https://x/y.png)}').length > 0);
  assert.ok(scanCss('a.css', '@import "x.css";').length > 0);
});

test('safeUrl solo admite https, rutas relativas y anclas', () => {
  assert.equal(safeUrl('#/semana'), '#/semana');
  assert.equal(safeUrl('./sw.js'), './sw.js');
  assert.equal(safeUrl('https://github.com/Marck497/menu-semanal'), 'https://github.com/Marck497/menu-semanal');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'http://x.org', 'vbscript:x', ' javascript:x']) {
    assert.throws(() => safeUrl(bad));
  }
});
