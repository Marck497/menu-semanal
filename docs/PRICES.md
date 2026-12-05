# Precios

La PWA nunca descarga precios. Los recibe en **packs de precios**: JSON versionados y firmados.

La app Android sí descarga el pack firmado (`pack-precios.json` en GitHub Pages), con las mismas reglas que `tools/import-price-pack.mjs` (firma, sin avisos, más reciente, sin fecha futura), y lo guarda en IndexedDB. Al arrancar usa el más reciente entre ese y el que trae el APK. Ver [ANDROID.md](ANDROID.md).

- **Automático (principal)**: el repo privado de precios genera y firma el pack cada semana y lo publica como fichero `pack-precios.json` (el sobre `{ payload, sig, keyId }`) en una Release. Después, la Action `.github/workflows/precios.yml` de ESTE repo lo descarga con un token de solo lectura (`PRECIOS_READ_TOKEN`), lo verifica con `tools/import-price-pack.mjs`, lo comitea y despliega. El repo de precios no tiene permiso de escritura sobre la app: si se comprometiera, solo podría producir precios firmados, que pasan la misma validación, nunca código.
- **Manual (secundario, fase 4)**: importar un pack o un CSV desde un fichero.

Mientras `src/data/prices.js` exporte `null`, todos los precios son estimaciones por índice de cadena.

`tools/import-price-pack.mjs` rechaza el pack si la firma no es válida, si tiene cualquier aviso de validación, si no es más reciente que el actual (para que nadie pueda volver a un pack viejo) o si tiene fecha futura.

## `src/data/prices.js`

```js
export default {
  payload: '<el JSON del pack como texto>',
  sig: '<firma Ed25519 del texto, base64>',
  keyId: '<id de la clave>',
};
```

La clave pública correspondiente va en `src/data/keys.js` (`{ [keyId]: 'clave raw en base64' }`). La privada vive solo en los secretos del repo de precios.

## Formato del pack (v1)

```json
{
  "format": "menu-semanal/prices",
  "version": 1,
  "id": "2026-11-28",
  "generatedAt": "2026-11-28T06:00:00Z",
  "source": { "summary": "…", "license": "…", "attribution": "…", "url": "https://…" },
  "currency": "EUR",
  "zones": ["mad", "cac", "bad"],
  "chains": {
    "mercadona": {
      "zones": {
        "mad": { "items": {
          "lentejas": {
            "price": 1.35,
            "pack": { "qty": 1000, "unit": "g" },
            "kind": "real",
            "source": "opencesta",
            "regular": true,
            "observedAt": "2026-11-27"
          }
        } },
        "cac": { "items": {
          "lentejas": { "price": 1.35, "pack": { "qty": 1000, "unit": "g" }, "kind": "real", "source": "opencesta", "regular": true, "observedAt": "2026-11-27", "zoneFrom": "mad" }
        } }
      }
    }
  }
}
```

Reglas (`src/domain/validate.js`):

- Cadenas: `mercadona`, `lidl`, `dia`, `carrefour`, `eroski`. Zonas: `mad`, `cac`, `bad`. Lo desconocido se ignora con aviso.
- La clave de cada artículo es el `id` del ingrediente en `src/data/ingredients.js`. El emparejamiento producto → ingrediente se hace al generar el pack.
- `price` entre 0,01 y 500 €; `pack.unit` debe ser la unidad del ingrediente (`g`, `ml` o `ud`).
- `kind`: `real`, `indice` o `manual`. `regular` debe ser `true` (nunca precios de oferta).
- `zoneFrom`: la entrada toma el precio de otra zona (p. ej. Mercadona en Cáceres usa Madrid).
- Sin SKU ni datos en bruto: el pack publicado va minimizado.
- Tamaño máximo 2 MB.

## Resolución

Para cada ingrediente, en la cadena y zona del usuario:

1. **Manual**: precio editado por el usuario.
2. **Real**: entrada `real` (o `manual` del pack) de su zona. Si tiene más de 60 días se usa, marcada como antigua.
3. **Real de otra zona**: entrada con `zoneFrom`, o real de la misma cadena en otra zona.
4. **Índice**: entrada `indice` de su cadena, o precio real de otra cadena × (índice propio / índice de la otra).
5. **Estimado**: precio de referencia × índice de la cadena.

La app muestra el origen de cada precio y qué parte del ticket usa precios reales de menos de 30 días. Si el pack tiene más de 14 días, avisa de que la actualización automática puede haber fallado.

## Ticket y coste

- Ticket = Σ paquetes enteros × precio del paquete, sin lo que está en la despensa.
- Lo que te comes = Σ (cantidad usada / tamaño del paquete) × precio.
- Presupuesto mensual → semanal = mensual × 12 / 52.
