// Zonas de precios. Algunas cadenas cambian el precio según el almacén o el
// código postal, así que los packs de precios van agrupados por zona.

export const ZONES = Object.freeze([
  { id: 'mad', name: 'Madrid' },
  { id: 'cac', name: 'Cáceres' },
  { id: 'bad', name: 'Badajoz' },
]);

export const ZONE_IDS = Object.freeze(ZONES.map((z) => z.id));

export function getZone(id) {
  return ZONES.find((z) => z.id === id) ?? null;
}
