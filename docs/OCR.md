# Escanear tickets (OCR en el dispositivo)

Gasto → **Escanear ticket con la cámara**. Haces una foto al ticket, la app lee los productos y los precios **dentro del móvil**, los empareja con los ingredientes del catálogo y te deja revisarlo todo antes de guardar. Al guardar se apunta el gasto, los precios pasan a ser "tuyos" (origen *Ticket*) y, si el ticket trae una promoción (3x2, 2ª unidad al 50 %), se propone guardarla como oferta.

## Motor elegido: núcleo WASM de Tesseract, autohospedado

| Opción | Por qué sí / por qué no |
| --- | --- |
| `TextDetector` (Shape Detection API) | Sería nativa y sin descargas, pero en Chrome para Android sigue detrás de la opción experimental *Experimental Web Platform features* y no existe en Safari ni Firefox. Nadie la tiene activada: descartada. |
| OCR en un servidor o API externa | La foto saldría del móvil. Descartado por diseño (CSP `connect-src 'none'`). |
| `tesseract.js` completo | Por defecto descarga el núcleo y el idioma de un CDN y crea el worker desde una URL `blob:`. Demasiada superficie para lo que necesitamos. |
| **`tesseract.js-core` 7.0.0 + modelo `spa`** | Solo el motor compilado a WebAssembly (sin `eval` ni URLs dentro) y un worker propio de ~150 líneas. **Elegido.** |

Ficheros en `vendor/tesseract/` (versión fijada; integridad comprobada contra el registro de npm al vendorizar):

| Fichero | Origen | Tamaño |
| --- | --- | --- |
| `tesseract-core-simd-lstm.js/.wasm` | `tesseract.js-core@7.0.0` (sha512-WnNH518N…435Vw==) | 2,9 MB |
| `tesseract-core-lstm.js/.wasm` | ídem, para navegadores sin SIMD | 2,9 MB |
| `spa.traineddata.gz` | `@tesseract.js-data/spa@1.0.0`, `4.0.0_best_int` (sha512-9Ln+QKq/…IUfeg==) | 2,1 MB |

Licencia Apache 2.0 (`vendor/tesseract/LICENSE`).

## Seguridad

- **Solo bajo demanda.** El motor no está en el precache del service worker: se descarga (unos 5 MB, del propio sitio) la primera vez que alguien escanea y se guarda en la Cache API `menu-ocr-7.0.0` para usarlo sin conexión.
- **Huellas fijadas.** `src/ocr/ocr-worker.js` lleva el SHA-256 de cada fichero y lo comprueba antes de usarlo, también al leerlo de la caché. El JS del núcleo se ejecuta desde una URL `blob:` hecha con esos mismos bytes ya comprobados. `tests/ocr.test.js` falla si las huellas no coinciden con `vendor/`.
- **Worker sin red.** Tras cargar el motor, el worker borra `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` e `importScripts`. La imagen se procesa después de eso.
- **CSP de la página intacta.** No se añade ningún origen ni `wasm-unsafe-eval`: el WebAssembly corre en el worker. Lo único nuevo es la política de Trusted Types `menu-ocr`, que solo admite la URL exacta del worker. (GitHub Pages no permite enviar cabeceras, así que el worker no tiene CSP propia: por eso se le quita la red a mano.)
- **La foto no se guarda.** Se decodifica, se reduce a 1600 px de ancho, se pasa a gris y al worker solo le llegan esos píxeles. Después se descarta.
- **El texto del OCR no es de fiar.** `src/domain/receipt.js` limita el tamaño (20 000 caracteres, 400 líneas, 80 productos, 60 caracteres por nombre), quita los caracteres de control, valida todos los importes por rango (precio ≤ 500 €, total ≤ 5000 €, peso ≤ 50 kg) y las fechas (no futuras). La vista lo pinta siempre como texto con `h()`. Lo que se guarda pasa además por los validadores del estado (`validateSpend`, `sanitizeOverrides`, `validateOffer`).

## Qué entiende del ticket

Cadena (por el nombre en la cabecera), fecha, total y las líneas de producto en los formatos habituales: cantidad delante (`3 TOMATE TRITURADO 0,65 1,95`), letra de IVA al final (Lidl), `2 x 0,89` en otra línea, peso (`1,234 kg 1,99 €/kg 2,46`), y descuentos (`DTO 3X2 …  -3,60`, `2ª UD AL 50%`, cupones). Para cada línea busca el ingrediente por palabras y abreviaturas (`TOM. TRIT.` → tomate triturado). Siempre se revisa a mano antes de guardar.

Limitaciones: fotos muy torcidas, arrugadas o con poca luz se leen mal (la app avisa si la confianza es baja). Lo que se compra a peso pero en la app va por unidades (el plátano) no se convierte solo.
