// Cadenas de supermercado disponibles.
//
// `index` es un multiplicador aproximado respecto a la cesta de referencia
// (Mercadona = 1,00). Se usa solo cuando no hay precio real ni manual para un
// ingrediente. Son ESTIMACIONES y la app lo indica siempre.
//
// `aisles` es el orden aproximado en que aparecen los pasillos en una tienda
// típica de la cadena. Sirve para ordenar la lista de la compra; no pretende
// ser exacto para cada tienda.

export const AISLES = Object.freeze({
  'fruta-verdura': 'Fruta y verdura',
  carne: 'Carne',
  pescado: 'Pescado',
  charcuteria: 'Charcutería y quesos',
  'lacteos-huevos': 'Lácteos y huevos',
  refrigerados: 'Refrigerados',
  panaderia: 'Panadería',
  despensa: 'Legumbres, pasta y arroz',
  conservas: 'Conservas, salsas y caldos',
  'aceites-especias': 'Aceite y especias',
  congelados: 'Congelados',
});

const BASE_ORDER = [
  'fruta-verdura', 'panaderia', 'carne', 'pescado', 'charcuteria',
  'lacteos-huevos', 'refrigerados', 'despensa', 'conservas',
  'aceites-especias', 'congelados',
];

export const CHAINS = Object.freeze([
  {
    id: 'mercadona',
    name: 'Mercadona',
    index: 1.0,
    aisles: BASE_ORDER,
  },
  {
    id: 'lidl',
    name: 'Lidl',
    index: 0.97,
    aisles: [
      'panaderia', 'fruta-verdura', 'despensa', 'conservas', 'aceites-especias',
      'lacteos-huevos', 'refrigerados', 'charcuteria', 'carne', 'pescado', 'congelados',
    ],
  },
  {
    id: 'dia',
    name: 'Dia',
    index: 1.02,
    aisles: [
      'fruta-verdura', 'despensa', 'conservas', 'aceites-especias', 'panaderia',
      'carne', 'charcuteria', 'pescado', 'lacteos-huevos', 'refrigerados', 'congelados',
    ],
  },
  {
    id: 'carrefour',
    name: 'Carrefour',
    index: 1.03,
    aisles: [
      'fruta-verdura', 'carne', 'pescado', 'charcuteria', 'panaderia',
      'lacteos-huevos', 'refrigerados', 'despensa', 'conservas',
      'aceites-especias', 'congelados',
    ],
  },
  {
    id: 'eroski',
    name: 'Eroski',
    index: 1.07,
    aisles: BASE_ORDER,
  },
]);

export const CHAIN_IDS = Object.freeze(CHAINS.map((c) => c.id));

export function getChain(id) {
  return CHAINS.find((c) => c.id === id) ?? null;
}
