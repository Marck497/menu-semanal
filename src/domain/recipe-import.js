// Importar una receta pegando texto (de una web, un mensaje, una nota…).
//
// No hay red: el usuario copia el texto y lo pega. El análisis es local y
// tolerante: saca título, raciones, tiempo, ingredientes y pasos, y relaciona
// cada línea de ingrediente con el catálogo por palabras clave. Lo que no se
// reconoce se marca para que el usuario elija el ingrediente o lo quite antes
// de guardar. El resultado es un borrador que pasa por validateRecipe.

import { cleanText } from './shopping.js';
import { searchKey, RECIPE_LIMITS } from './user-recipes.js';

export const IMPORT_MAX_CHARS = 20_000;

const FRACTIONS = { '\u00bd': 0.5, '\u00bc': 0.25, '\u00be': 0.75, '\u2153': 1 / 3, '\u2154': 2 / 3 };

// Unidades de texto → [unidad base, factor]. Las medidas caseras son
// aproximadas (cucharada ≈ 15 ml/g, vaso ≈ 200 ml…).
const UNITS = [
  [/^(kg|kilos?|kilogramos?)$/, 'g', 1000],
  [/^(g|gr|grs|gramos?)$/, 'g', 1],
  [/^(l|litros?)$/, 'ml', 1000],
  [/^(dl|decilitros?)$/, 'ml', 100],
  [/^(cl|centilitros?)$/, 'ml', 10],
  [/^(ml|mililitros?)$/, 'ml', 1],
  [/^(cucharadas?|cda|cdas)$/, 'ml', 15],
  [/^(cucharaditas?|cdta|cdtas|cdita|cditas)$/, 'ml', 5],
  [/^(tazas?)$/, 'ml', 240],
  [/^(vasos?)$/, 'ml', 200],
  [/^(chorritos?|chorros?)$/, 'ml', 10],
  [/^(pizcas?)$/, 'g', 1],
  [/^(latas?|botes?)$/, 'lata', 1],
  [/^(dientes?)$/, 'ud', 1],
  [/^(unidades?|uds?|piezas?|lonchas?|filetes?)$/, 'ud', 1],
];

const SECTION_ING = /^(ingredientes?)\b/;
const SECTION_STEPS = /^(preparacion|elaboracion|pasos|instrucciones|modo de preparacion|como se hace|receta)\b/;
const SERVINGS_RE = /\b(?:para\s+)?(\d{1,2})\s*(?:personas?|raciones?|comensales?|porciones?)\b/;
const TIME_RE = /\b(\d{1,3})\s*(?:min|minutos?)\b|\b(\d)\s*(?:h|horas?)\b/;

function cleanLine(line) {
  return line.replace(/^\s*(?:[-*•·>#]+|\d{1,2}[.)]\s)\s*/, '').trim();
}

const FRAC_CHARS = '[\u00bc-\u00be\u2153\u2154]';
const WORD_NUMBERS = { un: 1, una: 1, uno: 1, medio: 0.5, media: 0.5, dos: 2, tres: 3, cuatro: 4 };

/** Número al principio: "2", "1,5", "1/2", "1 1/2", "\u00bd", "1\u00bd", "una", "medio". */
export function parseNumber(s) {
  let m;
  let n = null;
  if ((m = /^(\d+)\s+(\d+)\/(\d+)/.exec(s))) n = Number(m[1]) + Number(m[2]) / Number(m[3]);
  else if ((m = /^(\d+)\/(\d+)/.exec(s))) n = Number(m[1]) / Number(m[2]);
  else if ((m = new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(${FRAC_CHARS})?`).exec(s))) n = Number(m[1].replace(',', '.')) + (m[2] ? FRACTIONS[m[2]] : 0);
  else if ((m = new RegExp(`^(${FRAC_CHARS})`).exec(s))) n = FRACTIONS[m[1]];
  else if ((m = /^(un|una|uno|medio|media|dos|tres|cuatro)\b/.exec(s))) n = WORD_NUMBERS[m[1]];
  if (n === null || !(n > 0) || n > 100_000 || !Number.isFinite(n)) return null;
  return { value: n, rest: s.slice(m[0].length).trim() };
}

/** Índice de palabras clave: [clave normalizada, ingrediente], la más larga primero. */
export function buildKeywordIndex(ingredients) {
  const pairs = [];
  for (const ing of ingredients) for (const kw of ing.kw) pairs.push([searchKey(kw), ing]);
  return pairs.sort((a, b) => b[0].length - a[0].length);
}

export function matchIngredient(text, index) {
  const hay = ` ${searchKey(text).replace(/[^a-z0-9ñ]+/g, ' ')} `;
  for (const [kw, ing] of index) {
    if (hay.includes(` ${kw} `)) return ing;
  }
  return null;
}

/**
 * Analiza una línea de ingrediente.
 * @returns {{line: string, ingId: string|null, qty: number|null, guess: boolean}}
 *   qty en unidad base del ingrediente PARA TODA LA RECETA; guess = cantidad
 *   supuesta (falta o no se puede convertir): hay que revisarla.
 */
export function parseIngredientLine(raw, index) {
  const line = cleanText(cleanLine(raw), 120);
  const ing = matchIngredient(line, index);
  if (!ing) return { line, ingId: null, qty: null, guess: true, ignored: IGNORED.test(searchKey(line)) };

  const num = parseNumber(searchKey(line));
  let qty = null;
  if (num) {
    const word = (/^([a-z]+)\.?\b/.exec(num.rest) ?? [])[1] ?? '';
    const unit = UNITS.find(([re]) => re.test(word));
    if (!unit) {
      // "2 huevos", "3 tomates": unidades si el ingrediente se cuenta; si se
      // pesa, usamos el peso típico de una pieza cuando lo conocemos.
      if (ing.unit === 'ud') qty = num.value;
      else if (PIECE_GRAMS[ing.id]) qty = num.value * PIECE_GRAMS[ing.id];
    } else if (unit[1] === ing.unit || (unit[1] !== 'ud' && unit[1] !== 'lata' && ing.unit !== 'ud')) {
      qty = num.value * unit[2]; // g y ml se tratan 1:1
    } else if (unit[1] === 'lata') {
      qty = ing.unit === 'ud' ? num.value : num.value * ing.pack;
    } else if (unit[1] === 'ud' && ing.unit === 'ud') {
      qty = num.value;
    }
  }
  if (qty === null) return { line, ingId: ing.id, qty: defaultQty(ing), guess: true };
  return { line, ingId: ing.id, qty: Math.round(qty * 10) / 10, guess: false };
}

// Peso aproximado de una pieza, para "1 cebolla" o "2 tomates".
const PIECE_GRAMS = Object.freeze({
  patata: 200, cebolla: 150, zanahoria: 80, 'pimiento-verde': 150, 'pimiento-rojo': 200, calabacin: 250,
  berenjena: 250, tomate: 120, pepino: 200, lechuga: 400, calabaza: 1000, 'pollo-pechuga': 200, 'pollo-muslos': 150,
  salmon: 125, merluza: 125, pan: 250,
});

// Cosas que casi todas las recetas llevan y no se compran aparte.
const IGNORED = /^(sal|agua|pimienta( negra)?|hielo|sal y pimienta)\b/;

function defaultQty(ing) {
  if (ing.unit === 'ud') return 1;
  return ing.pantry ? 5 : 100;
}

/** Tipo de plato aproximado según los ingredientes (el usuario lo puede cambiar). */
// Llevan pescado o marisco, pero como condimento: no hacen "de pescado" el plato.
const FISH_CONDIMENTS = new Set(['salsa-ostras', 'kimchi']);

export function guessType(ingIds, getIngredient) {
  const ids = new Set(ingIds);
  const ings = ingIds.map(getIngredient).filter(Boolean);
  if (ings.some((i) => i.flags.includes('fish') && !FISH_CONDIMENTS.has(i.id))) return 'pescado';
  if (['lentejas', 'garbanzos-cocidos', 'alubias-cocidas'].some((id) => ids.has(id))) return 'legumbre';
  if (ings.some((i) => i.flags.includes('meat') && i.aisle === 'carne')) return 'carne';
  if (['macarrones', 'espaguetis', 'fideos', 'cuscus', 'noodles', 'fideos-arroz'].some((id) => ids.has(id))) return 'pasta';
  if (ids.has('arroz') || ids.has('arroz-jazmin')) return 'arroz';
  if (ids.has('huevo')) return 'huevo';
  return 'verdura';
}

/**
 * @param {string} text
 * @param {{ingredients: readonly object[], getIngredient: (id: string) => any}} catalog
 * @returns {{ok: true, draft: object} | {ok: false, error: string}}
 */
export function parseRecipeText(text, catalog) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'Pega el texto de la receta.' };
  if (text.length > IMPORT_MAX_CHARS) return { ok: false, error: `El texto es demasiado largo (máx. ${IMPORT_MAX_CHARS.toLocaleString('es-ES')} caracteres).` };

  const index = buildKeywordIndex(catalog.ingredients);
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  let name = '';
  let servings = null;
  let time = null;
  let section = null;
  const ingLines = [];
  const stepLines = [];
  let sawSections = false;

  for (const raw of lines) {
    if (!raw) continue;
    const key = searchKey(cleanLine(raw)).replace(/[:.]+$/, '');
    const sm = SERVINGS_RE.exec(key);
    if (sm && servings === null) servings = Number(sm[1]);
    const tm = TIME_RE.exec(key);
    if (tm && time === null) time = tm[1] ? Number(tm[1]) : Number(tm[2]) * 60;

    if (SECTION_ING.test(key) && key.length < 40) { section = 'ing'; sawSections = true; continue; }
    if (SECTION_STEPS.test(key) && key.length < 40) { section = 'steps'; sawSections = true; continue; }
    if (!name) {
      name = cleanText(cleanLine(raw), RECIPE_LIMITS.name);
      continue;
    }
    if (section === 'ing') ingLines.push(raw);
    else if (section === 'steps') stepLines.push(raw);
    else if (!sawSections) {
      // Sin encabezados: líneas cortas que nombran un ingrediente del
      // catálogo son ingredientes; el resto, pasos.
      const short = cleanLine(raw).length <= 70;
      if (short && matchIngredient(raw, index) && !/[.!?]$/.test(raw)) ingLines.push(raw);
      else if (!sm || key.length > 40) stepLines.push(raw);
    }
  }

  const parsed = ingLines.map((l) => parseIngredientLine(l, index)).filter((i) => i.line);
  // Sal, agua… no se compran: se quitan y se avisa.
  const ignored = parsed.filter((i) => i.ignored).map((i) => i.line);
  const ingredients = parsed.filter((i) => !i.ignored).slice(0, RECIPE_LIMITS.ingredients);
  const steps = stepLines.map((l) => cleanText(cleanLine(l), RECIPE_LIMITS.step)).filter(Boolean).slice(0, RECIPE_LIMITS.steps);

  if (ingredients.length === 0) return { ok: false, error: 'No encuentro ingredientes. Pon cada ingrediente en su línea, idealmente bajo un título "Ingredientes".' };

  const matchedIds = ingredients.filter((i) => i.ingId).map((i) => i.ingId);
  return {
    ok: true,
    draft: {
      name: name || 'Receta importada',
      servings: servings && servings <= RECIPE_LIMITS.maxServings ? servings : 2,
      servingsGuessed: !(servings && servings <= RECIPE_LIMITS.maxServings),
      time: time && time <= RECIPE_LIMITS.maxTime ? time : 30,
      type: guessType(matchedIds, catalog.getIngredient),
      ingredients,
      steps,
      ignored,
      origin: 'importada',
    },
  };
}

/**
 * Borrador de una versión de una receta cambiando un ingrediente por otro.
 * Si las unidades coinciden (o son g/ml) se mantiene la cantidad; si no, se
 * propone una cantidad razonable y se marca para revisar.
 */
export function substitutionDraft(recipe, fromId, toId, getIngredient, people = 1) {
  const from = getIngredient(fromId);
  const to = getIngredient(toId);
  if (!from || !to || fromId === toId) return null;
  const ingredients = [];
  for (const it of recipe.ingredients) {
    if (it.id !== fromId) {
      ingredients.push({ line: '', ingId: it.id, qty: Math.round(it.qty * people * 10) / 10, guess: false });
      continue;
    }
    const sameKind = from.unit === to.unit || (from.unit !== 'ud' && to.unit !== 'ud');
    ingredients.push({
      line: `${from.name} → ${to.name}`,
      ingId: to.id,
      qty: sameKind ? Math.round(it.qty * people * 10) / 10 : defaultQty(to) * people,
      guess: !sameKind,
    });
  }
  return {
    name: cleanText(`${recipe.name} (con ${to.name.toLowerCase()})`, RECIPE_LIMITS.name),
    servings: people,
    servingsGuessed: false,
    time: recipe.time,
    type: recipe.type,
    needs: recipe.needs.map((g) => [...g]),
    ingredients,
    steps: [...recipe.steps],
    origin: 'mine',
    replaces: recipe.id,
  };
}
