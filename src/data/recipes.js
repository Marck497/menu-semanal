// Recetario inicial: platos españoles de diario, baratos y sencillos.
//
// Cantidades POR RACIÓN, en la unidad base del ingrediente (g, ml o ud).
// `needs` es una lista de grupos de electrodomésticos: hace falta al menos uno
// de cada grupo. Ej.: [['horno', 'freidora']] = horno O freidora de aire.
// `type` se usa para variar el menú (no repetir tipo en dos comidas seguidas).

export const APPLIANCES = Object.freeze({
  placa: 'Placa / fuegos',
  horno: 'Horno',
  freidora: 'Freidora de aire',
  microondas: 'Microondas',
  'olla-lenta': 'Olla lenta',
});

export const RECIPE_TYPES = Object.freeze({
  legumbre: 'Legumbre',
  carne: 'Carne',
  pescado: 'Pescado',
  pasta: 'Pasta',
  arroz: 'Arroz',
  huevo: 'Huevo',
  verdura: 'Verdura',
});

function rec(id, name, type, time, needs, ingredients, steps, extra = {}) {
  return Object.freeze({
    id,
    name,
    type,
    time,
    needs: Object.freeze(needs.map((g) => Object.freeze([...g]))),
    ingredients: Object.freeze(ingredients.map(([ingId, qty]) => Object.freeze({ id: ingId, qty }))),
    steps: Object.freeze(steps),
    origin: 'base',
    mine: false,
    ...extra,
  });
}

const P = [['placa']];
const PH = [['placa'], ['horno']];
const H_OR_F = [['horno', 'freidora']];
const A = { cuisine: 'asiatica' };

const LIST = [
  rec('lentejas-verduras', 'Lentejas estofadas con verduras', 'legumbre', 50, [['placa', 'olla-lenta']], [
    ['lentejas', 80], ['zanahoria', 50], ['patata', 100], ['cebolla', 40], ['pimiento-verde', 30],
    ['ajo', 1], ['tomate-triturado', 50], ['pimenton', 2], ['aceite-oliva', 10],
  ], [
    'Pica la cebolla, el pimiento y el ajo y sofríelos en el aceite 8 minutos.',
    'Añade el pimentón, remueve 10 segundos y echa el tomate triturado.',
    'Incorpora las lentejas lavadas, la zanahoria en rodajas y la patata en trozos.',
    'Cubre con agua, sala y cuece a fuego suave 40 minutos hasta que estén tiernas.',
  ]),
  rec('lentejas-chorizo', 'Lentejas con chorizo', 'legumbre', 50, [['placa', 'olla-lenta']], [
    ['lentejas', 80], ['chorizo', 40], ['patata', 80], ['zanahoria', 40], ['cebolla', 40],
    ['ajo', 1], ['pimenton', 2], ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla y el ajo picados en el aceite.',
    'Añade el chorizo en rodajas y el pimentón y rehoga un minuto.',
    'Incorpora las lentejas, la zanahoria y la patata, cubre con agua y sala.',
    'Cuece a fuego suave unos 40 minutos.',
  ]),
  rec('garbanzos-espinacas', 'Garbanzos con espinacas', 'legumbre', 25, P, [
    ['garbanzos-cocidos', 200], ['espinacas', 100], ['ajo', 1], ['pimenton', 2], ['comino', 1],
    ['pan', 20], ['aceite-oliva', 15],
  ], [
    'Fríe el pan y el ajo en el aceite hasta que estén dorados y májalos con el comino y el pimentón.',
    'Saltea las espinacas en la misma sartén hasta que reduzcan.',
    'Añade los garbanzos escurridos, el majado y un vaso de agua.',
    'Cuece 10 minutos a fuego suave y rectifica de sal.',
  ]),
  rec('curry-garbanzos', 'Curry de garbanzos con arroz', 'legumbre', 30, P, [
    ['garbanzos-cocidos', 200], ['leche-coco', 100], ['tomate-triturado', 100], ['cebolla', 50],
    ['ajo', 1], ['curry', 3], ['arroz', 60], ['aceite-oliva', 10],
  ], [
    'Cuece el arroz en agua con sal 18 minutos y escúrrelo.',
    'Sofríe la cebolla y el ajo picados, añade el curry y remueve un minuto.',
    'Echa el tomate y la leche de coco y cuece 5 minutos.',
    'Añade los garbanzos escurridos, cuece 10 minutos más y sirve con el arroz.',
  ]),
  rec('tortilla-patatas', 'Tortilla de patatas', 'huevo', 40, P, [
    ['huevo', 2], ['patata', 200], ['cebolla', 50], ['aceite-oliva', 30],
  ], [
    'Pela y corta la patata y la cebolla en láminas finas.',
    'Pocha ambas en el aceite a fuego medio unos 20 minutos, sin que se doren.',
    'Escúrrelas y mézclalas con los huevos batidos y sal.',
    'Cuaja la tortilla en una sartén con un poco de aceite, dale la vuelta con un plato y termina.',
  ]),
  rec('arroz-pollo', 'Arroz con pollo', 'arroz', 45, P, [
    ['arroz', 80], ['pollo-muslos', 200], ['pimiento-rojo', 40], ['cebolla', 40],
    ['tomate-triturado', 50], ['ajo', 1], ['pimenton', 2], ['caldo-pollo', 250], ['aceite-oliva', 15],
  ], [
    'Dora el pollo troceado y salpimentado en el aceite y resérvalo.',
    'Sofríe la cebolla, el pimiento y el ajo picados; añade el pimentón y el tomate.',
    'Devuelve el pollo, añade el arroz y nácaralo un minuto.',
    'Vierte el caldo caliente y cuece 18 minutos. Deja reposar 5 minutos.',
  ]),
  rec('merluza-salsa-verde', 'Merluza en salsa verde con patatas', 'pescado', 30, P, [
    ['merluza', 180], ['patata', 150], ['ajo', 2], ['perejil', 5], ['harina', 5], ['aceite-oliva', 15],
  ], [
    'Cuece la patata en rodajas en agua con sal 15 minutos.',
    'Dora el ajo laminado en el aceite, añade la harina y remueve un minuto.',
    'Añade un vaso del agua de cocer las patatas y el perejil picado, removiendo hasta espesar.',
    'Incorpora la merluza y las patatas y cuece 5 o 6 minutos moviendo la cazuela.',
  ]),
  rec('pisto-huevo', 'Pisto con huevo', 'verdura', 45, P, [
    ['calabacin', 150], ['berenjena', 100], ['pimiento-rojo', 60], ['pimiento-verde', 40],
    ['cebolla', 60], ['tomate-triturado', 100], ['huevo', 1], ['aceite-oliva', 15],
  ], [
    'Pica toda la verdura en dados pequeños.',
    'Pocha la cebolla y los pimientos 10 minutos; añade la berenjena y el calabacín y cocina 15 minutos.',
    'Añade el tomate, sala y cuece 15 minutos más.',
    'Sirve con un huevo frito o a la plancha por encima.',
  ]),
  rec('fajitas-pollo', 'Fajitas de pollo', 'carne', 25, P, [
    ['pollo-pechuga', 150], ['tortillas-trigo', 2], ['pimiento-rojo', 60], ['pimiento-verde', 40],
    ['cebolla', 50], ['pimenton', 2], ['comino', 1], ['queso-rallado', 20], ['aceite-oliva', 10],
  ], [
    'Corta el pollo, los pimientos y la cebolla en tiras.',
    'Saltea la verdura a fuego fuerte 5 minutos y resérvala.',
    'Saltea el pollo con el pimentón, el comino y sal; mézclalo con la verdura.',
    'Calienta las tortillas, rellénalas y añade el queso.',
  ]),
  rec('macarrones-atun', 'Macarrones con tomate y atún', 'pasta', 20, P, [
    ['macarrones', 100], ['tomate-frito', 100], ['atun', 1], ['cebolla', 30], ['queso-rallado', 20],
    ['aceite-oliva', 5],
  ], [
    'Cuece los macarrones en agua con sal el tiempo del paquete.',
    'Sofríe la cebolla picada, añade el tomate frito y el atún escurrido.',
    'Mezcla con la pasta y sirve con el queso rallado.',
  ]),
  rec('espaguetis-bolonesa', 'Espaguetis a la boloñesa', 'pasta', 35, P, [
    ['espaguetis', 100], ['carne-picada', 100], ['tomate-triturado', 100], ['cebolla', 40],
    ['zanahoria', 30], ['ajo', 1], ['oregano', 1], ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla, la zanahoria y el ajo picados muy finos.',
    'Añade la carne, sala y dórala desmenuzándola.',
    'Echa el tomate y el orégano y cuece 20 minutos a fuego suave.',
    'Cuece la pasta y mézclala con la salsa.',
  ]),
  rec('pollo-horno-patatas', 'Pollo al horno con patatas', 'carne', 60, H_OR_F, [
    ['pollo-muslos', 250], ['patata', 200], ['cebolla', 50], ['limon', 0.25], ['ajo', 2],
    ['hierbas-provenzales', 1], ['aceite-oliva', 15],
  ], [
    'Corta las patatas y la cebolla en rodajas y colócalas en la base de la bandeja.',
    'Pon encima el pollo salpimentado, el ajo, las hierbas, el zumo de limón y el aceite.',
    'Hornea a 200 °C unos 50 minutos (o 30 a 35 minutos en freidora de aire a 190 °C), dando la vuelta a mitad.',
  ]),
  rec('salmon-verduras', 'Salmón a la plancha con verduras', 'pescado', 20, P, [
    ['salmon', 150], ['calabacin', 100], ['pimiento-rojo', 50], ['limon', 0.25], ['aceite-oliva', 10],
  ], [
    'Corta el calabacín y el pimiento en tiras y saltéalos con la mitad del aceite.',
    'Haz el salmón a la plancha con el resto del aceite, 3 o 4 minutos por cada lado.',
    'Sirve con unas gotas de limón.',
  ]),
  rec('sopa-fideos', 'Sopa de fideos con huevo', 'pasta', 15, P, [
    ['fideos', 40], ['caldo-pollo', 350], ['huevo', 1],
  ], [
    'Calienta el caldo hasta que hierva.',
    'Añade los fideos y cuécelos el tiempo del paquete.',
    'Cuece el huevo 10 minutos, pícalo y añádelo a la sopa.',
  ]),
  rec('crema-calabacin', 'Crema de calabacín', 'verdura', 30, P, [
    ['calabacin', 250], ['patata', 80], ['cebolla', 40], ['queso-crema', 20], ['aceite-oliva', 10],
  ], [
    'Pocha la cebolla en el aceite.',
    'Añade el calabacín y la patata troceados, cubre con agua justa y sala.',
    'Cuece 20 minutos, añade el queso crema y tritura hasta que quede fino.',
  ]),
  rec('ensalada-garbanzos', 'Ensalada de garbanzos', 'legumbre', 10, [], [
    ['garbanzos-cocidos', 150], ['tomate', 100], ['pepino', 80], ['cebolla', 20],
    ['pimiento-verde', 30], ['aceite-oliva', 15], ['vinagre', 5],
  ], [
    'Lava y escurre los garbanzos.',
    'Pica el tomate, el pepino, la cebolla y el pimiento en dados.',
    'Mézclalo todo y aliña con aceite, vinagre y sal.',
  ]),
  rec('huevos-rotos', 'Huevos rotos con patatas y pimientos', 'huevo', 30, [['placa', 'freidora']], [
    ['huevo', 2], ['patata', 200], ['pimiento-verde', 50], ['aceite-oliva', 30],
  ], [
    'Corta las patatas en bastones y fríelas (o hazlas en la freidora de aire 20 minutos a 200 °C).',
    'Fríe los pimientos en tiras.',
    'Fríe los huevos, ponlos sobre las patatas y los pimientos y rómpelos al servir.',
  ]),
  rec('arroz-cubana', 'Arroz a la cubana', 'arroz', 25, P, [
    ['arroz', 80], ['tomate-frito', 80], ['huevo', 1], ['platano', 1], ['aceite-oliva', 15],
  ], [
    'Cuece el arroz en agua con sal 18 minutos y escúrrelo.',
    'Calienta el tomate frito.',
    'Fríe el huevo y el plátano cortado a lo largo.',
    'Sirve el arroz con el tomate, el huevo y el plátano.',
  ]),
  rec('potaje-alubias', 'Potaje de alubias con verduras', 'legumbre', 30, [['placa', 'olla-lenta']], [
    ['alubias-cocidas', 200], ['patata', 80], ['zanahoria', 40], ['cebolla', 40], ['pimenton', 2],
    ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla picada, añade el pimentón y remueve.',
    'Añade la patata y la zanahoria troceadas, cubre con agua y cuece 15 minutos.',
    'Incorpora las alubias escurridas y cuece 5 minutos más.',
  ]),
  rec('judias-patatas', 'Judías verdes con patatas', 'verdura', 30, P, [
    ['judias-verdes', 200], ['patata', 150], ['ajo', 1], ['pimenton', 2], ['aceite-oliva', 15],
  ], [
    'Cuece las judías y la patata troceadas en agua con sal 20 minutos.',
    'Dora el ajo laminado en el aceite, aparta del fuego y añade el pimentón.',
    'Escurre la verdura y riégala con el refrito.',
  ]),
  rec('albondigas-salsa', 'Albóndigas en salsa con arroz', 'carne', 50, P, [
    ['carne-picada', 130], ['huevo', 0.25], ['pan-rallado', 15], ['cebolla', 40], ['ajo', 1],
    ['tomate-triturado', 100], ['harina', 5], ['arroz', 60], ['aceite-oliva', 15],
  ], [
    'Mezcla la carne con el huevo, el pan rallado, el ajo picado y sal. Forma bolas.',
    'Enharínalas y dóralas en el aceite. Resérvalas.',
    'En el mismo aceite pocha la cebolla, añade el tomate y cuece 10 minutos.',
    'Añade las albóndigas y un poco de agua y cuece 15 minutos. Sirve con arroz blanco.',
  ]),
  rec('pechuga-ensalada', 'Pechuga a la plancha con ensalada', 'carne', 15, P, [
    ['pollo-pechuga', 150], ['lechuga', 80], ['tomate', 100], ['aceite-oliva', 10], ['vinagre', 5],
  ], [
    'Salpimenta la pechuga y hazla a la plancha 4 o 5 minutos por cada lado.',
    'Prepara una ensalada con la lechuga y el tomate y alíñala.',
  ]),
  rec('revuelto-champinones', 'Revuelto de champiñones', 'huevo', 15, P, [
    ['huevo', 2], ['champinon', 150], ['ajo', 1], ['pan', 40], ['aceite-oliva', 10],
  ], [
    'Lamina los champiñones y el ajo y saltéalos en el aceite 6 minutos.',
    'Baja el fuego, añade los huevos batidos con sal y remueve hasta que cuajen jugosos.',
    'Sirve con el pan.',
  ]),
  rec('crema-calabaza', 'Crema de calabaza', 'verdura', 35, P, [
    ['calabaza', 250], ['patata', 80], ['cebolla', 40], ['zanahoria', 40], ['aceite-oliva', 10],
  ], [
    'Pocha la cebolla en el aceite.',
    'Añade la calabaza, la patata y la zanahoria troceadas, cubre con agua y sala.',
    'Cuece 25 minutos y tritura.',
  ]),
  rec('espaguetis-carbonara', 'Espaguetis carbonara', 'pasta', 20, P, [
    ['espaguetis', 100], ['bacon', 50], ['huevo', 1], ['queso-rallado', 20], ['nata', 50],
  ], [
    'Cuece la pasta en agua con sal.',
    'Dora el beicon en una sartén sin aceite.',
    'Bate el huevo con la nata y el queso.',
    'Fuera del fuego, mezcla la pasta caliente con el beicon y la mezcla de huevo, removiendo rápido.',
  ]),
  rec('arroz-tres-delicias', 'Arroz tres delicias', 'arroz', 30, P, [
    ['arroz', 80], ['guisantes', 40], ['jamon-cocido', 40], ['huevo', 1], ['zanahoria', 30],
    ['salsa-soja', 10], ['aceite-oliva', 10],
  ], [
    'Cuece el arroz y escúrrelo bien.',
    'Haz una tortilla fina con el huevo y córtala en tiras.',
    'Saltea la zanahoria en dados, los guisantes y el jamón.',
    'Añade el arroz, la tortilla y la soja y saltea 2 minutos a fuego fuerte.',
  ]),
  rec('hamburguesa-casera', 'Hamburguesa casera con ensalada', 'carne', 20, P, [
    ['carne-picada', 130], ['pan-hamburguesa', 1], ['queso-lonchas', 1], ['lechuga', 30],
    ['tomate', 50], ['cebolla', 20],
  ], [
    'Forma la hamburguesa con la carne salpimentada.',
    'Hazla a la plancha 3 o 4 minutos por cada lado y pon el queso encima al final.',
    'Monta el pan con la lechuga, el tomate, la cebolla y la carne.',
  ]),
  rec('pizza-casera', 'Pizza casera de jamón y champiñones', 'pasta', 25, [['horno']], [
    ['masa-pizza', 0.5], ['tomate-frito', 50], ['mozzarella', 60], ['jamon-cocido', 40],
    ['champinon', 40], ['oregano', 1],
  ], [
    'Precalienta el horno a 220 °C.',
    'Extiende la masa y cúbrela con el tomate, el jamón, los champiñones laminados y la mozzarella.',
    'Espolvorea orégano y hornea 12 a 15 minutos.',
  ]),
  rec('ensalada-pasta-atun', 'Ensalada de pasta con atún', 'pasta', 20, P, [
    ['macarrones', 80], ['atun', 1], ['tomate', 80], ['maiz', 30], ['aceitunas', 20], ['aceite-oliva', 10],
  ], [
    'Cuece la pasta, enfríala con agua fría y escúrrela.',
    'Mézclala con el tomate en dados, el atún, el maíz y las aceitunas.',
    'Aliña con aceite y sal.',
  ]),
  rec('sopa-castellana', 'Sopa castellana', 'huevo', 25, P, [
    ['pan', 40], ['ajo', 2], ['huevo', 1], ['pimenton', 2], ['jamon-serrano', 30],
    ['caldo-pollo', 300], ['aceite-oliva', 10],
  ], [
    'Dora el ajo laminado y el jamón en el aceite.',
    'Añade el pan en rebanadas finas y tuéstalo un poco.',
    'Fuera del fuego añade el pimentón, vierte el caldo y cuece 10 minutos.',
    'Escalfa el huevo en la sopa 3 minutos antes de servir.',
  ]),
  rec('tortilla-francesa-ensalada', 'Tortilla francesa con ensalada', 'huevo', 10, P, [
    ['huevo', 2], ['lechuga', 80], ['tomate', 100], ['aceite-oliva', 10],
  ], [
    'Bate los huevos con sal y cuájalos en una sartén con unas gotas de aceite.',
    'Sirve con la lechuga y el tomate aliñados.',
  ]),
  rec('patatas-riojana', 'Patatas a la riojana', 'carne', 45, P, [
    ['patata', 250], ['chorizo', 50], ['cebolla', 40], ['pimiento-rojo', 30], ['ajo', 1],
    ['pimenton', 3], ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla, el pimiento y el ajo picados.',
    'Añade el chorizo en rodajas y el pimentón.',
    'Incorpora la patata "chascada" en trozos, cubre con agua y sala.',
    'Cuece 25 a 30 minutos hasta que la patata esté tierna y el caldo espese.',
  ]),
  rec('berenjenas-rellenas', 'Berenjenas rellenas de carne', 'carne', 50, PH, [
    ['berenjena', 200], ['carne-picada', 80], ['cebolla', 40], ['tomate-frito', 50],
    ['queso-rallado', 25], ['aceite-oliva', 10],
  ], [
    'Parte la berenjena por la mitad, hazle cortes y ásala 20 minutos a 200 °C.',
    'Vacía la pulpa y pícala.',
    'Sofríe la cebolla, añade la carne, la pulpa y el tomate y cocina 10 minutos.',
    'Rellena las berenjenas, cubre con queso y gratina 10 minutos.',
  ]),
  rec('pollo-curry', 'Pollo al curry con arroz', 'carne', 30, P, [
    ['pollo-pechuga', 150], ['leche-coco', 80], ['curry', 3], ['cebolla', 40], ['arroz', 70],
    ['aceite-oliva', 10],
  ], [
    'Cuece el arroz en agua con sal.',
    'Dora el pollo en dados y resérvalo.',
    'Pocha la cebolla, añade el curry y la leche de coco y cuece 5 minutos.',
    'Devuelve el pollo, cuece 5 minutos más y sirve con el arroz.',
  ]),
  rec('arroz-verduras', 'Arroz con verduras', 'arroz', 40, P, [
    ['arroz', 80], ['calabacin', 80], ['pimiento-rojo', 50], ['guisantes', 40], ['cebolla', 40],
    ['tomate-triturado', 50], ['caldo-verduras', 250], ['pimenton', 1], ['aceite-oliva', 15],
  ], [
    'Sofríe la cebolla, el pimiento y el calabacín en dados.',
    'Añade el pimentón y el tomate y cocina 3 minutos.',
    'Incorpora el arroz y los guisantes, vierte el caldo caliente y cuece 18 minutos.',
  ]),
  rec('ensaladilla-rusa', 'Ensaladilla rusa', 'verdura', 35, P, [
    ['patata', 200], ['zanahoria', 40], ['guisantes', 30], ['huevo', 1], ['atun', 1],
    ['mayonesa', 30], ['aceitunas', 10],
  ], [
    'Cuece la patata y la zanahoria en dados 15 minutos; añade los guisantes los últimos 5.',
    'Cuece el huevo 10 minutos y pícalo.',
    'Deja enfriar y mezcla todo con el atún y la mayonesa. Decora con aceitunas.',
  ]),
  rec('tofu-verduras', 'Salteado de tofu y verduras con arroz', 'verdura', 25, P, [
    ['tofu', 125], ['pimiento-rojo', 50], ['calabacin', 80], ['cebolla', 40], ['salsa-soja', 15],
    ['arroz', 70], ['aceite-oliva', 10],
  ], [
    'Cuece el arroz.',
    'Dora el tofu en dados en el aceite y resérvalo.',
    'Saltea la verdura en tiras a fuego fuerte 5 minutos.',
    'Añade el tofu y la soja, saltea un minuto y sirve con el arroz.',
  ]),
  rec('lomo-pimientos', 'Lomo con pimientos y patatas', 'carne', 30, P, [
    ['lomo-cerdo', 150], ['pimiento-verde', 80], ['patata', 150], ['ajo', 1], ['aceite-oliva', 15],
  ], [
    'Fríe o asa las patatas en rodajas.',
    'Fríe los pimientos a fuego medio hasta que estén blandos.',
    'Haz el lomo a la plancha con el ajo y sal y sirve con la guarnición.',
  ]),
  rec('huevos-flamenca', 'Huevos a la flamenca', 'huevo', 30, P, [
    ['huevo', 2], ['tomate-frito', 100], ['guisantes', 30], ['chorizo', 30], ['patata', 100],
    ['aceite-oliva', 15],
  ], [
    'Fríe la patata en dados y el chorizo en rodajas.',
    'Añade el tomate y los guisantes y calienta 5 minutos.',
    'Casca los huevos encima, tapa y cuece hasta que la clara cuaje.',
  ]),
  rec('cuscus-verduras', 'Cuscús con verduras y garbanzos', 'legumbre', 20, P, [
    ['cuscus', 70], ['garbanzos-cocidos', 100], ['calabacin', 80], ['zanahoria', 40], ['cebolla', 30],
    ['comino', 1], ['aceite-oliva', 10],
  ], [
    'Hidrata el cuscús con el mismo volumen de agua hirviendo con sal, tapado 5 minutos.',
    'Saltea la cebolla, la zanahoria y el calabacín en dados con el comino.',
    'Añade los garbanzos y mezcla con el cuscús suelto con un tenedor.',
  ]),
  // Ampliación del recetario (v0.5): recetas escritas para esta app, solo con
  // ingredientes del catálogo.
  rec('alubias-chorizo', 'Alubias con chorizo', 'legumbre', 25, P, [
    ['alubias-cocidas', 200], ['chorizo', 40], ['cebolla', 50], ['pimiento-rojo', 40],
    ['ajo', 1], ['tomate-triturado', 50], ['pimenton', 2], ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla, el pimiento y el ajo picados en el aceite 8 minutos.',
    'Añade el chorizo en rodajas y el pimentón y rehoga un minuto.',
    'Echa el tomate triturado y cuece 5 minutos.',
    'Incorpora las alubias escurridas y un vaso de agua y cuece 10 minutos a fuego suave.',
  ]),
  rec('garbanzos-chorizo', 'Garbanzos guisados con chorizo y patata', 'legumbre', 35, P, [
    ['garbanzos-cocidos', 180], ['chorizo', 40], ['patata', 120], ['zanahoria', 40],
    ['cebolla', 40], ['ajo', 1], ['pimenton', 2], ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla y el ajo picados en el aceite.',
    'Añade el chorizo en rodajas y el pimentón y rehoga un minuto.',
    'Incorpora la patata en trozos y la zanahoria en rodajas, cubre con agua y sala.',
    'Cuece 15 minutos, añade los garbanzos escurridos y cuece 10 minutos más.',
  ]),
  rec('lentejas-arroz', 'Lentejas con arroz', 'legumbre', 50, [['placa', 'olla-lenta']], [
    ['lentejas', 70], ['arroz', 30], ['cebolla', 50], ['pimiento-rojo', 40], ['ajo', 1],
    ['comino', 1], ['pimenton', 2], ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla, el pimiento y el ajo picados en el aceite.',
    'Añade el comino y el pimentón, remueve unos segundos y echa las lentejas lavadas.',
    'Cubre con agua, sala y cuece 25 minutos a fuego suave.',
    'Añade el arroz y un poco más de agua si hace falta y cuece 18 minutos más.',
  ]),
  rec('ensalada-lentejas', 'Ensalada de lentejas', 'legumbre', 35, P, [
    ['lentejas', 70], ['tomate', 100], ['pepino', 60], ['pimiento-rojo', 40], ['cebolla', 20],
    ['aceite-oliva', 15], ['vinagre', 5],
  ], [
    'Cuece las lentejas en agua con sal unos 25 minutos, sin que se deshagan, y escúrrelas.',
    'Deja que se templen y pica el tomate, el pepino, el pimiento y la cebolla.',
    'Mézclalo todo y aliña con aceite, vinagre y sal.',
  ]),
  rec('garbanzos-calabaza', 'Garbanzos guisados con calabaza', 'legumbre', 30, P, [
    ['garbanzos-cocidos', 180], ['calabaza', 150], ['cebolla', 50], ['ajo', 1],
    ['tomate-triturado', 50], ['comino', 1], ['pimenton', 2], ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla y el ajo picados en el aceite.',
    'Añade el comino, el pimentón y el tomate y cuece 3 minutos.',
    'Incorpora la calabaza en dados, cubre con agua, sala y cuece 15 minutos.',
    'Añade los garbanzos escurridos y cuece 5 minutos más.',
  ]),
  rec('chili-carne-alubias', 'Chili de carne con alubias y arroz', 'legumbre', 35, P, [
    ['alubias-cocidas', 120], ['carne-picada', 80], ['tomate-triturado', 100], ['cebolla', 50],
    ['pimiento-rojo', 40], ['comino', 1], ['pimenton', 2], ['arroz', 50], ['aceite-oliva', 10],
  ], [
    'Cuece el arroz en agua con sal 18 minutos y escúrrelo.',
    'Sofríe la cebolla y el pimiento picados, añade la carne y dórala.',
    'Añade el comino, el pimentón y el tomate y cuece 10 minutos.',
    'Incorpora las alubias escurridas, cuece 5 minutos más y sirve con el arroz.',
  ]),
  rec('ensalada-alubias-atun', 'Ensalada de alubias con atún', 'legumbre', 10, [], [
    ['alubias-cocidas', 150], ['atun', 1], ['tomate', 100], ['cebolla', 20],
    ['pimiento-verde', 30], ['aceite-oliva', 15], ['vinagre', 5],
  ], [
    'Lava y escurre las alubias.',
    'Pica el tomate, la cebolla y el pimiento y mézclalos con las alubias y el atún escurrido.',
    'Aliña con aceite, vinagre y sal.',
  ]),
  rec('macarrones-chorizo', 'Macarrones gratinados con chorizo', 'pasta', 30, PH, [
    ['macarrones', 90], ['chorizo', 35], ['tomate-frito', 80], ['cebolla', 40],
    ['queso-rallado', 25], ['aceite-oliva', 5],
  ], [
    'Cuece los macarrones en agua con sal según el paquete y escúrrelos.',
    'Sofríe la cebolla picada y el chorizo en dados, y añade el tomate frito.',
    'Mezcla la pasta con la salsa en una fuente y cúbrela con el queso.',
    'Gratina en el horno a 220 °C unos 8 minutos.',
  ]),
  rec('espaguetis-ajillo-champinones', 'Espaguetis al ajillo con champiñones', 'pasta', 20, P, [
    ['espaguetis', 90], ['champinon', 100], ['ajo', 2], ['perejil', 3], ['aceite-oliva', 15],
  ], [
    'Cuece los espaguetis en agua con sal según el paquete.',
    'Dora el ajo laminado en el aceite y añade los champiñones laminados.',
    'Saltea 5 minutos, sala y añade el perejil picado.',
    'Mezcla con la pasta escurrida y un chorrito del agua de cocción.',
  ]),
  rec('fideua-merluza', 'Fideuá de merluza', 'pasta', 30, P, [
    ['fideos', 90], ['merluza', 100], ['tomate-triturado', 40], ['ajo', 1], ['pimenton', 1],
    ['caldo-verduras', 250], ['aceite-oliva', 15],
  ], [
    'Tuesta los fideos en el aceite en una paellera o sartén ancha hasta que estén dorados y apártalos.',
    'Sofríe el ajo picado, añade el pimentón y el tomate y cuece 3 minutos.',
    'Echa el caldo caliente y los fideos y cuece 8 minutos.',
    'Añade la merluza en trozos y cuece 4 minutos más, hasta que se absorba el caldo.',
  ]),
  rec('macarrones-calabacin-bacon', 'Macarrones con calabacín y beicon', 'pasta', 20, P, [
    ['macarrones', 90], ['calabacin', 120], ['bacon', 30], ['nata', 50], ['queso-rallado', 15],
    ['aceite-oliva', 5],
  ], [
    'Cuece los macarrones en agua con sal según el paquete.',
    'Dora el beicon en una sartén con el aceite y añade el calabacín en dados.',
    'Saltea 6 minutos, añade la nata y deja que espese 2 minutos.',
    'Mezcla con la pasta escurrida y el queso.',
  ]),
  rec('ensalada-pasta-mediterranea', 'Ensalada de pasta mediterránea', 'pasta', 20, P, [
    ['macarrones', 80], ['tomate', 100], ['pepino', 60], ['aceitunas', 20], ['mozzarella', 50],
    ['oregano', 1], ['aceite-oliva', 15],
  ], [
    'Cuece la pasta en agua con sal, escúrrela y enfríala con agua fría.',
    'Pica el tomate, el pepino y la mozzarella.',
    'Mézclalo todo con las aceitunas y aliña con aceite, orégano y sal.',
  ]),
  rec('espaguetis-salmon', 'Espaguetis con salmón y nata', 'pasta', 20, P, [
    ['espaguetis', 90], ['salmon', 80], ['nata', 60], ['cebolla', 30], ['aceite-oliva', 5],
  ], [
    'Cuece los espaguetis en agua con sal según el paquete.',
    'Sofríe la cebolla picada, añade el salmón en dados y cocina 3 minutos.',
    'Echa la nata, salpimienta y deja que espese 2 minutos.',
    'Mezcla con la pasta escurrida.',
  ]),
  rec('pizza-verduras', 'Pizza de verduras', 'pasta', 25, [['horno']], [
    ['masa-pizza', 0.5], ['tomate-frito', 50], ['mozzarella', 60], ['calabacin', 50],
    ['pimiento-rojo', 30], ['champinon', 30], ['oregano', 1],
  ], [
    'Precalienta el horno a 220 °C.',
    'Extiende la masa y cúbrela con el tomate, las verduras en láminas finas y la mozzarella.',
    'Espolvorea orégano y hornea 12 a 15 minutos.',
  ]),
  rec('arroz-horno', 'Arroz al horno', 'arroz', 60, PH, [
    ['arroz', 80], ['lomo-cerdo', 60], ['chorizo', 30], ['garbanzos-cocidos', 60], ['patata', 60],
    ['tomate', 60], ['ajo', 2], ['pimenton', 1], ['caldo-pollo', 200], ['aceite-oliva', 15],
  ], [
    'Precalienta el horno a 220 °C.',
    'Dora en una cazuela apta para horno la patata en rodajas, el lomo en trozos y el chorizo, y aparta la patata.',
    'Añade el arroz y el pimentón, remueve un minuto y reparte los garbanzos.',
    'Coloca encima la patata, el tomate en rodajas y los ajos, y echa el caldo hirviendo.',
    'Hornea 20 minutos y deja reposar 5 minutos antes de servir.',
  ]),
  rec('arroz-caldoso-merluza', 'Arroz caldoso con merluza', 'arroz', 35, P, [
    ['arroz', 70], ['merluza', 100], ['tomate-triturado', 50], ['cebolla', 40],
    ['pimiento-rojo', 40], ['ajo', 1], ['pimenton', 1], ['caldo-verduras', 400], ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla, el pimiento y el ajo picados en el aceite.',
    'Añade el pimentón y el tomate y cuece 3 minutos.',
    'Echa el arroz, remueve y añade el caldo caliente. Cuece 15 minutos.',
    'Incorpora la merluza en trozos y cuece 4 minutos más. Debe quedar con caldo.',
  ]),
  rec('arroz-champinones', 'Arroz cremoso de champiñones', 'arroz', 30, P, [
    ['arroz', 80], ['champinon', 100], ['cebolla', 40], ['caldo-verduras', 300],
    ['queso-rallado', 20], ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla picada en el aceite y añade los champiñones laminados.',
    'Incorpora el arroz y remueve un minuto.',
    'Ve añadiendo el caldo caliente poco a poco, sin dejar de remover, durante unos 18 minutos.',
    'Apaga el fuego, añade el queso y remueve hasta que quede cremoso.',
  ]),
  rec('pollo-ajillo', 'Pollo al ajillo con patatas', 'carne', 40, P, [
    ['pollo-muslos', 250], ['patata', 180], ['ajo', 3], ['perejil', 3], ['aceite-oliva', 20],
  ], [
    'Corta el pollo en trozos, salpimiéntalo y dóralo en el aceite a fuego medio unos 15 minutos.',
    'Añade los ajos enteros machacados y un vaso de agua y cuece tapado 10 minutos.',
    'Mientras, fríe o asa las patatas en dados.',
    'Destapa, deja reducir la salsa, espolvorea perejil y sirve con las patatas.',
  ]),
  rec('pollo-guisado', 'Pollo guisado con verduras', 'carne', 45, [['placa', 'olla-lenta']], [
    ['pollo-muslos', 250], ['patata', 150], ['zanahoria', 50], ['cebolla', 50], ['guisantes', 40],
    ['tomate-triturado', 50], ['caldo-pollo', 200], ['aceite-oliva', 10],
  ], [
    'Dora el pollo salpimentado en el aceite y apártalo.',
    'Sofríe la cebolla picada y la zanahoria en rodajas, y añade el tomate.',
    'Vuelve a poner el pollo, añade la patata en trozos y el caldo y cuece 25 minutos.',
    'Añade los guisantes y cuece 5 minutos más.',
  ]),
  rec('pechuga-empanada', 'Pechuga empanada con ensalada', 'carne', 25, P, [
    ['pollo-pechuga', 150], ['huevo', 1], ['pan-rallado', 30], ['lechuga', 60], ['tomate', 80],
    ['aceite-oliva', 25],
  ], [
    'Corta la pechuga en filetes finos y sálalos.',
    'Pásalos por huevo batido y pan rallado.',
    'Fríelos en el aceite caliente 2 o 3 minutos por cada lado y escúrrelos en papel.',
    'Sirve con la lechuga y el tomate aliñados.',
  ]),
  rec('lomo-champinones-nata', 'Lomo con champiñones a la crema', 'carne', 25, P, [
    ['lomo-cerdo', 150], ['champinon', 80], ['cebolla', 40], ['nata', 60], ['arroz', 50],
    ['aceite-oliva', 10],
  ], [
    'Cuece el arroz en agua con sal 18 minutos y escúrrelo.',
    'Dora el lomo en tiras en el aceite y apártalo.',
    'Sofríe la cebolla picada y los champiñones laminados 5 minutos.',
    'Vuelve a poner el lomo, añade la nata, cuece 3 minutos y sirve con el arroz.',
  ]),
  rec('pastel-patata-carne', 'Pastel de patata y carne', 'carne', 50, PH, [
    ['carne-picada', 120], ['patata', 250], ['cebolla', 50], ['tomate-frito', 50],
    ['queso-rallado', 20], ['aceite-oliva', 15],
  ], [
    'Cuece las patatas peladas en agua con sal 20 minutos y cháfalas con un poco de aceite y sal.',
    'Sofríe la cebolla picada, añade la carne, dórala y mézclala con el tomate frito.',
    'Pon la carne en una fuente, cúbrela con el puré y espolvorea el queso.',
    'Gratina a 220 °C unos 10 minutos.',
  ]),
  rec('calabacines-rellenos', 'Calabacines rellenos de carne', 'carne', 45, PH, [
    ['calabacin', 250], ['carne-picada', 100], ['cebolla', 40], ['tomate-frito', 50],
    ['queso-rallado', 20], ['aceite-oliva', 10],
  ], [
    'Parte los calabacines a lo largo, vacíalos y hornéalos 10 minutos a 200 °C.',
    'Sofríe la cebolla y la pulpa del calabacín picadas, añade la carne y dórala.',
    'Mezcla con el tomate frito y rellena los calabacines.',
    'Cubre con queso y hornea 15 minutos.',
  ]),
  rec('pimientos-rellenos', 'Pimientos rellenos de arroz y carne', 'carne', 60, PH, [
    ['pimiento-rojo', 250], ['carne-picada', 80], ['arroz', 40], ['cebolla', 40],
    ['tomate-frito', 60], ['aceite-oliva', 10],
  ], [
    'Cuece el arroz 10 minutos y escúrrelo.',
    'Sofríe la cebolla picada, añade la carne, dórala y mézclala con el arroz y la mitad del tomate.',
    'Quita la tapa y las semillas a los pimientos y rellénalos.',
    'Colócalos en una fuente con el resto del tomate y hornea a 190 °C unos 40 minutos.',
  ]),
  rec('burritos-carne', 'Burritos de carne y alubias', 'carne', 25, P, [
    ['tortillas-trigo', 2], ['carne-picada', 80], ['alubias-cocidas', 80], ['cebolla', 40],
    ['pimiento-rojo', 40], ['tomate-triturado', 50], ['comino', 1], ['queso-rallado', 20],
    ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla y el pimiento en tiras, añade la carne y dórala.',
    'Añade el comino, el tomate y las alubias escurridas y cuece 8 minutos.',
    'Calienta las tortillas en una sartén.',
    'Rellénalas con la carne y el queso y enróllalas.',
  ]),
  rec('brochetas-pollo-cuscus', 'Brochetas de pollo con cuscús', 'carne', 25, [['placa', 'horno', 'freidora']], [
    ['pollo-pechuga', 150], ['pimiento-rojo', 50], ['cebolla', 40], ['cuscus', 60], ['comino', 1],
    ['limon', 0.25], ['aceite-oliva', 15],
  ], [
    'Corta el pollo, el pimiento y la cebolla en trozos y alíñalos con comino, limón, sal y la mitad del aceite.',
    'Ensártalos en brochetas y hazlos a la plancha, al horno o en la freidora unos 12 minutos, dándoles la vuelta.',
    'Hidrata el cuscús con el mismo volumen de agua hirviendo con sal y el resto del aceite, tapado 5 minutos.',
    'Suelta el cuscús con un tenedor y sirve con las brochetas.',
  ]),
  rec('pollo-limon', 'Pollo al limón con arroz', 'carne', 25, P, [
    ['pollo-pechuga', 150], ['limon', 0.5], ['ajo', 1], ['arroz', 60], ['perejil', 2],
    ['aceite-oliva', 10],
  ], [
    'Cuece el arroz en agua con sal 18 minutos y escúrrelo.',
    'Dora el pollo en dados en el aceite con el ajo picado.',
    'Añade el zumo de limón y un chorrito de agua y deja reducir 3 minutos.',
    'Espolvorea perejil y sirve con el arroz.',
  ]),
  rec('merluza-romana', 'Merluza rebozada con ensalada', 'pescado', 20, P, [
    ['merluza', 150], ['huevo', 1], ['harina', 20], ['lechuga', 60], ['tomate', 80],
    ['aceite-oliva', 25],
  ], [
    'Sala la merluza descongelada y sécala con papel.',
    'Pásala por harina y huevo batido.',
    'Fríela en el aceite caliente 2 o 3 minutos por cada lado.',
    'Sirve con la lechuga y el tomate aliñados.',
  ]),
  rec('salmon-horno-patatas', 'Salmón al horno con patatas', 'pescado', 45, H_OR_F, [
    ['salmon', 150], ['patata', 200], ['cebolla', 40], ['limon', 0.25], ['aceite-oliva', 15],
  ], [
    'Corta las patatas y la cebolla en rodajas finas, alíñalas con aceite y sal y hornéalas a 200 °C 25 minutos.',
    'Coloca el salmón encima, con sal y unas gotas de limón.',
    'Hornea 12 minutos más (o hazlo todo en la freidora de aire a 190 °C, reduciendo los tiempos).',
  ]),
  rec('patatas-merluza', 'Patatas guisadas con merluza', 'pescado', 35, P, [
    ['patata', 200], ['merluza', 120], ['cebolla', 40], ['pimiento-verde', 40],
    ['tomate-triturado', 40], ['ajo', 1], ['pimenton', 1], ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla, el pimiento y el ajo picados en el aceite.',
    'Añade el pimentón y el tomate y remueve un minuto.',
    'Incorpora la patata en trozos cascados, cubre con agua, sala y cuece 20 minutos.',
    'Añade la merluza en trozos y cuece 5 minutos más.',
  ]),
  rec('merluza-horno-verduras', 'Merluza al horno con verduras', 'pescado', 40, H_OR_F, [
    ['merluza', 150], ['patata', 150], ['cebolla', 40], ['pimiento-rojo', 50], ['tomate', 60],
    ['aceite-oliva', 15],
  ], [
    'Corta la patata, la cebolla y el pimiento en rodajas finas, alíñalos y hornéalos a 200 °C 20 minutos.',
    'Coloca encima la merluza salada y el tomate en rodajas.',
    'Hornea 12 minutos más.',
  ]),
  rec('ensalada-campera', 'Ensalada campera', 'pescado', 30, P, [
    ['patata', 200], ['huevo', 1], ['atun', 1], ['tomate', 80], ['pimiento-verde', 30],
    ['cebolla', 20], ['aceitunas', 15], ['aceite-oliva', 15], ['vinagre', 5],
  ], [
    'Cuece las patatas en trozos 15 minutos y el huevo 10 minutos. Enfríalos.',
    'Pica el tomate, el pimiento y la cebolla.',
    'Mézclalo todo con el atún, las aceitunas y el huevo en trozos, y aliña con aceite, vinagre y sal.',
  ]),
  rec('tortilla-calabacin', 'Tortilla de calabacín y cebolla', 'huevo', 30, P, [
    ['huevo', 2], ['calabacin', 150], ['cebolla', 50], ['aceite-oliva', 15],
  ], [
    'Pocha la cebolla y el calabacín en dados en el aceite a fuego suave 15 minutos.',
    'Bate los huevos con sal y mézclalos con la verdura escurrida.',
    'Cuaja la tortilla en una sartén pequeña por ambos lados.',
  ]),
  rec('huevos-rellenos', 'Huevos rellenos de atún con ensalada', 'huevo', 20, P, [
    ['huevo', 2], ['atun', 1], ['mayonesa', 20], ['tomate-frito', 15], ['lechuga', 60],
    ['tomate', 60],
  ], [
    'Cuece los huevos 10 minutos, enfríalos y pélalos.',
    'Pártelos por la mitad y mezcla las yemas con el atún, el tomate frito y la mitad de la mayonesa.',
    'Rellena las claras y cubre con el resto de la mayonesa.',
    'Sirve con la lechuga y el tomate.',
  ]),
  rec('revuelto-espinacas', 'Revuelto de espinacas y ajos', 'huevo', 15, P, [
    ['huevo', 2], ['espinacas', 120], ['ajo', 2], ['pan', 40], ['aceite-oliva', 10],
  ], [
    'Dora el ajo laminado en el aceite.',
    'Añade las espinacas y saltéalas hasta que reduzcan.',
    'Echa los huevos batidos con sal y remueve a fuego suave hasta que cuajen.',
    'Sirve con el pan.',
  ]),
  rec('huevos-plato', 'Huevos al plato con guisantes y jamón', 'huevo', 20, [['horno', 'placa']], [
    ['huevo', 2], ['guisantes', 60], ['jamon-serrano', 25], ['tomate-frito', 60],
    ['pan', 40], ['aceite-oliva', 5],
  ], [
    'Saltea el jamón y los guisantes en el aceite 3 minutos y añade el tomate frito.',
    'Reparte la mezcla en una cazuelita y casca encima los huevos.',
    'Hornea a 200 °C unos 8 minutos, o tapa y cuaja en el fuego, hasta que la clara esté hecha.',
    'Sirve con el pan.',
  ]),
  rec('gazpacho', 'Gazpacho con picatostes', 'verdura', 15, [], [
    ['tomate', 300], ['pepino', 60], ['pimiento-verde', 40], ['ajo', 1], ['pan', 50],
    ['aceite-oliva', 20], ['vinagre', 10],
  ], [
    'Tritura el tomate, el pepino, el pimiento, el ajo y la mitad del pan con el aceite, el vinagre y sal.',
    'Cuélalo si quieres una textura más fina y enfríalo en la nevera.',
    'Sirve con el resto del pan en dados, tostado si quieres.',
  ]),
  rec('salmorejo', 'Salmorejo con huevo y jamón', 'verdura', 20, [], [
    ['tomate', 300], ['pan', 70], ['ajo', 1], ['aceite-oliva', 25], ['huevo', 1],
    ['jamon-serrano', 20],
  ], [
    'Tritura el tomate con el pan, el ajo y sal hasta que quede fino.',
    'Añade el aceite poco a poco sin dejar de triturar.',
    'Cuece el huevo 10 minutos y pícalo.',
    'Sirve el salmorejo frío con el huevo y el jamón por encima.',
  ]),
  rec('menestra-verduras', 'Menestra de verduras', 'verdura', 30, P, [
    ['judias-verdes', 100], ['guisantes', 60], ['zanahoria', 60], ['patata', 120], ['cebolla', 40],
    ['ajo', 1], ['aceite-oliva', 15],
  ], [
    'Cuece la patata y la zanahoria en trozos y las judías troceadas en agua con sal 15 minutos.',
    'Añade los guisantes y cuece 5 minutos más. Escurre.',
    'Sofríe la cebolla y el ajo picados en el aceite.',
    'Saltea las verduras en el sofrito 3 minutos.',
  ]),
  rec('crema-zanahoria', 'Crema de zanahoria', 'verdura', 30, P, [
    ['zanahoria', 200], ['patata', 80], ['cebolla', 50], ['caldo-verduras', 250],
    ['pan', 30], ['aceite-oliva', 10],
  ], [
    'Sofríe la cebolla picada en el aceite.',
    'Añade la zanahoria y la patata en trozos y el caldo.',
    'Cuece 20 minutos y tritura hasta que quede fina.',
    'Sirve con el pan tostado en dados.',
  ]),
  rec('berenjenas-parmesana', 'Berenjenas gratinadas con tomate y queso', 'verdura', 40, [['horno']], [
    ['berenjena', 250], ['tomate-frito', 80], ['mozzarella', 60], ['queso-rallado', 15],
    ['oregano', 1], ['aceite-oliva', 15],
  ], [
    'Corta la berenjena en rodajas, píntala con aceite y sal y hornéala a 200 °C 15 minutos.',
    'En una fuente, alterna capas de berenjena, tomate y mozzarella.',
    'Termina con queso rallado y orégano y hornea 15 minutos más.',
  ]),
  rec('quesadillas-verduras', 'Quesadillas de verduras', 'verdura', 20, P, [
    ['tortillas-trigo', 2], ['mozzarella', 60], ['pimiento-rojo', 50], ['cebolla', 40],
    ['champinon', 50], ['aceite-oliva', 10],
  ], [
    'Saltea la cebolla, el pimiento en tiras y los champiñones laminados en el aceite 6 minutos.',
    'Reparte las verduras y la mozzarella sobre una tortilla y tápala con la otra.',
    'Dórala en una sartén 2 o 3 minutos por cada lado y córtala en triángulos.',
  ]),
  rec('hamburguesa-lentejas', 'Hamburguesa de lentejas', 'legumbre', 50, P, [
    ['lentejas', 60], ['zanahoria', 40], ['cebolla', 30], ['pan-rallado', 20], ['huevo', 0.5],
    ['comino', 1], ['pan-hamburguesa', 1], ['lechuga', 30], ['tomate', 50], ['aceite-oliva', 15],
  ], [
    'Cuece las lentejas en agua con sal 25 minutos y escúrrelas bien.',
    'Chafa las lentejas con la zanahoria rallada, la cebolla picada, el huevo, el pan rallado, el comino y sal.',
    'Forma las hamburguesas y dóralas en el aceite 3 minutos por cada lado.',
    'Sirve en el pan con la lechuga y el tomate.',
  ]),
  // Cocina asiática de diario (v0.6). `cuisine` alimenta el filtro "Asiáticas".
  rec('pollo-brocoli-ostras', 'Pollo salteado con brócoli y salsa de ostras', 'carne', 25, P, [
    ['pollo-pechuga', 130], ['brocoli', 120], ['cebolla', 40], ['ajo', 1], ['jengibre', 5],
    ['salsa-ostras', 20], ['salsa-soja', 10], ['maicena', 3], ['arroz-jazmin', 70], ['aceite-oliva', 10],
  ], [
    'Cuece el arroz en agua con sal unos 12 minutos y escúrrelo.',
    'Mezcla la salsa de ostras, la soja, la maicena y 4 cucharadas de agua.',
    'Saltea el pollo en tiras en el aceite muy caliente 4 minutos y apártalo.',
    'Saltea la cebolla, el ajo, el jengibre picado y el brócoli en ramitos 4 minutos con un chorrito de agua.',
    'Vuelve a poner el pollo, añade la salsa y remueve 1 minuto hasta que espese. Sirve con el arroz.',
  ], A),
  rec('fideos-arroz-gambas', 'Fideos de arroz salteados con gambas', 'pasta', 20, P, [
    ['fideos-arroz', 80], ['gambas', 80], ['huevo', 1], ['cebolleta', 20], ['cacahuetes', 15],
    ['salsa-soja', 10], ['azucar', 5], ['limon', 0.25], ['aceite-oliva', 10],
  ], [
    'Hidrata los fideos en agua caliente según el paquete y escúrrelos.',
    'Mezcla la soja, el azúcar y el zumo de limón.',
    'Saltea las gambas en el aceite 2 minutos, apártalas a un lado y cuaja el huevo batido en el hueco.',
    'Añade los fideos y la salsa y saltea 2 minutos.',
    'Sirve con la cebolleta picada y los cacahuetes troceados.',
  ], A),
  rec('arroz-frito-kimchi', 'Arroz frito con kimchi y huevo', 'arroz', 20, P, [
    ['arroz-jazmin', 80], ['kimchi', 80], ['huevo', 1], ['cebolleta', 20], ['gochujang', 10],
    ['aceite-sesamo', 5], ['aceite-oliva', 10],
  ], [
    'Cuece el arroz, escúrrelo y déjalo enfriar (mejor si es del día anterior).',
    'Saltea el kimchi picado en el aceite de oliva 3 minutos.',
    'Añade el arroz y el gochujang y saltea 4 minutos a fuego fuerte.',
    'Fríe el huevo aparte y sírvelo encima con la cebolleta y unas gotas de aceite de sésamo.',
  ], A),
  rec('pollo-gochujang', 'Pollo picante con gochujang y arroz', 'carne', 30, [['placa', 'horno', 'freidora']], [
    ['pollo-muslos', 220], ['gochujang', 20], ['salsa-soja', 10], ['azucar', 5], ['ajo', 1],
    ['jengibre', 5], ['cebolleta', 15], ['arroz-jazmin', 70], ['aceite-sesamo', 5],
  ], [
    'Mezcla el gochujang, la soja, el azúcar, el ajo y el jengibre rallados y el aceite de sésamo.',
    'Unta el pollo con la mitad de la salsa.',
    'Hazlo en la sartén tapado 20 minutos, en el horno a 200 °C 30 minutos o en la freidora a 190 °C 20 minutos.',
    'Pinta con el resto de la salsa al final. Sirve con el arroz cocido y la cebolleta picada.',
  ], A),
  rec('curry-rojo-pollo', 'Curry rojo de pollo con leche de coco', 'carne', 25, P, [
    ['pollo-pechuga', 130], ['pasta-curry-rojo', 15], ['leche-coco', 120], ['pimiento-rojo', 60],
    ['calabacin', 60], ['arroz-jazmin', 70], ['aceite-oliva', 5],
  ], [
    'Cuece el arroz en agua con sal unos 12 minutos y escúrrelo.',
    'Sofríe la pasta de curry en el aceite 1 minuto y añade la leche de coco.',
    'Incorpora el pollo en dados y cuece 5 minutos.',
    'Añade el pimiento y el calabacín en tiras y cuece 6 minutos más. Sirve con el arroz.',
  ], A),
  rec('tofu-brocoli-sesamo', 'Tofu salteado con brócoli y sésamo', 'verdura', 25, P, [
    ['tofu', 125], ['brocoli', 120], ['salsa-soja', 15], ['azucar', 5], ['ajo', 1], ['jengibre', 5],
    ['maicena', 8], ['arroz-jazmin', 70], ['aceite-sesamo', 5], ['aceite-oliva', 10],
  ], [
    'Cuece el arroz y escúrrelo.',
    'Seca el tofu, córtalo en dados, rebózalo en la maicena y dóralo en el aceite de oliva. Apártalo.',
    'Saltea el brócoli con el ajo y el jengibre picados y un chorrito de agua 4 minutos.',
    'Añade la soja, el azúcar y el tofu, saltea 1 minuto y termina con el aceite de sésamo. Sirve con el arroz.',
  ], A),
  rec('yakisoba-cerdo', 'Yakisoba de cerdo y verduras', 'pasta', 20, P, [
    ['noodles', 90], ['lomo-cerdo', 80], ['repollo', 80], ['zanahoria', 40], ['cebolla', 40],
    ['salsa-soja', 15], ['salsa-ostras', 10], ['azucar', 3], ['aceite-oliva', 10],
  ], [
    'Cuece los noodles según el paquete y escúrrelos.',
    'Saltea el cerdo en tiras en el aceite muy caliente 3 minutos.',
    'Añade la cebolla, la zanahoria y el repollo en tiras finas y saltea 4 minutos.',
    'Incorpora los noodles, la soja, la salsa de ostras y el azúcar y saltea 2 minutos.',
  ], A),
  rec('noodles-verduras-huevo', 'Noodles con verduras y huevo', 'pasta', 15, P, [
    ['noodles', 90], ['huevo', 1], ['repollo', 60], ['zanahoria', 40], ['pimiento-rojo', 40],
    ['cebolleta', 15], ['salsa-soja', 15], ['aceite-sesamo', 5], ['aceite-oliva', 5],
  ], [
    'Cuece los noodles según el paquete y escúrrelos.',
    'Saltea las verduras en tiras en el aceite de oliva 4 minutos.',
    'Apártalas a un lado y cuaja el huevo batido en el hueco.',
    'Añade los noodles, la soja y el aceite de sésamo, saltea 1 minuto y sirve con la cebolleta.',
  ], A),
  rec('arroz-frito-gambas', 'Arroz frito con gambas', 'arroz', 25, P, [
    ['arroz-jazmin', 80], ['gambas', 70], ['huevo', 1], ['guisantes', 30], ['zanahoria', 30],
    ['cebolleta', 15], ['salsa-soja', 10], ['aceite-oliva', 10],
  ], [
    'Cuece el arroz, escúrrelo y deja que se enfríe.',
    'Cuaja el huevo batido en una sartén, trocéalo y apártalo.',
    'Saltea la zanahoria en daditos, los guisantes y las gambas 3 minutos.',
    'Añade el arroz y la soja y saltea 4 minutos a fuego fuerte. Incorpora el huevo y la cebolleta.',
  ], A),
  rec('cerdo-agridulce', 'Cerdo agridulce con pimientos', 'carne', 30, P, [
    ['lomo-cerdo', 130], ['pimiento-rojo', 50], ['pimiento-verde', 40], ['cebolla', 40],
    ['tomate-frito', 30], ['vinagre', 10], ['azucar', 8], ['salsa-soja', 10], ['maicena', 10],
    ['arroz-jazmin', 70], ['aceite-oliva', 15],
  ], [
    'Cuece el arroz y escúrrelo.',
    'Mezcla el tomate frito, el vinagre, el azúcar, la soja, 1 cucharadita de maicena y 4 cucharadas de agua.',
    'Reboza el cerdo en dados con el resto de la maicena y dóralo en el aceite. Apártalo.',
    'Saltea la cebolla y los pimientos en trozos 4 minutos.',
    'Añade la salsa y el cerdo y cuece 2 minutos hasta que espese. Sirve con el arroz.',
  ], A),
  rec('pollo-chili-dulce', 'Pollo crujiente con salsa de chile dulce', 'carne', 25, [['placa', 'freidora']], [
    ['pollo-pechuga', 140], ['maicena', 15], ['huevo', 0.5], ['salsa-chili-dulce', 30], ['repollo', 60],
    ['zanahoria', 30], ['arroz-jazmin', 60], ['aceite-oliva', 20],
  ], [
    'Cuece el arroz y escúrrelo.',
    'Pasa el pollo en dados por huevo batido y maicena.',
    'Fríelo en el aceite 5 minutos, o hazlo en la freidora a 200 °C 12 minutos.',
    'Mézclalo con la salsa de chile dulce y sirve con el arroz y una ensalada de repollo y zanahoria rallados.',
  ], A),
  rec('bibimbap', 'Bol de arroz coreano con verduras y huevo', 'arroz', 30, P, [
    ['arroz', 80], ['carne-picada', 60], ['espinacas', 60], ['zanahoria', 40], ['calabacin', 50],
    ['huevo', 1], ['gochujang', 15], ['salsa-soja', 5], ['ajo', 1], ['aceite-sesamo', 5],
    ['aceite-oliva', 10],
  ], [
    'Cuece el arroz y escúrrelo.',
    'Saltea por separado la zanahoria y el calabacín en tiras y las espinacas con el ajo.',
    'Dora la carne con la soja.',
    'Monta el bol con el arroz, la carne, las verduras y un huevo frito encima.',
    'Mezcla el gochujang con el aceite de sésamo y una cucharada de agua y sírvelo por encima.',
  ], A),
  rec('sopa-fideos-arroz-pollo', 'Sopa de fideos de arroz con pollo y jengibre', 'pasta', 25, P, [
    ['fideos-arroz', 60], ['pollo-pechuga', 100], ['caldo-pollo', 400], ['jengibre', 8],
    ['cebolleta', 15], ['limon', 0.25], ['salsa-soja', 10],
  ], [
    'Calienta el caldo con el jengibre en láminas y la soja.',
    'Cuece el pollo en el caldo 10 minutos, sácalo y desmígalo.',
    'Hidrata los fideos en agua caliente según el paquete y escúrrelos.',
    'Sirve los fideos con el pollo, el caldo caliente, la cebolleta picada y el zumo de limón.',
  ], A),
  rec('ramen-huevo', 'Sopa ramen con huevo y champiñones', 'pasta', 20, P, [
    ['noodles', 80], ['caldo-pollo', 400], ['huevo', 1], ['espinacas', 50], ['champinon', 50],
    ['cebolleta', 15], ['salsa-soja', 15], ['jengibre', 5], ['ajo', 1], ['aceite-sesamo', 3],
  ], [
    'Cuece el huevo 7 minutos, enfríalo y pélalo.',
    'Calienta el caldo con la soja, el ajo y el jengibre picados y los champiñones laminados 8 minutos.',
    'Cuece los noodles en el caldo y añade las espinacas al final.',
    'Sirve con el huevo partido, la cebolleta y unas gotas de aceite de sésamo.',
  ], A),
  rec('gambas-edamame', 'Salteado de gambas y edamame', 'pescado', 20, P, [
    ['gambas', 120], ['edamame', 80], ['pimiento-rojo', 50], ['ajo', 1], ['jengibre', 5],
    ['salsa-soja', 10], ['salsa-chili-dulce', 15], ['arroz-jazmin', 70], ['aceite-oliva', 10],
  ], [
    'Cuece el arroz y escúrrelo.',
    'Saltea el ajo y el jengibre picados en el aceite 30 segundos.',
    'Añade el pimiento en tiras y el edamame y saltea 4 minutos.',
    'Incorpora las gambas, la soja y la salsa de chile y saltea 2 minutos. Sirve con el arroz.',
  ], A),
  rec('salmon-soja-jengibre', 'Salmón con soja y jengibre', 'pescado', 25, P, [
    ['salmon', 150], ['salsa-soja', 15], ['jengibre', 5], ['azucar', 3], ['ajo', 1], ['brocoli', 120],
    ['arroz-jazmin', 60], ['aceite-sesamo', 3],
  ], [
    'Cuece el arroz y el brócoli en ramitos (este, 5 minutos) y escúrrelos.',
    'Mezcla la soja, el azúcar, el ajo y el jengibre rallados y 2 cucharadas de agua.',
    'Marca el salmón en una sartén 3 minutos por cada lado.',
    'Echa la salsa y deja que se reduzca 1 minuto. Sirve con el arroz, el brócoli y el aceite de sésamo.',
  ], A),
  rec('pollo-satay', 'Pollo con salsa de cacahuete y coco', 'carne', 25, P, [
    ['pollo-pechuga', 130], ['cacahuetes', 25], ['leche-coco', 80], ['salsa-soja', 10], ['curry', 2],
    ['azucar', 3], ['limon', 0.25], ['arroz-jazmin', 70], ['aceite-oliva', 5],
  ], [
    'Cuece el arroz y escúrrelo.',
    'Tritura los cacahuetes con la leche de coco, la soja, el curry, el azúcar y el zumo de limón.',
    'Dora el pollo en tiras en el aceite 5 minutos.',
    'Añade la salsa y cuece 3 minutos a fuego suave. Sirve con el arroz.',
  ], A),
  rec('fideos-arroz-tofu', 'Fideos de arroz con tofu, verduras y cacahuete', 'pasta', 20, P, [
    ['fideos-arroz', 80], ['tofu', 80], ['zanahoria', 40], ['repollo', 60], ['cebolleta', 15],
    ['cacahuetes', 20], ['salsa-soja', 15], ['azucar', 3], ['limon', 0.25], ['aceite-oliva', 10],
  ], [
    'Hidrata los fideos en agua caliente según el paquete y escúrrelos.',
    'Dora el tofu en dados en el aceite y apártalo.',
    'Saltea la zanahoria y el repollo en tiras 3 minutos.',
    'Añade los fideos, el tofu, la soja, el azúcar y el limón y saltea 2 minutos.',
    'Sirve con la cebolleta y los cacahuetes troceados.',
  ], A),
  rec('okonomiyaki', 'Tortita japonesa de col (okonomiyaki)', 'huevo', 25, P, [
    ['repollo', 150], ['harina', 50], ['huevo', 1], ['bacon', 30], ['cebolleta', 15],
    ['tomate-frito', 15], ['salsa-soja', 5], ['mayonesa', 15], ['aceite-oliva', 10],
  ], [
    'Mezcla la harina con el huevo y 60 ml de agua, y añade el repollo picado fino y la cebolleta.',
    'Pon el beicon en una sartén con el aceite, vierte la masa encima y aplánala.',
    'Cuécela tapada 5 minutos a fuego medio, dale la vuelta y cuécela 5 minutos más.',
    'Sírvela con el tomate frito mezclado con la soja y la mayonesa por encima.',
  ], A),
  rec('guiso-kimchi-tofu', 'Guiso coreano de kimchi y tofu', 'verdura', 25, P, [
    ['kimchi', 120], ['tofu', 125], ['cebolla', 40], ['gochujang', 10], ['ajo', 1],
    ['caldo-verduras', 300], ['cebolleta', 15], ['arroz', 60], ['aceite-sesamo', 5],
  ], [
    'Cuece el arroz y escúrrelo.',
    'Rehoga el kimchi picado, la cebolla y el ajo en el aceite de sésamo 3 minutos.',
    'Añade el gochujang y el caldo y cuece 10 minutos.',
    'Incorpora el tofu en dados y cuece 5 minutos más. Sirve con la cebolleta y el arroz aparte.',
  ], A),
  rec('huevos-tomate-chino', 'Huevos revueltos con tomate al estilo chino', 'huevo', 15, P, [
    ['huevo', 2], ['tomate', 200], ['cebolleta', 15], ['azucar', 3], ['salsa-soja', 5],
    ['arroz-jazmin', 70], ['aceite-oliva', 10],
  ], [
    'Cuece el arroz y escúrrelo.',
    'Cuaja los huevos batidos en la mitad del aceite, sin que se sequen, y apártalos.',
    'Saltea el tomate en gajos en el resto del aceite 3 minutos con el azúcar, la soja y un chorrito de agua.',
    'Vuelve a poner el huevo, mezcla y sirve con la cebolleta y el arroz.',
  ], A),
];

// Momento del día de cada receta: 'comida' (platos contundentes: guisos de
// cuchara, arroces, pasta con salsa, carne con patatas), 'cena' (cremas,
// sopas, revueltos, plancha, ensaladas ligeras) o 'ambos' (el resto). Es el
// valor de partida: el usuario lo puede cambiar en cualquier receta.
export const LUNCH_IDS = Object.freeze([
  'lentejas-verduras', 'lentejas-chorizo', 'garbanzos-espinacas', 'curry-garbanzos', 'arroz-pollo',
  'macarrones-atun', 'espaguetis-bolonesa', 'pollo-horno-patatas', 'arroz-cubana', 'potaje-alubias',
  'albondigas-salsa', 'espaguetis-carbonara', 'patatas-riojana', 'pollo-curry', 'arroz-verduras',
  'lomo-pimientos', 'alubias-chorizo', 'garbanzos-chorizo', 'lentejas-arroz', 'garbanzos-calabaza',
  'chili-carne-alubias', 'macarrones-chorizo', 'fideua-merluza', 'macarrones-calabacin-bacon',
  'espaguetis-salmon', 'arroz-horno', 'arroz-caldoso-merluza', 'arroz-champinones', 'pollo-ajillo',
  'pollo-guisado', 'pastel-patata-carne', 'pimientos-rellenos', 'patatas-merluza', 'pollo-gochujang',
  'curry-rojo-pollo',
]);
export const DINNER_IDS = Object.freeze([
  'salmon-verduras', 'sopa-fideos', 'crema-calabacin', 'pechuga-ensalada', 'revuelto-champinones',
  'crema-calabaza', 'sopa-castellana', 'tortilla-francesa-ensalada', 'merluza-horno-verduras',
  'tortilla-calabacin', 'huevos-rellenos', 'revuelto-espinacas', 'menestra-verduras', 'crema-zanahoria',
  'quesadillas-verduras', 'tofu-brocoli-sesamo', 'sopa-fideos-arroz-pollo', 'gambas-edamame',
  'salmon-soja-jengibre', 'okonomiyaki', 'huevos-tomate-chino',
]);
const LUNCH = new Set(LUNCH_IDS);
const DINNER = new Set(DINNER_IDS);

export const RECIPES = Object.freeze(LIST.map((r) => Object.freeze({
  ...r,
  moment: LUNCH.has(r.id) ? 'comida' : DINNER.has(r.id) ? 'cena' : 'ambos',
})));

const BY_ID = new Map(RECIPES.map((r) => [r.id, r]));

export function getBaseRecipe(id) {
  return BY_ID.get(id) ?? null;
}
