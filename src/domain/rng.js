// Generador pseudoaleatorio con semilla (mulberry32). Hace que el generador de
// menús sea reproducible: misma semilla y mismos datos, mismo menú. Así se
// puede probar y depurar. No es criptográfico ni lo necesita.

export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Elige un índice con probabilidad proporcional a su peso. */
export function weightedIndex(weights, rand) {
  let total = 0;
  for (const w of weights) total += w;
  if (total <= 0) return -1;
  let r = rand() * total;
  for (let i = 0; i < weights.length; i += 1) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}
