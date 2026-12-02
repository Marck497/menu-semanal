# Arquitectura

PWA en HTML, CSS y JavaScript (módulos ES), sin framework, sin dependencias en el navegador y sin paso de build. Lo que se despliega es exactamente lo que hay en el repo.

## Capas

Cada capa solo usa la de debajo.

1. **UI** (`src/ui/`): una vista por pestaña. Todo el DOM se crea con `h()` (`createElement` + `textContent`).
2. **Estado** (`src/store/state.js`): un único objeto; cada cambio es una acción `(estado, acción) => nuevoEstado`. Deshacer = pila de 30 estados anteriores. Lista y totales se recalculan en cada cambio.
3. **Dominio** (`src/domain/`): funciones puras, sin DOM ni almacenamiento. Es lo que se prueba con `node --test`.
4. **Datos** (`src/data/`): catálogo estático versionado y el pack de precios.

## Persistencia

IndexedDB (`src/store/db.js`), base `menu-semanal`, versión 1. Almacenes: `state` (perfil, plan, favoritas, precios editados, despensa, ajustes), `recipes`, `photos`, `prices`, `spend`, `meta` (los cuatro centrales se usan desde las fases 3 y 4). Cada versión del esquema tiene su migración en `src/store/migrations.js`. Al arrancar, `loadState` comprueba lo guardado y descarta lo que no cuadre en vez de romper.

## Service worker

`sw.js` precachea la lista de `precache-manifest.js` (generada por `tools/build-sw-manifest.mjs`) y responde desde caché para el propio origen. El manifiesto lleva dos huellas: `dataHash` (solo `src/data/prices.js`) y `codeHash` (todo lo demás). Si una versión nueva solo cambia datos, se aplica sola en el siguiente arranque; si cambia código, la app muestra un aviso y el usuario decide cuándo actualizar.

## Generador

`src/domain/generator.js`: filtra recetas por dieta, sin gluten, ingredientes a evitar, electrodomésticos y descartadas; prueba 400 combinaciones aleatorias ponderadas con semilla (reproducibles); puntúa con penalización fuerte por pasarse del presupuesto, premio por variedad, favoritas y tipos preferidos, y premio por ticket bajo si "priorizar ahorro" está activo. Respeta los huecos fijados. Si nada cabe, devuelve el más barato y cuánto se pasa.

## Plan

7 días × 1 o 2 comidas. Cada hueco es vacío, `{ recipeId, covers, locked }` o `{ leftoverOf }`.

- **Edición** (`applyEdit` en `src/domain/plan.js`): `set`, `clear`, `swap`, `covers`, `lock`. Cada edición es la acción `EDIT_PLAN` del estado, así que se puede deshacer (botón fijo arriba y en el aviso tras cada cambio). Lo que se elige a mano queda fijado; "Regenerar" solo cambia lo no fijado y "Rellenar huecos" solo rellena los vacíos (`generatePlan({ fillOnly: true })`).
- **Cocina una vez, come dos**: `covers` = comidas que cubre una receta (1–4). `normalizePlan` coloca las sobras en las comidas siguientes en orden cronológico. Al subir `covers`, las sobras sustituyen recetas sin fijar; una receta fijada, las sobras de otra receta o el final de la semana las cortan y `covers` se reduce a lo que cabe. Ingredientes y coste se multiplican por personas × `covers`; las sobras no suman compra.
- **Modo de comidas**: cambiar entre "solo cenas" y "comidas y cenas" conserva las recetas de los huecos que siguen existiendo y rellena los nuevos (un único paso de deshacer).

## Lista de la compra

`src/domain/shopping.js` construye la lista a partir de las líneas del ticket (`priceNeeds`), así que siempre refleja el plan. El mismo ingrediente de varias recetas ya viene sumado y se redondea a paquetes enteros; lo de la despensa aparece aparte y no se compra. En el estado solo se guardan las casillas marcadas (`ing:<id>`, `custom:<id>`) y los artículos propios.

Compartir (solo lo no marcado):

- **Texto por pasillos**: hoja de compartir del sistema (Web Share) o portapapeles; si ninguno está disponible, se muestra el texto para copiarlo a mano.
- **Fichero** `lista-compra-AAAA-MM-DD.json`, formato `menu-semanal/shopping-list` v1: `{ format, version, createdAt, chain, items: [{ aisle, text, detail }] }`. Otra instalación lo importa desde Compra → Importar lista y aparece como "Lista recibida" (con sus propias casillas; no toca el menú).

## Recetas

- **Recetario** = recetas base (`src/data/recipes.js`) + recetas propias (`state.myRecipes`). El generador, la semana, la lista y los precios usan las dos por igual.
- **Recetas propias** (`src/domain/user-recipes.js`): ids `u-<uuid>`, solo ingredientes del catálogo (así tienen precio, pasillo y macros), cantidades guardadas por ración, máx. 200 recetas, 30 ingredientes y 30 pasos. `validateRecipe` se aplica al guardar, en el reducer y al cargar.
- **Cambiar un ingrediente**: desde el detalle, "Cambiar" crea un borrador con `substitutionDraft` (mantiene la cantidad si las unidades son compatibles; si no, propone una y la marca para revisar). Al guardar se crea "tu versión" y, si la original está en la semana, se sustituye allí (`REPLACE_IN_PLAN`, conserva sobras y fijado).
- **Importar pegando texto** (`src/domain/recipe-import.js`): análisis local de título, raciones, tiempo, ingredientes y pasos. Cada línea se relaciona con el catálogo por palabras clave (la más larga gana) y convierte unidades (kg, l, cucharadas, latas, piezas…). Sal y agua se quitan; lo no reconocido se marca para elegir o quitar antes de guardar. No hay red.
- **Fotos**: JPEG/PNG/WebP elegidos por el usuario, recodificados en `<canvas>` a JPEG ≤1280 px (sin EXIF ni GPS), guardados como Blob en el almacén `photos` y mostrados con URL `blob:`. Las fotos de recetas borradas se eliminan al siguiente arranque (así "Deshacer" puede recuperar la receta con su foto).
- **Favoritas / descartadas**: excluyentes. Las tarjetas (Descubrir) mandan a una u otra; las descartadas no las propone el generador. Todo se puede deshacer.
- **Colecciones**: `{ id, name, recipeIds }`, máx. 50.

## Gasto y precios propios

- **Gasto** (`src/domain/spend.js`): apuntes `{ id, date, amount, chainId, note }` agrupados por semana (lunes a domingo). La gráfica muestra 12 semanas frente al presupuesto; media y ahorro cuentan solo semanas cerradas con algún ticket.
- **Tickets que afinan precios**: al apuntar un ticket se puede poner lo que costó cada producto de la lista; cada precio se guarda en `state.overrides[cadena][ingrediente] = { price, packQty, at }` y pasa a ser el primero en la resolución de precios ("Tu precio"). También se editan a mano en Gasto → Mis precios, y se pueden quitar para volver al automático.
- **Despensa** (`state.pantry`): Compra → Mi despensa. Lo marcado no entra en la lista ni en el ticket estimado.

## Copia de seguridad

`src/domain/backup.js`. Fichero `menu-semanal-copia-AAAA-MM-DD.json`: `{ format: 'menu-semanal/backup', version: 1, createdAt, appVersion, state, photos: { idReceta: 'data:image/jpeg;base64,…' } }`. Al restaurar: formato y versión exactos, sin campos extra, el estado pasa por `loadState` (mismo saneado que lo guardado), y las fotos solo se aceptan para recetas propias con foto, como `data:image/jpeg|png|webp;base64` de hasta 6 MB y con bytes mágicos que coinciden con el tipo. Se muestra un resumen y hay que confirmar dos veces; luego se sustituyen todos los datos.

## Personalización

`state.settings = { theme, accent, fontSize, compact, tabOrder }`, aplicado como atributos `data-theme`, `data-accent`, `data-font` y `data-density` en `<html>` (todo en CSS, sin estilos en línea). El color principal tiene variantes clara y oscura; la primera pestaña del orden es la que se abre al entrar.

## Cambios fijos de ingredientes

`state.swaps = [{ from, to }]` (máx. 30, sin cadenas). `src/domain/swaps.js` los aplica al construir el recetario (base y propias) en `app.js`, así que generador, semana, precios, macros, lista y filtro de dieta ven la receta cambiada (`recipe.swapped` lo indica). Cantidad: se mantiene si las unidades son compatibles; si no, una cantidad típica por ración. La receta original no cambia: quitar la regla la devuelve. Se gestionan en Ajustes o desde "Cambiar" en una receta marcando "Siempre".

### Comida o cena

Cada receta tiene `moment`: `comida` (platos contundentes), `cena` (ligeros) o `ambos`. El recetario trae un valor de partida (`LUNCH_IDS` y `DINNER_IDS` en `src/data/recipes.js`; el resto, `ambos`) y las propias empiezan en `ambos`. La elección del usuario, en cualquier receta, va en `state.moments = { idReceta: momento }` (acción `SET_MOMENT`, se deshace, viaja en la copia) y `src/domain/moments.js` la aplica al construir el recetario en `app.js`. El generador solo pone en la comida recetas de `comida` o `ambos` y en la cena de `cena` o `ambos`; si no hay ninguna, usa cualquiera antes que dejar el hueco vacío. A mano se puede poner cualquier plato en cualquier hueco: el selector enseña primero las que encajan y marca el resto.


### Historial de precios

`state.priceHistory = { 'cadena|zona': { idIngrediente: [[fecha, €/kg|l|ud, origen], …] } }`, máximo 12 puntos por ingrediente. `app.js` lo alimenta tras cada cambio de tus precios o de zona (y al arrancar, por si llega un pack nuevo) para las 5 cadenas de tu zona, con `RECORD_PRICES` (no se deshace). Se guarda el precio por kilo, litro o unidad, para que cambiar el tamaño del paquete no parezca una subida. Orígenes: `manual`, `ticket` (precio propio con `via: 'ticket'`), `real`, `otra-zona`, `indice`, `media`, `estimado`. Mis precios muestra la variación respecto al anterior ("+1,00 €/kg (+100 %)", rojo si sube y verde si baja), el historial al pulsar Editar y los cambios del último mes. Viaja en la copia y se sanea con `sanitizePriceHistory`.

### Ofertas

`state.offers = [{ id, chainId, ingId, kind, from, until, n?, m?, pct?, price? }]`. `kind` puede ser `nxm` (llevas n y pagas m, por ejemplo 3x2), `segunda` (2ª unidad con pct % de descuento; con 100 es un 2x1) o `precio` (precio rebajado del paquete). Hay una oferta por cadena e ingrediente, como mucho 200, y las caducadas se quitan al cargar. Las acciones son `ADD_OFFER` y `DELETE_OFFER`, y se pueden deshacer. `src/domain/offers.js` valida y calcula. `priceNeeds` compra para aprovechar la oferta: si el paquete de más sale gratis, lo añade (3x2 con 2 necesarios da 3). El coste por ración usa el precio medio con la oferta, así que el generador y el orden por coste la tienen en cuenta. El historial de precios guarda el precio sin oferta. El hilo del escáner de tickets propone ofertas con esta misma forma.

### Comparar supermercados

`src/domain/compare.js` calcula la misma lista de la semana en las 5 cadenas de tu zona, con `priceNeeds`, tus precios y las ofertas de cada una. También calcula la compra repartida, que pone cada ingrediente en la cadena más barata de las que suelen tenerlo. `derive()` lo expone como `compare()`, que se ejecuta solo cuando la vista lo pide. En Compra hay un desplegable con el ticket de cada cadena, la diferencia con la tuya, el porcentaje de precios reales y un botón para cambiar de cadena, que se puede deshacer.

### Nevera y caducidades

`state.fridge = [{ id, ingId, qty?, until? }]`, con un máximo de 100 cosas. Las acciones son `ADD_FRIDGE` y `REMOVE_FRIDGE`, y se pueden deshacer. `src/domain/fridge.js` calcula el stock (lo caducado no cuenta; sin cantidad se entiende que hay de sobra) y los pesos para el generador: 1 si lo tienes y 3 si caduca en 3 días o menos. `priceNeeds` descuenta el stock (`ctx.stock`), y si cubre todo, la línea se trata como despensa (`inFridge`). El generador suma peso a las recetas que usan esos ingredientes y puntúa cada ingrediente de la nevera que se gasta. La página Compra → Mi nevera sugiere recetas que lo aprovechan.

### Objetivos diarios

`state.goals = { protein: g|null, kcal: kcal|null }` guarda los objetivos por persona y día, contando las comidas que planifica la app y las sobras. La acción es `SET_GOALS`, que se puede deshacer, y los objetivos se editan en Ajustes. En el generador, `src/domain/goals.js` resta 1 punto por cada gramo de proteína que falta y 1 por cada 20 kcal de más. Además, al elegir receta pesan más las que aportan proteína y menos las que se pasan de kcal por comida. El presupuesto sigue mandando: si nada cabe con los objetivos, se elige lo más barato. En Semana, cada día muestra sus kcal y su proteína, en verde o en rojo con ⚠ según cumpla los objetivos.

### Batch cooking

Está en `#/semana/batch` y la calcula `src/domain/batch.js` a partir del plan. Separa lo que se cocina en una sesión de lo que es mejor hacer en el momento: huevos, ensaladas, plancha, platos de 15 minutos o menos, y lo del jueves en adelante que no congela bien. Ordena primero el horno, luego la olla lenta y después los fuegos, de más a menos tiempo. Marca qué congelar, que son legumbres, carnes y verduras guisadas que se comen a partir del jueves. También suma la verdura común que hay que preparar e indica el tiempo en serie y en paralelo (horno y fuegos a la vez).

## Elegir la semana deslizando

`#/semana/elegir` recorre los huecos libres del plan (los bloqueados se respetan) uno a uno. La lógica pura está en `src/domain/pick.js` (sesión, cola de candidatos por hueco, aceptar/descartar/saltar/atrás y `pickBudget`, que calcula lo gastado y lo que añadiría cada plato contando paquetes enteros). El gesto de deslizar es común con Descubrir (`src/ui/swipe.js`). Al terminar, `applyPicks` bloquea lo elegido y el generador rellena el resto respetando presupuesto y objetivos; los platos rechazados se evitan en ese relleno.

Menú desde la nevera: `fridgeUrgent` (en `src/domain/fridge.js`) da lo que caduca en 6 días o menos. En la cola de cada hueco, las recetas que lo gastan suben mucho mientras el hueco caiga antes de la fecha (la semana se cuenta desde el día en que eliges) y hasta que un plato ya elegido lo use. La tarjeta lo dice: "Usa tu leche, que caduca el jueves".
