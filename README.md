# Menú semanal

App para el móvil que genera un **menú semanal que cabe en tu presupuesto**, con el ticket estimado para tu supermercado y tu zona. Es una PWA: se instala desde el navegador, funciona sin conexión y **todo se queda en tu dispositivo**. Sin cuentas, sin servidor, sin analítica y sin dependencias.

## Estado

Las 5 fases están hechas. La auditoría de seguridad está en [docs/AUDIT.md](docs/AUDIT.md) y la lista de pruebas en Android en [docs/PRUEBAS-ANDROID.md](docs/PRUEBAS-ANDROID.md).

| Fase | Contenido | Estado |
| --- | --- | --- |
| 1 | Esqueleto PWA, datos (67 ingredientes, 5 cadenas, 3 zonas, 40 recetas), precios, generador, onboarding, semana con ticket | Hecha |
| 2 | Semana editable (añadir, cambiar, quitar, mover, fijar, deshacer), cocina una vez/come dos con sobras, lista de la compra por pasillos con casillas y artículos propios, compartir como texto o fichero importable | Hecha |
| 3 | Recetas: biblioteca con filtros, detalle con macros y coste, tarjetas deslizables, mis recetas con foto, cambiar un ingrediente (tu versión), colecciones, importar pegando texto | Hecha |
| 4 | Gasto semanal con gráfica frente al presupuesto, tickets que afinan precios, precios editables, despensa, copia de seguridad JSON (con fotos) y restauración, personalización (color, letra, vista compacta, orden de pestañas), cambios fijos de ingredientes en todas las recetas | Hecha |
| Extra | Escanear tickets con la cámara: OCR dentro del móvil, revisión antes de guardar, precios y ofertas del ticket ([docs/OCR.md](docs/OCR.md)) | Hecha |
| 5 | Auditoría de seguridad (enlaces, service worker con hashes, token de CI, Dependabot, fuzzing de importaciones) y lista de pruebas en Android | Hecha |

Cadenas: Mercadona, Lidl, Dia, Carrefour y Eroski. Zonas: Madrid, Cáceres y Badajoz.

## App Android

También hay un APK para instalar directamente en Android (sin Play Store), generado por CI en cada versión: **Releases → `android-v…`**. Es la misma app empaquetada con Capacitor; la única diferencia es que descarga sola el pack de precios firmado. Detalles, permisos y firma en [docs/ANDROID.md](docs/ANDROID.md).

## Probar en local

Hace falta Node 22 o superior. Para la web no hay nada que instalar (`npm ci` solo hace falta para construir el APK).

```sh
npm run serve      # http://127.0.0.1:8080/
npm run check      # control de seguridad + manifiesto del service worker + tests
```

Si cambias cualquier fichero de `src/`, `styles/`, `icons/`, `index.html`, `manifest.webmanifest` o `sw.js`, regenera la lista de precache con `npm run build:sw` (CI falla si se te olvida).

## Estructura

```
index.html, manifest.webmanifest, sw.js, precache-manifest.js
styles/app.css
src/
  app.js          arranque, router, service worker
  data/           ingredientes, cadenas, zonas, recetas, pack de precios, claves
  ocr/            worker del OCR de tickets (sin red tras cargar)
  domain/         lógica pura y testeada: precios, generador, plan, lista de la compra, recetas propias, importación, nutrición, validación
  store/          IndexedDB, migraciones, estado con deshacer
  ui/             h() seguro, formato, vistas
tests/            node --test
vendor/tesseract/ motor de OCR (WASM) y modelo de español, versión fijada; solo se descarga si se usa
  native/         integración con la app Android (plugins nativos y descarga del pack firmado)
android/          proyecto nativo de Capacitor (el APK)
tools/            control de seguridad, manifiesto del service worker, servidor local, build de la web
docs/             arquitectura, seguridad y precios
```

Más detalle en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/SECURITY.md](docs/SECURITY.md) y [docs/PRICES.md](docs/PRICES.md).

## Despliegue

Cada push a `main` pasa las comprobaciones y publica en GitHub Pages solo los ficheros de la app (no los tests ni las herramientas). Hay que activar Pages una vez en **Settings → Pages → Source: GitHub Actions**.
