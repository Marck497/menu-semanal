// Envoltorio mínimo de IndexedDB con promesas. Sin dependencias.

import { DB_NAME, DB_VERSION, STORES, runMigrations } from './migrations.js';

function promisify(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transacción abortada'));
  });
}

export async function openDB(idb = globalThis.indexedDB, name = DB_NAME) {
  if (!idb) throw new Error('Este navegador no tiene IndexedDB.');
  const req = idb.open(name, DB_VERSION);
  req.onupgradeneeded = (ev) => runMigrations(req.result, ev.oldVersion, ev.newVersion ?? DB_VERSION);
  const db = await promisify(req);
  // Si otra pestaña abre una versión más nueva, cerramos para no bloquearla.
  db.onversionchange = () => db.close();

  return {
    async get(store, key) {
      const tx = db.transaction(store, 'readonly');
      return promisify(tx.objectStore(store).get(key));
    },
    async put(store, key, value) {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value, key);
      return done(tx);
    },
    async delete(store, key) {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      return done(tx);
    },
    async keys(store) {
      const tx = db.transaction(store, 'readonly');
      return promisify(tx.objectStore(store).getAllKeys());
    },
    /** Borra todos los datos de todos los almacenes. */
    async clearAll() {
      const names = Object.values(STORES);
      const tx = db.transaction(names, 'readwrite');
      for (const n of names) tx.objectStore(n).clear();
      return done(tx);
    },
    close() {
      db.close();
    },
  };
}
