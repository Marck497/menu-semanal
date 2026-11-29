// Migraciones del esquema de IndexedDB. Cada versión añade lo que necesita;
// nunca se borran datos del usuario sin una migración explícita.

export const DB_NAME = 'menu-semanal';
export const DB_VERSION = 1;

export const STORES = Object.freeze({
  state: 'state', // estado de la app (perfil, plan, lista, favoritas…)
  recipes: 'recipes', // recetas propias e importadas (fase 3)
  photos: 'photos', // fotos como Blob (fase 3)
  prices: 'prices', // packs de precios importados a mano (fase 4)
  spend: 'spend', // historial de gasto (fase 4)
  meta: 'meta', // versiones y datos internos
});

export const MIGRATIONS = Object.freeze({
  1(db) {
    for (const name of Object.values(STORES)) {
      if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
    }
  },
});

export function runMigrations(db, oldVersion, newVersion) {
  for (let v = oldVersion + 1; v <= newVersion; v += 1) {
    const step = MIGRATIONS[v];
    if (!step) throw new Error(`Falta la migración a la versión ${v}`);
    step(db);
  }
}
