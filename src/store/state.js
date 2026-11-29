// Estado de la app: un único objeto, cambiado solo mediante acciones.
//
// reduce(estado, acción) es una función pura. Eso permite:
//  - deshacer: guardamos los estados anteriores (hasta 30) y volvemos atrás;
//  - recalcular lista y totales en cada cambio (el "tiempo real").

import { isPlainObject } from '../domain/validate.js';
import { isRecipeSlot, normalizePlan, applyEdit, changeMealMode } from '../domain/plan.js';
import {
  sanitizeShopping, validateShoppingList, cleanText, isShoppingKey, isCustomId, OTHER_AISLE, SHOPPING_LIMITS,
} from '../domain/shopping.js';
import { AISLES } from '../data/chains.js';

export const SCHEMA = 1;
export const UNDO_LIMIT = 30;
export const THEMES = Object.freeze({ auto: 'Automático', light: 'Claro', dark: 'Oscuro' });

export function initialState(defaultPantry = []) {
  return {
    schema: SCHEMA,
    profile: null,
    plan: null,
    favorites: [],
    discarded: [],
    overrides: {},
    pantry: [...defaultPantry],
    settings: { theme: 'auto' },
    seed: 1,
    shopping: { checked: {}, custom: [] },
    received: null,
  };
}

// Acciones que se pueden deshacer.
const UNDOABLE = new Set(['SET_PROFILE', 'SET_PLAN', 'TOGGLE_LOCK', 'EDIT_PLAN', 'SET_MEAL_MODE', 'REMOVE_CUSTOM']);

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
    case 'SET_THEME':
      if (!Object.hasOwn(THEMES, action.theme)) return state;
      return { ...state, settings: { ...state.settings, theme: action.theme } };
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
  const recSet = new Set(recipeIds);
  const idList = (v, allowed) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && allowed.has(x)) : []);

  return {
    ...base,
    profile,
    plan: profile ? sanitizePlan(raw.plan, recSet) : null,
    favorites: idList(raw.favorites, recSet),
    discarded: idList(raw.discarded, recSet),
    overrides: sanitizeOverrides(raw.overrides, ingSet),
    pantry: Array.isArray(raw.pantry) ? idList(raw.pantry, ingSet) : base.pantry,
    settings: { theme: Object.hasOwn(THEMES, raw.settings?.theme) ? raw.settings.theme : 'auto' },
    seed: Number.isInteger(raw.seed) && raw.seed > 0 ? raw.seed : 1,
    shopping: sanitizeShopping(raw.shopping, AISLES),
    received: loadReceived(raw.received),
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
    if (!/^[a-z-]{1,30}$/.test(chainId) || !isPlainObject(items)) continue;
    for (const [ingId, o] of Object.entries(items)) {
      if (!ingSet.has(ingId) || !isPlainObject(o)) continue;
      if (typeof o.price !== 'number' || !(o.price > 0 && o.price <= 500)) continue;
      out[chainId] ??= {};
      out[chainId][ingId] = {
        price: o.price,
        packQty: typeof o.packQty === 'number' && o.packQty > 0 ? o.packQty : undefined,
        at: typeof o.at === 'string' ? o.at.slice(0, 10) : undefined,
      };
    }
  }
  return out;
}
