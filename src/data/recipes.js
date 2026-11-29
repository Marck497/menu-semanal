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
  ], { light: true }),
  rec('crema-calabacin', 'Crema de calabacín', 'verdura', 30, P, [
    ['calabacin', 250], ['patata', 80], ['cebolla', 40], ['queso-crema', 20], ['aceite-oliva', 10],
  ], [
    'Pocha la cebolla en el aceite.',
    'Añade el calabacín y la patata troceados, cubre con agua justa y sala.',
    'Cuece 20 minutos, añade el queso crema y tritura hasta que quede fino.',
  ], { light: true }),
  rec('ensalada-garbanzos', 'Ensalada de garbanzos', 'legumbre', 10, [], [
    ['garbanzos-cocidos', 150], ['tomate', 100], ['pepino', 80], ['cebolla', 20],
    ['pimiento-verde', 30], ['aceite-oliva', 15], ['vinagre', 5],
  ], [
    'Lava y escurre los garbanzos.',
    'Pica el tomate, el pepino, la cebolla y el pimiento en dados.',
    'Mézclalo todo y aliña con aceite, vinagre y sal.',
  ], { light: true }),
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
  ], { light: true }),
  rec('revuelto-champinones', 'Revuelto de champiñones', 'huevo', 15, P, [
    ['huevo', 2], ['champinon', 150], ['ajo', 1], ['pan', 40], ['aceite-oliva', 10],
  ], [
    'Lamina los champiñones y el ajo y saltéalos en el aceite 6 minutos.',
    'Baja el fuego, añade los huevos batidos con sal y remueve hasta que cuajen jugosos.',
    'Sirve con el pan.',
  ], { light: true }),
  rec('crema-calabaza', 'Crema de calabaza', 'verdura', 35, P, [
    ['calabaza', 250], ['patata', 80], ['cebolla', 40], ['zanahoria', 40], ['aceite-oliva', 10],
  ], [
    'Pocha la cebolla en el aceite.',
    'Añade la calabaza, la patata y la zanahoria troceadas, cubre con agua y sala.',
    'Cuece 25 minutos y tritura.',
  ], { light: true }),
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
  ], { light: true }),
  rec('tortilla-francesa-ensalada', 'Tortilla francesa con ensalada', 'huevo', 10, P, [
    ['huevo', 2], ['lechuga', 80], ['tomate', 100], ['aceite-oliva', 10],
  ], [
    'Bate los huevos con sal y cuájalos en una sartén con unas gotas de aceite.',
    'Sirve con la lechuga y el tomate aliñados.',
  ], { light: true }),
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
];

export const RECIPES = Object.freeze(LIST);

const BY_ID = new Map(LIST.map((r) => [r.id, r]));

export function getBaseRecipe(id) {
  return BY_ID.get(id) ?? null;
}
