# Seguridad y privacidad

La defensa principal es que no hay nada que atacar remotamente: sin backend, sin cuentas y con `connect-src 'none'` la app no puede enviar datos aunque tuviera un fallo. El resto se centra en que ningún dato importado pueda ejecutar código.

## Content Security Policy

En `index.html` (GitHub Pages no permite cabeceras propias):

```
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:;
manifest-src 'self'; worker-src 'self'; connect-src 'none';
base-uri 'none'; form-action 'none';
require-trusted-types-for 'script'; trusted-types menu-sw
```

- Sin `'unsafe-inline'` ni `'unsafe-eval'`: ni scripts, ni estilos, ni eventos en línea.
- Trusted Types: el navegador (Chromium) rechaza asignar texto a `innerHTML` y similares. La única política, `menu-sw`, solo admite la URL `./sw.js` para registrar el service worker.
- `frame-ancestors` no funciona en `<meta>`: la app se niega a arrancar dentro de un iframe.
- Los valores dinámicos de estilo se pasan con variables CSS (`style.setProperty`), que la CSP permite.

## Amenazas y mitigación

| Amenaza | Mitigación |
| --- | --- |
| XSS desde un pack, una receta importada o una copia | DOM solo con `h()` y `textContent`; Trusted Types; `tools/check-security.mjs` rechaza `innerHTML`, `eval`, `new Function`, `document.write`… |
| Pack de precios manipulado | Firma Ed25519 verificada con WebCrypto contra las claves de `src/data/keys.js`; validación por lista blanca; límites de tamaño y rango |
| Claves `__proto__`/`constructor` en JSON | Se ignoran; se construyen objetos nuevos |
| Fichero gigante | 2 MB por pack |
| Enlaces externos | `safeUrl()` solo admite `https:`, rutas relativas y anclas; se abren con `rel="noopener noreferrer"` |
| Repo o despliegue comprometido | Acciones de CI fijadas por hash; el código nuevo no se activa sin que el usuario acepte; packs firmados |
| Lista de la compra importada (fichero de otra persona) | Máx. 200 KB y 300 artículos; formato y versión exactos; campos desconocidos = rechazo; textos recortados (80/60 caracteres) y sin caracteres de control, invisibles ni de dirección (U+202E…); pasillos desconocidos pasan a "Otros"; se pinta solo con `textContent` |
| Receta importada pegando texto | Máx. 20.000 caracteres; se extrae solo texto plano recortado y sin caracteres de control ni bidi; ingredientes solo del catálogo; todo pasa por `validateRecipe` y se pinta con `textContent` |
| Fotos de recetas | Solo JPEG/PNG/WebP de hasta 15 MB elegidos por el usuario; se recodifican en `<canvas>` (se pierden EXIF y ubicación); solo locales (Blob en IndexedDB, URL `blob:` del propio origen; `h()` solo acepta `blob:` de este origen en `<img src>`) |
| Copia de seguridad restaurada | Máx. 40 MB; formato/versión exactos y sin campos extra; estado saneado con `loadState`; fotos solo `data:image/jpeg|png|webp;base64`, ≤6 MB, de recetas propias existentes y con bytes mágicos correctos (un SVG o HTML disfrazado se descarta); resumen y doble confirmación antes de sustituir datos |
| Descarga de ficheros | El fichero se crea en memoria (`Blob`) y la URL `blob:` se revoca enseguida; `h()` sigue sin admitir `blob:` en `href` |
| Enlaces relativos al protocolo (`//host`, `/\host`) | `safeUrl()` los rechaza |
| Despliegue a medias o caché HTTP vieja | El manifiesto de precache lleva el SHA-256 de cada fichero; el SW descarga con `cache: 'reload'` y no se instala si algún hash no cuadra |
| Token de CI expuesto al código del recolector | `persist-credentials: false`; el token de escritura solo existe en el paso de `git push` |
| Datos guardados corruptos | `loadState` valida y descarta lo que no cuadra (plan, sobras huérfanas, casillas, artículos propios y lista recibida) |

## Control en CI

`npm run check` ejecuta:

1. `tools/check-security.mjs`: APIs prohibidas, APIs de red fuera del service worker, URLs externas no permitidas, CSP de `index.html`, código en línea, recursos externos en CSS.
2. `tools/build-sw-manifest.mjs --check`: la lista de precache está al día.
3. Los tests (`node --test`), que incluyen casos de validación hostil y fuzzing con semilla fija de todo lo que se importa.

Dependabot propone cada mes PR para actualizar los hashes de las acciones. La auditoría completa está en [AUDIT.md](AUDIT.md).

Es un control simple a propósito: complementa la revisión, no la sustituye.

## App Android

La app Android (ver [ANDROID.md](ANDROID.md)) usa la misma CSP con una única excepción: `connect-src https://marck497.github.io`, para bajar el pack de precios firmado y la versión publicada. Lo descargado no se ejecuta nunca: el pack pasa la verificación Ed25519 y la validación por lista blanca, debe ser más reciente que el actual y no tener avisos; la versión solo se acepta si es `x.y.z`. Las peticiones van sin cookies, sin referer, sin seguir redirecciones y con límite de tamaño y de tiempo. Permisos de Android: solo `INTERNET`. El keystore de firma vive solo en los secrets de GitHub.
