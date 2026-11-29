// Catálogo de ingredientes.
//
// Cada ingrediente tiene:
//   id       identificador estable (lo usan recetas, packs de precios y copias)
//   name     nombre para mostrar
//   aisle    pasillo (ver AISLES en chains.js)
//   unit     unidad base: 'g', 'ml' o 'ud'
//   pack     tamaño del paquete de referencia, en la unidad base
//   price    precio de referencia del paquete en euros (cesta tipo Mercadona,
//            noviembre de 2026). Es una ESTIMACIÓN: los precios reales llegan
//            en packs de precios.
//   n        [kcal, proteína g, hidratos g, grasa g] por 100 g/ml, o por
//            unidad si unit === 'ud'
//   flags    meat, fish, dairy, egg, gluten
//   pantry   true si suele estar en la despensa (no suma al ticket por defecto)
//   kw       palabras clave para reconocerlo al importar recetas (fase 3)
//   notIn    cadenas donde NO suele estar (aproximado: varía por tienda y
//            temporada). La lista de la compra lo avisa y, en esas cadenas,
//            el precio es `price` tal cual: si lleva notIn, `price` es el
//            precio medio aproximado en España (súper que lo tenga o tienda
//            asiática), no el de Mercadona.

function ing(id, name, aisle, unit, pack, price, n, extra = {}) {
  return Object.freeze({
    id,
    name,
    aisle,
    unit,
    pack,
    price,
    n: Object.freeze(n),
    flags: Object.freeze(extra.flags ?? []),
    pantry: extra.pantry ?? false,
    kw: Object.freeze(extra.kw ?? [name.toLowerCase()]),
    notIn: Object.freeze(extra.notIn ?? []),
  });
}

const MEAT = { flags: ['meat'] };
const FISH = { flags: ['fish'] };
const DAIRY = { flags: ['dairy'] };
const GLUTEN = { flags: ['gluten'] };
const PANTRY = { pantry: true };

const LIST = [
  // Fruta y verdura
  ing('patata', 'Patata', 'fruta-verdura', 'g', 3000, 3.9, [77, 2, 17, 0.1], { kw: ['patata', 'patatas'] }),
  ing('cebolla', 'Cebolla', 'fruta-verdura', 'g', 2000, 2.5, [40, 1.1, 9, 0.1], { kw: ['cebolla', 'cebollas'] }),
  ing('zanahoria', 'Zanahoria', 'fruta-verdura', 'g', 1000, 1.1, [41, 0.9, 10, 0.2], { kw: ['zanahoria', 'zanahorias'] }),
  ing('ajo', 'Ajo (diente)', 'fruta-verdura', 'ud', 30, 1.6, [4, 0.2, 1, 0], { kw: ['ajo', 'ajos', 'diente de ajo'] }),
  ing('pimiento-verde', 'Pimiento verde', 'fruta-verdura', 'g', 500, 1.6, [20, 0.9, 4.6, 0.2], { kw: ['pimiento verde', 'pimientos verdes'] }),
  ing('pimiento-rojo', 'Pimiento rojo', 'fruta-verdura', 'g', 1000, 2.9, [31, 1, 6, 0.3], { kw: ['pimiento rojo', 'pimientos rojos'] }),
  ing('calabacin', 'Calabacín', 'fruta-verdura', 'g', 1000, 1.6, [17, 1.2, 3.1, 0.3], { kw: ['calabacín', 'calabacin', 'calabacines'] }),
  ing('berenjena', 'Berenjena', 'fruta-verdura', 'g', 1000, 1.9, [25, 1, 6, 0.2], { kw: ['berenjena', 'berenjenas'] }),
  ing('tomate', 'Tomate', 'fruta-verdura', 'g', 1000, 2.2, [18, 0.9, 3.9, 0.2], { kw: ['tomate', 'tomates'] }),
  ing('pepino', 'Pepino', 'fruta-verdura', 'g', 1000, 1.6, [15, 0.7, 3.6, 0.1], { kw: ['pepino', 'pepinos'] }),
  ing('lechuga', 'Lechuga', 'fruta-verdura', 'g', 400, 0.95, [15, 1.4, 2.9, 0.2], { kw: ['lechuga', 'ensalada verde'] }),
  ing('espinacas', 'Espinacas frescas', 'fruta-verdura', 'g', 300, 1.5, [23, 2.9, 3.6, 0.4], { kw: ['espinacas', 'espinaca'] }),
  ing('champinon', 'Champiñón', 'fruta-verdura', 'g', 250, 1.2, [22, 3.1, 3.3, 0.3], { kw: ['champiñón', 'champiñones', 'champinones'] }),
  ing('judias-verdes', 'Judías verdes', 'fruta-verdura', 'g', 500, 2.2, [31, 1.8, 7, 0.2], { kw: ['judías verdes', 'judias verdes'] }),
  ing('calabaza', 'Calabaza', 'fruta-verdura', 'g', 1000, 1.5, [26, 1, 6.5, 0.1], { kw: ['calabaza'] }),
  ing('limon', 'Limón', 'fruta-verdura', 'ud', 6, 1.8, [17, 0.6, 5.4, 0.2], { kw: ['limón', 'limon', 'limones'] }),
  ing('platano', 'Plátano', 'fruta-verdura', 'ud', 6, 2.4, [105, 1.3, 27, 0.4], { kw: ['plátano', 'platano', 'plátanos'] }),
  ing('perejil', 'Perejil fresco', 'fruta-verdura', 'g', 40, 0.6, [36, 3, 6, 0.8], { kw: ['perejil'] }),

  // Carne
  ing('pollo-muslos', 'Muslos de pollo', 'carne', 'g', 1000, 3.6, [180, 18, 0, 12], { ...MEAT, kw: ['muslos de pollo', 'contramuslos', 'pollo troceado'] }),
  ing('pollo-pechuga', 'Pechuga de pollo', 'carne', 'g', 600, 4.3, [110, 23, 0, 1.5], { ...MEAT, kw: ['pechuga de pollo', 'pechugas', 'pollo'] }),
  ing('carne-picada', 'Carne picada mixta', 'carne', 'g', 500, 3.6, [220, 18, 0, 16], { ...MEAT, kw: ['carne picada', 'picada'] }),
  ing('lomo-cerdo', 'Lomo de cerdo', 'carne', 'g', 500, 3.4, [140, 21, 0, 6], { ...MEAT, kw: ['lomo de cerdo', 'lomo'] }),

  // Charcutería y quesos
  ing('chorizo', 'Chorizo', 'charcuteria', 'g', 250, 2.3, [450, 24, 2, 38], { ...MEAT, kw: ['chorizo'] }),
  ing('bacon', 'Beicon en tacos', 'charcuteria', 'g', 200, 1.9, [300, 15, 1, 26], { ...MEAT, kw: ['beicon', 'bacon', 'panceta'] }),
  ing('jamon-cocido', 'Jamón cocido', 'charcuteria', 'g', 200, 1.9, [110, 18, 1, 3.5], { ...MEAT, kw: ['jamón cocido', 'jamon york', 'jamón york'] }),
  ing('jamon-serrano', 'Jamón serrano en tacos', 'charcuteria', 'g', 150, 2.1, [240, 30, 0, 13], { ...MEAT, kw: ['jamón serrano', 'jamon serrano'] }),
  ing('queso-rallado', 'Queso rallado', 'charcuteria', 'g', 200, 2.0, [400, 28, 1, 32], { ...DAIRY, kw: ['queso rallado', 'parmesano'] }),
  ing('queso-lonchas', 'Queso en lonchas', 'charcuteria', 'ud', 10, 1.9, [70, 4.8, 0.2, 5.6], { ...DAIRY, kw: ['queso en lonchas', 'loncha de queso'] }),
  ing('mozzarella', 'Mozzarella', 'charcuteria', 'g', 125, 0.9, [250, 18, 2, 19], { ...DAIRY, kw: ['mozzarella'] }),

  // Pescado
  ing('salmon', 'Salmón (lomos)', 'pescado', 'g', 500, 7.9, [200, 20, 0, 13], { ...FISH, kw: ['salmón', 'salmon'] }),

  // Lácteos y huevos
  ing('huevo', 'Huevo', 'lacteos-huevos', 'ud', 12, 2.6, [78, 6.3, 0.6, 5.3], { flags: ['egg'], kw: ['huevo', 'huevos'] }),
  ing('nata', 'Nata para cocinar', 'lacteos-huevos', 'ml', 200, 0.85, [195, 2, 3.5, 19], { ...DAIRY, kw: ['nata'] }),
  ing('queso-crema', 'Queso crema', 'lacteos-huevos', 'g', 200, 1.3, [230, 6, 4, 21], { ...DAIRY, kw: ['queso crema', 'queso de untar', 'quesitos'] }),

  // Refrigerados
  ing('tofu', 'Tofu', 'refrigerados', 'g', 250, 1.6, [125, 13, 2, 7.5], { kw: ['tofu'] }),

  // Panadería
  ing('pan', 'Pan (barra)', 'panaderia', 'g', 250, 0.6, [260, 9, 51, 2], { ...GLUTEN, kw: ['pan', 'barra de pan'] }),
  ing('pan-rallado', 'Pan rallado', 'panaderia', 'g', 500, 0.85, [350, 11, 72, 3], { ...GLUTEN, kw: ['pan rallado'] }),
  ing('tortillas-trigo', 'Tortillas de trigo', 'panaderia', 'ud', 8, 1.5, [140, 4, 24, 3], { ...GLUTEN, kw: ['tortillas de trigo', 'tortitas mexicanas', 'wraps'] }),
  ing('pan-hamburguesa', 'Pan de hamburguesa', 'panaderia', 'ud', 4, 1.2, [150, 5, 27, 2.5], { ...GLUTEN, kw: ['pan de hamburguesa'] }),
  ing('masa-pizza', 'Masa de pizza', 'refrigerados', 'ud', 1, 1.3, [1100, 30, 190, 22], { ...GLUTEN, kw: ['masa de pizza', 'base de pizza'] }),

  // Legumbres, pasta y arroz
  ing('lentejas', 'Lentejas pardinas', 'despensa', 'g', 1000, 1.8, [336, 24, 48, 1.5], { kw: ['lentejas', 'lenteja'] }),
  ing('garbanzos-cocidos', 'Garbanzos cocidos (bote)', 'despensa', 'g', 400, 0.9, [120, 7, 17, 2], { kw: ['garbanzos'] }),
  ing('alubias-cocidas', 'Alubias blancas cocidas (bote)', 'despensa', 'g', 400, 0.85, [100, 7, 14, 0.5], { kw: ['alubias', 'judías blancas', 'judiones'] }),
  ing('arroz', 'Arroz redondo', 'despensa', 'g', 1000, 1.35, [350, 7, 78, 0.6], { kw: ['arroz'] }),
  ing('macarrones', 'Macarrones', 'despensa', 'g', 500, 0.85, [355, 12, 72, 1.5], { ...GLUTEN, kw: ['macarrones', 'pasta corta', 'hélices'] }),
  ing('espaguetis', 'Espaguetis', 'despensa', 'g', 500, 0.85, [355, 12, 72, 1.5], { ...GLUTEN, kw: ['espaguetis', 'spaghetti'] }),
  ing('fideos', 'Fideos', 'despensa', 'g', 500, 0.85, [355, 12, 72, 1.5], { ...GLUTEN, kw: ['fideos', 'fideo'] }),
  ing('cuscus', 'Cuscús', 'despensa', 'g', 500, 1.3, [360, 12, 73, 1.5], { ...GLUTEN, kw: ['cuscús', 'cuscus'] }),
  ing('harina', 'Harina de trigo', 'despensa', 'g', 1000, 0.75, [340, 10, 72, 1], { ...GLUTEN, kw: ['harina'] }),

  // Conservas, salsas y caldos
  ing('atun', 'Atún en lata', 'conservas', 'ud', 3, 3.2, [110, 14, 0, 6], { ...FISH, kw: ['atún', 'atun', 'lata de atún'] }),
  ing('tomate-triturado', 'Tomate triturado', 'conservas', 'g', 400, 0.65, [25, 1, 4, 0.2], { kw: ['tomate triturado', 'tomate natural triturado'] }),
  ing('tomate-frito', 'Tomate frito', 'conservas', 'g', 400, 0.9, [80, 1.5, 10, 3.5], { kw: ['tomate frito'] }),
  ing('leche-coco', 'Leche de coco', 'conservas', 'ml', 400, 1.4, [180, 1.5, 3, 18], { kw: ['leche de coco'] }),
  ing('maiz', 'Maíz dulce', 'conservas', 'g', 300, 0.95, [80, 3, 15, 1], { kw: ['maíz', 'maiz'] }),
  ing('aceitunas', 'Aceitunas', 'conservas', 'g', 200, 1.0, [140, 1, 4, 14], { kw: ['aceitunas', 'olivas'] }),
  ing('caldo-pollo', 'Caldo de pollo', 'conservas', 'ml', 1000, 1.2, [5, 0.5, 0.4, 0.2], { flags: ['meat'], kw: ['caldo de pollo'] }),
  ing('caldo-verduras', 'Caldo de verduras', 'conservas', 'ml', 1000, 1.1, [4, 0.2, 0.6, 0.1], { kw: ['caldo de verduras', 'caldo vegetal'] }),
  ing('mayonesa', 'Mayonesa', 'conservas', 'g', 450, 1.6, [700, 1, 1, 77], { flags: ['egg'], kw: ['mayonesa'] }),
  ing('salsa-soja', 'Salsa de soja', 'conservas', 'ml', 150, 1.3, [60, 8, 6, 0], { ...GLUTEN, kw: ['salsa de soja', 'soja'] }),

  // Aceite y especias (despensa)
  ing('aceite-oliva', 'Aceite de oliva', 'aceites-especias', 'ml', 1000, 6.0, [884, 0, 0, 100], { ...PANTRY, kw: ['aceite de oliva', 'aceite', 'aove'] }),
  ing('vinagre', 'Vinagre', 'aceites-especias', 'ml', 1000, 0.8, [20, 0, 0, 0], { ...PANTRY, kw: ['vinagre'] }),
  ing('pimenton', 'Pimentón', 'aceites-especias', 'g', 75, 1.2, [280, 14, 54, 13], { ...PANTRY, kw: ['pimentón', 'pimenton'] }),
  ing('comino', 'Comino molido', 'aceites-especias', 'g', 40, 1.1, [375, 18, 44, 22], { ...PANTRY, kw: ['comino'] }),
  ing('curry', 'Curry en polvo', 'aceites-especias', 'g', 40, 1.2, [325, 14, 58, 14], { kw: ['curry'] }),
  ing('oregano', 'Orégano', 'aceites-especias', 'g', 10, 0.9, [265, 9, 69, 4], { ...PANTRY, kw: ['orégano', 'oregano'] }),
  ing('hierbas-provenzales', 'Hierbas provenzales', 'aceites-especias', 'g', 15, 1.0, [270, 8, 60, 7], { ...PANTRY, kw: ['hierbas provenzales', 'romero', 'tomillo'] }),

  // Congelados
  ing('guisantes', 'Guisantes congelados', 'congelados', 'g', 1000, 1.9, [80, 5, 14, 0.4], { kw: ['guisantes'] }),
  ing('merluza', 'Merluza (filetes congelados)', 'congelados', 'g', 400, 4.0, [70, 15, 0, 1], { ...FISH, kw: ['merluza', 'pescadilla'] }),
  // Cocina asiática (v0.6). `notIn` es orientativo: surtido habitual de cada
  // cadena en 2026, que cambia por tienda y temporada (Lidl los trae sobre
  // todo en sus semanas temáticas). Lo de Dia está comprobado en dia.es
  // (2026-11-29): tiene salsa de ostras, fideos de arroz, noodles y edamame.
  ing('jengibre', 'Jengibre fresco', 'fruta-verdura', 'g', 150, 0.9, [80, 1.8, 18, 0.8], { kw: ['jengibre'] }),
  ing('cebolleta', 'Cebolleta', 'fruta-verdura', 'g', 250, 0.99, [32, 1.8, 7, 0.2], { kw: ['cebolleta', 'cebolletas', 'cebolla tierna', 'cebollino'] }),
  ing('brocoli', 'Brócoli', 'fruta-verdura', 'g', 500, 1.69, [34, 2.8, 7, 0.4], { kw: ['brócoli', 'brocoli', 'brécol'] }),
  ing('repollo', 'Repollo / col', 'fruta-verdura', 'g', 1000, 1.2, [25, 1.3, 6, 0.1], { kw: ['repollo', 'col', 'col china', 'berza'] }),
  ing('gambas', 'Gambas peladas congeladas', 'congelados', 'g', 400, 4.5, [85, 18, 0, 1], { ...FISH, kw: ['gambas', 'gamba', 'langostinos'] }),
  ing('edamame', 'Edamame', 'congelados', 'g', 400, 2.2, [120, 11, 9, 5], { kw: ['edamame', 'edamames', 'soja verde'], notIn: ['eroski'] }),
  ing('arroz-jazmin', 'Arroz jazmín', 'despensa', 'g', 1000, 2.2, [350, 7, 79, 0.6], { kw: ['arroz jazmín', 'arroz jazmin', 'arroz basmati', 'arroz largo'] }),
  ing('fideos-arroz', 'Fideos de arroz', 'despensa', 'g', 250, 1.4, [360, 6, 82, 0.6], { kw: ['fideos de arroz', 'tallarines de arroz', 'noodles de arroz'] }),
  ing('noodles', 'Noodles de trigo', 'despensa', 'g', 250, 1.2, [370, 12, 72, 2], { flags: ['gluten', 'egg'], kw: ['noodles', 'fideos chinos', 'fideos de huevo', 'yakisoba', 'ramen'] }),
  ing('cacahuetes', 'Cacahuetes tostados', 'despensa', 'g', 200, 1.3, [585, 25, 16, 49], { kw: ['cacahuetes', 'cacahuete', 'maní'] }),
  ing('azucar', 'Azúcar', 'despensa', 'g', 1000, 1.1, [400, 0, 100, 0], { ...PANTRY, kw: ['azúcar', 'azucar', 'azúcar moreno'] }),
  ing('maicena', 'Maicena', 'despensa', 'g', 400, 1.6, [355, 0.3, 88, 0.1], { ...PANTRY, kw: ['maicena', 'maizena', 'almidón de maíz', 'harina de maíz'] }),
  ing('salsa-ostras', 'Salsa de ostras', 'conservas', 'ml', 250, 2.8, [120, 2, 26, 0.3], { ...FISH, kw: ['salsa de ostras'], notIn: ['lidl'] }),
  ing('gochujang', 'Gochujang (pasta de chile coreana)', 'conservas', 'g', 200, 3.5, [220, 4, 45, 2], { ...GLUTEN, kw: ['gochujang', 'pasta de chile coreana'], notIn: ['dia', 'lidl', 'eroski'] }),
  ing('pasta-curry-rojo', 'Pasta de curry rojo', 'conservas', 'g', 110, 2.6, [130, 3, 15, 7], { kw: ['pasta de curry rojo', 'curry rojo', 'pasta de curry'], notIn: ['dia', 'mercadona'] }),
  ing('salsa-chili-dulce', 'Salsa de chile dulce', 'conservas', 'ml', 290, 1.5, [230, 0.5, 55, 0.3], { kw: ['salsa de chile dulce', 'salsa chili dulce', 'sweet chili'] }),
  ing('aceite-sesamo', 'Aceite de sésamo', 'aceites-especias', 'ml', 250, 4.0, [884, 0, 0, 100], { kw: ['aceite de sésamo', 'aceite de sesamo'], notIn: ['dia'] }),
  // El kimchi comercial suele llevar salsa de pescado o gamba.
  ing('kimchi', 'Kimchi', 'refrigerados', 'g', 300, 3.5, [23, 1.7, 4, 0.5], { ...FISH, kw: ['kimchi'], notIn: ['dia', 'lidl', 'eroski'] }),
];

export const INGREDIENTS = Object.freeze(LIST);

const BY_ID = new Map(LIST.map((i) => [i.id, i]));

export function getIngredient(id) {
  return BY_ID.get(id) ?? null;
}

export const INGREDIENT_IDS = Object.freeze(LIST.map((i) => i.id));
