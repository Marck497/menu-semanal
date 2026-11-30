// Estado de la app: un único objeto, cambiado solo mediante acciones.
//
// reduce(estado, acción) es una función pura. Eso permite:
//  - deshacer: guardamos los estados anteriores (hasta 30) y volvemos atrás;
//  - recalcular lista y totales en cada cambio (el "tiempo real").

import { isPlainObject, isIsoDate } from '../domain/validate.js';
import { isRecipeSlot, normalizePlan, applyEdit, changeMealMode } from '../domain/plan.js';
import {
  sanitizeShopping, validateShoppingList, cleanText, isShoppingKey, isCustomId, OTHER_AISLE, SHOPPING_LIMITS,
} from '../domain/shopping.js';
import { AISLES, CHAIN_IDS } from '../data/chains.js';
import { getIngredient, INGREDIENT_IDS } from '../data/ingredients.js';
import { validateSpend, sanitizeSpend, SPEND_LIMITS } from '../domain/spend.js';
import { sanitizeSwaps } from '../domain/swaps.js';
import { sanitizeMoments, isMoment, MAX_MOMENTS } from '../domain/moments.js';
import { recordPrices, sanitizePriceHistory } from '../domain/price-history.js';
import { ZONE_IDS } from '../data/zones.js';
import { validateOffer, sanitizeOffers, MAX_OFFERS } from '../domain/offers.js';
import { validateFridgeItem, sanitizeFridge, FRIDGE_LIMITS } from '../domain/fridge.js';
import { validateGoals, sanitizeGoals, NO_GOALS } from '../domain/goals.js';
import { todayIso } from '../domain/pricing.js';
import { RECIPES, APPLIANCES, RECIPE_TYPES } from '../data/recipes.js';
import {
  validateRecipe, sanitizeRecipes, sanitizeCollections, isCollectionId, RECIPE_LIMITS,
} from '../domain/user-recipes.js';

const RECIPE_CATALOG = Object.freeze({ getIngredient, applianceIds: Object.keys(APPLIANCES), typeIds: Object.keys(RECIPE_TYPES) });
const BASE_IDS = new Set(RECIPES.map((r) => r.id));

function recipeExists(state, id) {
  return typeof id === 'string' && (BASE_IDS.has(id) || state.myRecipes.some((r) => r.id === id));
}

const without = (list, id) => list.filter((x) => x !== id);
const INGREDIENT_SET = new Set(INGREDIENT_IDS);

function mergeOverrides(current, items) {
  const out = { ...current };
  for (const it of items) {
    if (!isPlainObject(it) || typeof it.chainId !== 'string' || !CHAIN_IDS.includes(it.chainId)) continue;
    out[it.chainId] = { ...(out[it.chainId] ?? {}), [it.ingId]: { price: it.price, packQty: it.packQty, at: it.at, via: it.via } };
  }
  return out;
}

export const SCHEMA = 1;
export const UNDO_LIMIT = 30;
export const THEMES = Object.freeze({ auto: 'Automático', light: 'Claro', dark: 'Oscuro' });
export const ACCENTS = Object.freeze({ verde: 'Verde', azul: 'Azul', morado: 'Morado', teja: 'Teja' });
export const FONT_SIZES = Object.freeze({ s: 'Pequeña', m: 'Normal', l: 'Grande', xl: 'Muy grande' });
export const TAB_IDS = Object.freeze(['semana', 'compra', 'recetas', 'gasto', 'ajustes']);
export const DEFAULT_SETTINGS = Object.freeze({ theme: 'auto', accent: 'verde', fontSize: 'm', compact: false, tabOrder: TAB_IDS });

/** Ajustes de apariencia saneados (valores desconocidos → por defecto). */
export function sanitizeSettings(raw) {
  const r = isPlainObject(raw) ? raw : {};
  const order = Array.isArray(r.tabOrder) ? r.tabOrder.filter((t) => TAB_IDS.includes(t)) : [];
  const tabOrder = new Set(order).size === TAB_IDS.length && order.length === TAB_IDS.length ? [...order] : [...TAB_IDS];
  return {
    theme: Object.hasOwn(THEMES, r.theme) ? r.theme : DEFAULT_SETTINGS.theme,
    accent: Object.hasOwn(ACCENTS, r.accent) ? r.accent : DEFAULT_SETTINGS.accent,
    fontSize: Object.hasOwn(FONT_SIZES, r.fontSize) ? r.fontSize : DEFAULT_SETTINGS.fontSize,
    compact: r.compact === true,
    tabOrder,
  };
}

export function initialState(defaultPantry = []) {
  return {
    schema: SCHEMA,
    profile: null,
    plan: null,
    favorites: [],
    discarded: [],
    overrides: {},
    pantry: [...defaultPantry],
    settings: sanitizeSettings(null),
    seed: 1,
    shopping: { checked: {}, custom: [] },
    received: null,
    myRecipes: [],
    collections: [],
    spend: [],
    swaps: [],
    moments: {},
    priceHistory: {},
    offers: [],
    fridge: [],
    goals: { ...NO_GOALS },
  };
}

// Acciones que se pueden deshacer.
const UNDOABLE = new Set([
  'SET_PROFILE', 'SET_PLAN', 'TOGGLE_LOCK', 'EDIT_PLAN', 'SET_MEAL_MODE', 'REMOVE_CUSTOM',
  'TOGGLE_FAVORITE', 'TOGGLE_DISCARD', 'SWIPE', 'SAVE_RECIPE', 'DELETE_RECIPE', 'REPLACE_IN_PLAN',
  'ADD_COLLECTION', 'RENAME_COLLECTION', 'DELETE_COLLECTION', 'TOGGLE_IN_COLLECTION',
  'ADD_SWAP', 'REMOVE_SWAP', 'ADD_SPEND', 'DELETE_SPEND', 'SET_OVERRIDES', 'CLEAR_OVERRIDE', 'TOGGLE_PANTRY', 'SET_PANTRY',
  'SET_MOMENT', 'ADD_OFFER', 'DELETE_OFFER',
  'ADD_FRIDGE', 'REMOVE_FRIDGE', 'SET_GOALS',
]);

function withMoment(moments, id, moment) {
  if (moments[id] === moment) return moments;
  if (!Object.hasOwn(moments, id) && Object.keys(moments).length >= MAX_MOMENTS) return moments;
  return { ...moments, [id]: moment };
}

function withoutKey(obj, key) {
  if (!Object.hasOwn(obj, key)) return obj;
  const { [key]: _drop, ...rest } = obj;
  return rest;
}

function mapPlanRecipes(plan, fn) {
  if (!plan) return plan;
  const slots = {};
  for (const [k, v] of Object.entries(plan.slots)) slots[k] = isRecipeSlot(v) ? fn(v) : v;
  return normalizePlan({ meals: plan.meals, slots });
}

function updateCollection(state, id, fn) {
  let changed = false;
  const collections = state.collections.map((c) => {
    if (c.id !== id) return c;
    const next = fn(c);
    if (next !== c) changed = true;
    return next;
  });
  return changed ? { ...state, collections } : state;
}

function withShopping(state, shopping) {
  return { ...state, shopping: { ...state.shopping, ...shopping } };
}

export function reduce(state, action) {
  switch (action.type) {
    case 'SET_PROFILE':
      return { ...state, profile: action.profile };
    case 'SET_PLAN':
      return { ...state, plan: action.plan ? normalizePlan(action.plan) : null, seed: (state.seed + 1) >>> 0 || 1 };
    case 'TOGGLE_LOCK': {
      const v = state.plan?.slots?.[action.key];
      if (!isRecipeSlot(v)) return state;
      return { ...state, plan: { ...state.plan, slots: { ...state.plan.slots, [action.key]: { ...v, locked: !v.locked } } } };
    }
    case 'EDIT_PLAN': {
      if (!state.plan || !isPlainObject(action.edit)) return state;
      const plan = applyEdit(state.plan, action.edit);
      return plan === state.plan ? state : { ...state, plan };
    }
    case 'SET_MEAL_MODE': {
      // Cambia el perfil y el plan a la vez (un solo paso para deshacer).
      if (!state.profile || !state.plan || (action.meals !== 'cena' && action.meals !== 'comida-cena')) return state;
      if (state.profile.meals === action.meals && state.plan.meals === action.meals) return state;
      // `plan` opcional: el plan ya convertido y con los huecos nuevos rellenos.
      const plan = isPlainObject(action.plan) && action.plan.meals === action.meals
        ? normalizePlan(action.plan)
        : changeMealMode(state.plan, action.meals);
      return { ...state, profile: { ...state.profile, meals: action.meals }, plan };
    }
    case 'TOGGLE_CHECK': {
      if (!isShoppingKey(action.key)) return state;
      const checked = { ...state.shopping.checked };
      if (checked[action.key]) delete checked[action.key];
      else if (Object.keys(checked).length < SHOPPING_LIMITS.checked) checked[action.key] = true;
      return withShopping(state, { checked });
    }
    case 'CLEAR_CHECKS':
      return Object.keys(state.shopping.checked).length === 0 ? state : withShopping(state, { checked: {} });
    case 'ADD_CUSTOM': {
      const text = cleanText(action.text, SHOPPING_LIMITS.text);
      if (!text || !isCustomId(action.id) || state.shopping.custom.length >= SHOPPING_LIMITS.custom) return state;
      if (state.shopping.custom.some((c) => c.id === action.id)) return state;
      const aisle = Object.hasOwn(AISLES, action.aisle) ? action.aisle : OTHER_AISLE;
      return withShopping(state, { custom: [...state.shopping.custom, { id: action.id, text, aisle }] });
    }
    case 'REMOVE_CUSTOM': {
      const custom = state.shopping.custom.filter((c) => c.id !== action.id);
      if (custom.length === state.shopping.custom.length) return state;
      const checked = { ...state.shopping.checked };
      delete checked[`custom:${action.id}`];
      return withShopping(state, { custom, checked });
    }
    case 'SET_RECEIVED': {
      const r = validateShoppingList(action.list, AISLES);
      return r.ok ? { ...state, received: r.list } : state;
    }
    case 'TOGGLE_RECEIVED_CHECK': {
      const r = state.received;
      if (!r || !Number.isInteger(action.index) || action.index < 0 || action.index >= r.items.length) return state;
      const checked = r.checked.includes(action.index)
        ? r.checked.filter((i) => i !== action.index)
        : [...r.checked, action.index].sort((a, b) => a - b);
      return { ...state, received: { ...r, checked } };
    }
    case 'CLEAR_RECEIVED':
      return state.received ? { ...state, received: null } : state;

    // --- Recetas ---
    case 'TOGGLE_FAVORITE': {
      if (!recipeExists(state, action.id)) return state;
      const fav = state.favorites.includes(action.id);
      return {
        ...state,
        favorites: fav ? without(state.favorites, action.id) : [...state.favorites, action.id],
        discarded: fav ? state.discarded : without(state.discarded, action.id),
      };
    }
    case 'TOGGLE_DISCARD': {
      if (!recipeExists(state, action.id)) return state;
      const dis = state.discarded.includes(action.id);
      return {
        ...state,
        discarded: dis ? without(state.discarded, action.id) : [...state.discarded, action.id],
        favorites: dis ? state.favorites : without(state.favorites, action.id),
      };
    }
    case 'SWIPE': {
      // Tarjetas: derecha = me gusta (favorita), izquierda = no me interesa.
      if (!recipeExists(state, action.id)) return state;
      const favorites = without(state.favorites, action.id);
      const discarded = without(state.discarded, action.id);
      return action.like
        ? { ...state, favorites: [...favorites, action.id], discarded }
        : { ...state, favorites, discarded: [...discarded, action.id] };
    }
    case 'SAVE_RECIPE': {
      const v = validateRecipe({ ...action.recipe, perServing: true }, RECIPE_CATALOG);
      if (!v.ok) return state;
      const exists = state.myRecipes.some((r) => r.id === v.recipe.id);
      if (!exists && state.myRecipes.length >= RECIPE_LIMITS.recipes) return state;
      const myRecipes = exists ? state.myRecipes.map((r) => (r.id === v.recipe.id ? v.recipe : r)) : [...state.myRecipes, v.recipe];
      const moments = isMoment(action.moment) ? withMoment(state.moments, v.recipe.id, action.moment) : state.moments;
      return { ...state, myRecipes, moments };
    }
    case 'DELETE_RECIPE': {
      if (!state.myRecipes.some((r) => r.id === action.id)) return state;
      return {
        ...state,
        myRecipes: state.myRecipes.filter((r) => r.id !== action.id),
        favorites: without(state.favorites, action.id),
        discarded: without(state.discarded, action.id),
        collections: state.collections.map((c) => ({ ...c, recipeIds: without(c.recipeIds, action.id) })),
        plan: mapPlanRecipes(state.plan, (v) => (v.recipeId === action.id ? null : v)),
        moments: withoutKey(state.moments, action.id),
      };
    }
    case 'RECORD_PRICES': {
      // No se deshace: es un registro de lo que ha pasado, no una edición.
      if (typeof action.key !== 'string' || !isIsoDate(action.today) || !Array.isArray(action.items)) return state;
      const priceHistory = recordPrices(state.priceHistory, action);
      return priceHistory === state.priceHistory ? state : { ...state, priceHistory };
    }
    case 'ADD_OFFER': {
      const v = validateOffer(action.offer, { chainIds: CHAIN_IDS, ingredientIds: INGREDIENT_SET, today: todayIso() });
      if (!v.ok) return state;
      const rest = state.offers.filter((o) => !(o.chainId === v.offer.chainId && o.ingId === v.offer.ingId) && o.id !== v.offer.id);
      if (rest.length >= MAX_OFFERS) return state;
      return { ...state, offers: [...rest, v.offer] };
    }
    case 'ADD_FRIDGE': {
      const v = validateFridgeItem(action.item, { getIngredient });
      if (!v.ok) return state;
      const exists = state.fridge.some((x) => x.id === v.item.id);
      if (!exists && state.fridge.length >= FRIDGE_LIMITS.items) return state;
      return { ...state, fridge: exists ? state.fridge.map((x) => (x.id === v.item.id ? v.item : x)) : [...state.fridge, v.item] };
    }
    case 'SET_GOALS': {
      const v = validateGoals(action.goals);
      if (!v.ok || (v.goals.protein === state.goals.protein && v.goals.kcal === state.goals.kcal)) return state;
      return { ...state, goals: v.goals };
    }
    case 'REMOVE_FRIDGE': {
      const fridge = state.fridge.filter((x) => x.id !== action.id);
      return fridge.length === state.fridge.length ? state : { ...state, fridge };
    }
    case 'DELETE_OFFER': {
      const offers = state.offers.filter((o) => o.id !== action.id);
      return offers.length === state.offers.length ? state : { ...state, offers };
    }
    case 'SET_MOMENT': {
      if (!isMoment(action.moment) || !recipeExists(state, action.id)) return state;
      if (state.moments[action.id] === action.moment) return state;
      const moments = withMoment(state.moments, action.id, action.moment);
      return moments === state.moments ? state : { ...state, moments };
    }
    case 'REPLACE_IN_PLAN': {
      if (!state.plan || !recipeExists(state, action.from) || !recipeExists(state, action.to)) return state;
      if (!Object.values(state.plan.slots).some((v) => isRecipeSlot(v) && v.recipeId === action.from)) return state;
      return { ...state, plan: mapPlanRecipes(state.plan, (v) => (v.recipeId === action.from ? { ...v, recipeId: action.to } : v)) };
    }
    case 'ADD_COLLECTION': {
      const name = cleanText(action.name, RECIPE_LIMITS.collectionName);
      if (!name || !isCollectionId(action.id) || state.collections.length >= RECIPE_LIMITS.collections) return state;
      if (state.collections.some((c) => c.id === action.id)) return state;
      const recipeIds = recipeExists(state, action.recipeId) ? [action.recipeId] : [];
      return { ...state, collections: [...state.collections, { id: action.id, name, recipeIds }] };
    }
    case 'RENAME_COLLECTION': {
      const name = cleanText(action.name, RECIPE_LIMITS.collectionName);
      if (!name) return state;
      return updateCollection(state, action.id, (c) => (c.name === name ? c : { ...c, name }));
    }
    case 'DELETE_COLLECTION': {
      const collections = state.collections.filter((c) => c.id !== action.id);
      return collections.length === state.collections.length ? state : { ...state, collections };
    }
    case 'TOGGLE_IN_COLLECTION': {
      if (!recipeExists(state, action.recipeId)) return state;
      return updateCollection(state, action.id, (c) => {
        if (c.recipeIds.includes(action.recipeId)) return { ...c, recipeIds: without(c.recipeIds, action.recipeId) };
        if (c.recipeIds.length >= RECIPE_LIMITS.collectionRecipes) return c;
        return { ...c, recipeIds: [...c.recipeIds, action.recipeId] };
      });
    }
    case 'SET_THEME':
      if (!Object.hasOwn(THEMES, action.theme)) return state;
      return { ...state, settings: { ...state.settings, theme: action.theme } };
    case 'SET_SETTINGS': {
      const settings = sanitizeSettings({ ...state.settings, ...(isPlainObject(action.settings) ? action.settings : {}) });
      return JSON.stringify(settings) === JSON.stringify(state.settings) ? state : { ...state, settings };
    }

    // --- Cambios fijos de ingrediente ---
    case 'ADD_SWAP': {
      // Sustituye una regla anterior con el mismo origen.
      const next = [...state.swaps.filter((r) => r.from !== action.from), { from: action.from, to: action.to }];
      const swaps = sanitizeSwaps(next, INGREDIENT_SET);
      return swaps.some((r) => r.from === action.from && r.to === action.to) ? { ...state, swaps } : state;
    }
    case 'REMOVE_SWAP': {
      const swaps = state.swaps.filter((r) => r.from !== action.from);
      return swaps.length === state.swaps.length ? state : { ...state, swaps };
    }

    // --- Gasto, precios y despensa ---
    case 'ADD_SPEND': {
      const v = validateSpend(action.entry, { chainIds: CHAIN_IDS, today: action.today ?? todayIso() });
      if (!v.ok || state.spend.some((e) => e.id === v.entry.id)) return state;
      const spend = [...state.spend, v.entry].sort((a, b) => a.date.localeCompare(b.date)).slice(-SPEND_LIMITS.entries);
      return { ...state, spend };
    }
    case 'DELETE_SPEND': {
      const spend = state.spend.filter((e) => e.id !== action.id);
      return spend.length === state.spend.length ? state : { ...state, spend };
    }
    case 'SET_OVERRIDES': {
      // [{ chainId, ingId, price, packQty, at }]: precios tuyos (de un ticket o a mano).
      if (!Array.isArray(action.items) || action.items.length === 0) return state;
      const overrides = sanitizeOverrides(mergeOverrides(state.overrides, action.items), INGREDIENT_SET);
      return { ...state, overrides };
    }
    case 'CLEAR_OVERRIDE': {
      if (!state.overrides[action.chainId]?.[action.ingId]) return state;
      const chain = { ...state.overrides[action.chainId] };
      delete chain[action.ingId];
      const overrides = { ...state.overrides, [action.chainId]: chain };
      if (Object.keys(chain).length === 0) delete overrides[action.chainId];
      return { ...state, overrides };
    }
    case 'TOGGLE_PANTRY': {
      if (!INGREDIENT_SET.has(action.id)) return state;
      const pantry = state.pantry.includes(action.id) ? without(state.pantry, action.id) : [...state.pantry, action.id];
      return { ...state, pantry };
    }
    case 'SET_PANTRY': {
      if (!Array.isArray(action.ids)) return state;
      return { ...state, pantry: [...new Set(action.ids.filter((id) => INGREDIENT_SET.has(id)))] };
    }
    case 'RESET':
      return action.state;
    default:
      throw new Error(`Acción desconocida: ${action.type}`);
  }
}

/**
 * Crea el almacén de estado.
 * @param {object} initial
 * @param {(state: object) => void} [persist]  se llama tras cada cambio
 */
export function createStore(initial, persist = () => {}) {
  let state = initial;
  let past = [];
  const listeners = new Set();

  const emit = () => {
    persist(state);
    for (const fn of listeners) fn(state);
  };

  return {
    getState: () => state,
    canUndo: () => past.length > 0,
    dispatch(action) {
      const next = reduce(state, action);
      if (next === state) return;
      if (UNDOABLE.has(action.type)) {
        past.push(state);
        if (past.length > UNDO_LIMIT) past = past.slice(-UNDO_LIMIT);
      }
      if (action.type === 'RESET') past = [];
      state = next;
      emit();
    },
    undo() {
      if (past.length === 0) return;
      state = past.pop();
      emit();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/**
 * Comprueba lo guardado en IndexedDB antes de usarlo. Lo escribe solo esta app,
 * pero si algo no cuadra (versión vieja, datos corruptos) se descarta esa parte
 * en vez de romper el arranque. La validación completa de copias de seguridad
 * llega en la fase 4.
 */
export function loadState(raw, { normalizeProfile, defaultPantry, ingredientIds, recipeIds }) {
  const base = initialState(defaultPantry);
  if (!isPlainObject(raw) || raw.schema !== SCHEMA) return base;

  const profileResult = raw.profile ? normalizeProfile(raw.profile) : null;
  const profile = profileResult?.ok ? profileResult.profile : null;
  const ingSet = new Set(ingredientIds);
  const myRecipes = sanitizeRecipes(raw.myRecipes, RECIPE_CATALOG);
  const recSet = new Set([...recipeIds, ...myRecipes.map((r) => r.id)]);
  const idList = (v, allowed) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && allowed.has(x)) : []);

  return {
    ...base,
    profile,
    plan: profile ? sanitizePlan(raw.plan, recSet) : null,
    favorites: idList(raw.favorites, recSet),
    discarded: idList(raw.discarded, recSet),
    overrides: sanitizeOverrides(raw.overrides, ingSet),
    pantry: Array.isArray(raw.pantry) ? idList(raw.pantry, ingSet) : base.pantry,
    settings: sanitizeSettings(raw.settings),
    seed: Number.isInteger(raw.seed) && raw.seed > 0 ? raw.seed : 1,
    shopping: sanitizeShopping(raw.shopping, AISLES),
    received: loadReceived(raw.received),
    myRecipes,
    collections: sanitizeCollections(raw.collections, recSet),
    spend: sanitizeSpend(raw.spend, { chainIds: CHAIN_IDS, today: todayIso() }),
    swaps: sanitizeSwaps(raw.swaps, ingSet),
    moments: sanitizeMoments(raw.moments, recSet),
    goals: sanitizeGoals(raw.goals),
    fridge: sanitizeFridge(raw.fridge, { getIngredient: (id) => (ingSet.has(id) ? getIngredient(id) : null) }),
    offers: sanitizeOffers(raw.offers, { chainIds: CHAIN_IDS, ingredientIds: ingSet, today: todayIso() }),
    priceHistory: sanitizePriceHistory(raw.priceHistory, { chainIds: CHAIN_IDS, zoneIds: ZONE_IDS, ingredientIds, today: todayIso() }),
  };
}

function loadReceived(raw) {
  if (raw === null || raw === undefined) return null;
  const r = validateShoppingList(raw, AISLES);
  return r.ok ? r.list : null;
}

function sanitizePlan(plan, recSet) {
  if (!isPlainObject(plan) || !isPlainObject(plan.slots)) return null;
  if (plan.meals !== 'cena' && plan.meals !== 'comida-cena') return null;
  const slots = {};
  for (const [k, v] of Object.entries(plan.slots)) {
    if (!/^(lun|mar|mie|jue|vie|sab|dom)-(comida|cena)$/.test(k)) continue;
    if (isRecipeSlot(v) && recSet.has(v.recipeId)) {
      const covers = Number.isInteger(v.covers) && v.covers >= 1 && v.covers <= 4 ? v.covers : 1;
      slots[k] = { recipeId: v.recipeId, covers, locked: v.locked === true };
    } else if (isPlainObject(v) && typeof v.leftoverOf === 'string') {
      slots[k] = { leftoverOf: v.leftoverOf };
    } else {
      slots[k] = null;
    }
  }
  // Recalcula las sobras: descarta las que apuntan a huecos que ya no existen.
  return normalizePlan({ meals: plan.meals, slots });
}

function sanitizeOverrides(raw, ingSet) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  for (const [chainId, items] of Object.entries(raw)) {
    if (!CHAIN_IDS.includes(chainId) || !isPlainObject(items)) continue;
    for (const [ingId, o] of Object.entries(items)) {
      if (!ingSet.has(ingId) || !isPlainObject(o)) continue;
      if (typeof o.price !== 'number' || !(o.price > 0 && o.price <= 500)) continue;
      const entry = { price: Math.round(o.price * 100) / 100 };
      if (typeof o.packQty === 'number' && o.packQty > 0 && o.packQty <= 100_000) entry.packQty = o.packQty;
      if (typeof o.at === 'string' && isIsoDate(o.at.slice(0, 10))) entry.at = o.at.slice(0, 10);
      if (o.via === 'ticket') entry.via = 'ticket';
      out[chainId] ??= {};
      out[chainId][ingId] = entry;
    }
  }
  return out;
}
