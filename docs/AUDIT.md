# Auditoría de seguridad (fase 5)

Fecha: 29-nov-2026. Versión auditada: 0.4.0 → 0.5.0.

Alcance: CSP y XSS, validación de importaciones (lista de la compra, recetas pegadas, copia de seguridad), service worker, workflows y tokens de GitHub Actions, pipeline de precios firmados.

## Resumen

No se ha encontrado ninguna vía para ejecutar código ajeno ni para sacar datos del dispositivo. Hay cuatro puntos que se han reforzado y dos ajustes que tiene que hacer Marcos a mano en GitHub.

## Hallazgos corregidos

| # | Gravedad | Hallazgo | Corrección |
| --- | --- | --- | --- |
| 1 | Media | `safeUrl()` aceptaba `//host` y `/\host` como "ruta relativa", aunque el navegador los trata como enlaces a otro sitio. | Se rechazan. Ahora solo pasan rutas `/x`, `./x`, anclas y `https:`. |
| 2 | Media | El service worker podía guardar un despliegue a medias (ficheros viejos y nuevos mezclados) o servir copias de la caché HTTP. | El manifiesto lleva el SHA-256 de cada fichero. El SW descarga con `cache: 'reload'`, comprueba cada hash y, si alguno no cuadra, la instalación falla y se queda la versión anterior. |
| 3 | Baja | `precios.yml` dejaba el token con permiso de escritura guardado en `.git/config` mientras se ejecutaba el código del recolector. | `persist-credentials: false`. El token solo se usa en el paso final de `git push`, como variable de entorno. |
| 4 | Baja | Las acciones fijadas por hash no recibían actualizaciones. | `.github/dependabot.yml` propone cada mes PR con hashes nuevos (como mucho 3 abiertos). |

## Comprobaciones nuevas

- `tools/check-security.mjs` rechaza también: `Function()` sin `new`, `import()` con variable, asignar `.href`/`.src`/`.action` a mano (salvo en `share.js`), `setAttribute('on…')`, `window.open`, `postMessage(…, '*')` y `document.domain`.
- `tests/fuzz.test.js`: 1.500 mutaciones aleatorias (con semilla fija) para cada lector de datos ajenos: lista importada, copia de seguridad, receta pegada y estado guardado. Ninguno lanza excepciones sin controlar, ninguno deja pasar caracteres de control ni bidi, sanear dos veces da el mismo resultado y `__proto__` no contamina objetos.
- Prueba en Chromium real (CSP de `index.html`): `innerHTML` e `insertAdjacentHTML` bloqueados por Trusted Types, `fetch` a otro dominio bloqueado por `connect-src 'none'`, `<script src>` externo bloqueado, ninguna petición fuera del origen y SW activado con los hashes.

## Revisado sin cambios

- **XSS**: todo el DOM se crea con `h()` y `textContent`. No hay `innerHTML` ni plantillas HTML. Trusted Types solo permite la política `menu-sw` para registrar `sw.js`.
- **Copia de seguridad**: formato y versión exactos, límites de tamaño, estado saneado con `loadState`, fotos solo JPEG/PNG/WebP en base64 con bytes mágicos comprobados (un SVG o un HTML disfrazado se descarta).
- **Recetas pegadas y listas importadas**: solo texto plano recortado, sin caracteres invisibles ni de dirección, ingredientes del catálogo y pintado con `textContent`.
- **Fotos**: se recodifican en canvas (se pierden EXIF y GPS) y solo existen como `blob:` del propio origen.
- **Pack de precios**: firma Ed25519 (clave `2851936656d0db35`), lista blanca de campos, límites, fecha futura rechazada y aviso en la app a partir de 14 días sin actualizar.
- **Workflows**: permisos mínimos por job, acciones fijadas por hash, nada se ejecuta en `pull_request_target` y no hay datos de PR interpolados en `run:`.
- **Secretos**: `PRECIOS_READ_TOKEN` es de solo lectura sobre el repo privado de precios. La clave privada de firma está solo en el repo de precios.

## Riesgos que quedan

| Riesgo | Por qué se acepta | Qué hacer |
| --- | --- | --- |
| `main` sin protección de rama | El workflow de precios hace push directo a `main` cada lunes, y la protección lo bloquearía. Solo Marcos y las Actions escriben en el repo. | Revisarlo si entra otro colaborador. |
| `PRECIOS_READ_TOKEN` caduca hacia el 29-nov-2027 | Un token sin caducidad sería peor. | Renovarlo antes de esa fecha. Si caduca, los precios se quedan congelados y la app avisa a los 14 días. |
| Quien controle la cuenta de GitHub puede publicar código nuevo | Es así en cualquier web. Mitigado porque el código nuevo no se activa hasta que el usuario pulsa "Actualizar". | Activar 2FA y las opciones de abajo. |
| La clave de firma vive en el repo privado de precios | Hace falta para firmar cada semana. | Si se sospecha una filtración: generar una clave nueva, añadir su parte pública a `src/data/keys.js`, desplegar la app, firmar con la nueva y quitar la vieja de `keys.js`. |

## Ajustes que debe activar Marcos (la API no deja hacerlo desde aquí)

En los dos repos, en **Settings → Code security**:

1. **Secret scanning** y **Push protection**: activar.
2. **Dependabot alerts** y **Dependabot security updates**: activar.
3. Comprobar que la cuenta tiene **2FA** (Settings personal → Password and authentication).
