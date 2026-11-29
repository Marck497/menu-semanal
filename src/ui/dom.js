// Creación segura del DOM.
//
// Todo el HTML de la app se construye con h(): createElement + textContent.
// No hay innerHTML, outerHTML, insertAdjacentHTML ni document.write en el
// código (tools/check-security.mjs lo comprueba en CI) y, además, la CSP activa
// Trusted Types, así que el navegador rechazaría esas asignaciones.
//
// Reglas de h():
//  - Los hijos de tipo string se insertan como nodos de texto: nunca se
//    interpretan como HTML.
//  - Los eventos solo se aceptan como funciones (onClick: fn), nunca como texto.
//  - Los atributos que cargan URLs solo aceptan https:, rutas relativas o '#…'
//    (y <img src> también una URL blob: de este mismo origen, para las fotos).
//  - No se aceptan atributos style ni srcdoc: los estilos van en clases CSS.

const FORBIDDEN_ATTRS = new Set(['style', 'srcdoc', 'innerhtml', 'outerhtml']);
const URL_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href']);
const PROPS = new Set(['value', 'checked', 'selected', 'disabled', 'indeterminate']);

export function safeUrl(value) {
  const s = String(value).trim();
  // '//host' y '/\\host' son URLs de otro sitio (relativas al protocolo): fuera.
  if (s.startsWith('#') || s.startsWith('./') || (s.startsWith('/') && !/^\/[/\\]/.test(s))) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:') return u.href;
  } catch {
    // no es una URL absoluta válida
  }
  throw new Error('URL no permitida');
}

/** URL blob: de este mismo origen (las crea URL.createObjectURL). */
export function isLocalBlobUrl(value) {
  return typeof value === 'string' && value.startsWith(`blob:${globalThis.location?.origin}/`);
}

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === null || value === undefined || value === false) continue;
      const lower = key.toLowerCase();
      if (FORBIDDEN_ATTRS.has(lower)) throw new Error(`Atributo no permitido: ${key}`);
      if (lower.startsWith('on')) {
        if (typeof value !== 'function') throw new Error(`El evento ${key} debe ser una función`);
        el.addEventListener(lower.slice(2), value);
      } else if (key === 'class') {
        el.className = Array.isArray(value) ? value.filter(Boolean).join(' ') : value;
      } else if (key === 'dataset') {
        for (const [dk, dv] of Object.entries(value)) el.dataset[dk] = String(dv);
      } else if (PROPS.has(key)) {
        el[key] = value;
      } else if (tag === 'img' && lower === 'src' && isLocalBlobUrl(value)) {
        // Fotos propias: URL blob: creada por la app (la CSP permite img-src blob:).
        el.setAttribute('src', value);
      } else if (URL_ATTRS.has(lower)) {
        el.setAttribute(key, safeUrl(value));
      } else {
        el.setAttribute(key, value === true ? '' : String(value));
      }
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false || child === true) continue;
    if (Array.isArray(child)) append(el, child);
    else if (child instanceof Node) el.appendChild(child);
    else el.appendChild(document.createTextNode(String(child)));
  }
}

/** Sustituye el contenido de un nodo. */
export function mount(target, ...children) {
  target.replaceChildren();
  append(target, children);
}

/** Política de Trusted Types para la única URL de script que registramos. */
export function serviceWorkerUrl() {
  const url = './sw.js';
  const tt = globalThis.trustedTypes;
  if (!tt) return url;
  const policy = tt.createPolicy('menu-sw', {
    createScriptURL: (s) => {
      if (s !== url) throw new Error('URL de service worker no permitida');
      return s;
    },
  });
  return policy.createScriptURL(url);
}
