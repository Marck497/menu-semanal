// Estado de la app: un único objeto, cambiado solo mediante acciones.
//
// reduce(estado, acción) es una función pura. Eso permite:
//  - deshacer: guardamos los estados anteriores (hasta 30) y volvemos atrás;
//  - recalcular lista y totales en cada cambio (el "tiempo real").

import { isPlainObject } from '../domain/validate.js';
import { isRecipeSlot } from '../domain/plan.js';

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
  };
}

// Acciones que se pueden deshacer.
const UNDOABLE = new Set(['SET_PROFILE', 'SET_PLAN', 'TOGGLE_LOCK']);

export function reduce(state, action) {
  switch (action.type) {
    case 'SET_PROFILE':
      return { ...state, profile: action.profile };
    case 'SET_PLAN':
      return { ...state, plan: action.plan, seed: (state.seed + 1) >>> 0 || 1 };
    case 'TOGGLE_LOCK': {
      const v = state.plan?.slots?.[action.key];
      if (!isRecipeSlot(v)) return state;
      return { ...state, plan: { ...state.plan, slots: { ...state.plan.slots, [action.key]: { ...v, locked: !v.locked } } } };
    }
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
  };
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
  return { meals: plan.meals, slots };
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
