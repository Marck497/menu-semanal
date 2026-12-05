// Arranque de la app: base de datos, estado, precios, router y service worker.

import { h, mount, serviceWorkerUrl } from './ui/dom.js';
import { openDB } from './store/db.js';
import { createStore, initialState, loadState } from './store/state.js';
import { CHAINS, CHAIN_IDS, getChain } from './data/chains.js';
import { ZONE_IDS } from './data/zones.js';
import { INGREDIENTS, INGREDIENT_IDS, getIngredient } from './data/ingredients.js';
import { RECIPES, APPLIANCES, RECIPE_TYPES } from './data/recipes.js';
import bundledPack from './data/prices.js';
import { PRICE_KEYS } from './data/keys.js';
import { normalizeProfile } from './domain/profile.js';
import { newestEnvelope, acceptNewer, parseEnvelopeText, compareVersions } from './domain/price-sync.js';
import { isNative, fetchPackText, fetchLatestVersion, RELEASES_URL } from './native/android.js';
import { createPriceContext, priceNeeds, weeklyBudget, todayIso, packAgeDays, resolvePrice } from './domain/pricing.js';
import { historyKey, unitPrice, recordPrices } from './domain/price-history.js';
import { compareChains } from './domain/compare.js';
import { fridgeStock, fridgeWeights } from './domain/fridge.js';
import { planNeeds, changeMealMode } from './domain/plan.js';
import { generatePlan } from './domain/generator.js';
import { renderOnboarding } from './ui/views/onboarding.js';
import { renderWeek } from './ui/views/week.js';
import { renderBatch } from './ui/views/batch.js';
import { renderPick } from './ui/views/pick.js';
import { renderSettings } from './ui/views/settings.js';
import { renderSpend } from './ui/views/spend.js';
import { renderShopping } from './ui/views/shopping.js';
import { renderRecipes } from './ui/views/recipes.js';
import { createPhotoStore } from './ui/photo.js';
import { buildBackup, parseBackup, bytesToBase64 } from './domain/backup.js';
import { applySwaps } from './domain/swaps.js';
import { applyMoment } from './domain/moments.js';
import { downloadJson } from './ui/share.js';
import { APP_VERSION } from './version.js';

// No dejamos que otra web nos meta en un iframe (la CSP en <meta> no admite
// frame-ancestors, así que lo comprobamos aquí).
if (window.top !== window.self) {
  document.body.textContent = 'Esta app no se puede abrir dentro de otra página.';
  throw new Error('framed');
}

const CATALOG = Object.freeze({
  chainIds: CHAIN_IDS,
  zoneIds: ZONE_IDS,
  ingredientIds: INGREDIENT_IDS,
  applianceIds: Object.keys(APPLIANCES),
  typeIds: Object.keys(RECIPE_TYPES),
  getIngredient,
});
const DEFAULT_PANTRY = INGREDIENTS.filter((i) => i.pantry).map((i) => i.id);
const normalize = (p) => normalizeProfile(p, CATALOG);

const TABS = [
  { id: 'semana', label: 'Semana' },
  { id: 'compra', label: 'Compra' },
  { id: 'recetas', label: 'Recetas' },
  { id: 'gasto', label: 'Gasto' },
  { id: 'ajustes', label: 'Ajustes' },
];

// El pack que viene con la app y, en Android, el último descargado (guardado
// en IndexedDB como sobre firmado, que se vuelve a verificar en cada arranque).
async function loadPack(stored) {
  const best = await newestEnvelope([bundledPack, stored], { keys: PRICE_KEYS, catalog: CATALOG });
  if (best === null) return { kind: 'none' };
  if (!best.ok) return { kind: 'invalid', error: best.error };
  return { kind: 'ok', pack: best.pack, warnings: best.warnings };
}

function applyAppearance(settings) {
  const root = document.documentElement;
  if (settings.theme === 'light' || settings.theme === 'dark') root.dataset.theme = settings.theme;
  else delete root.dataset.theme;
  root.dataset.accent = settings.accent;
  root.dataset.font = settings.fontSize;
  if (settings.compact) root.dataset.density = 'compact';
  else delete root.dataset.density;
}

/** '#/receta/abc' → { route: 'receta', param: 'abc' }. Solo [a-z0-9-]. */
function currentRoute() {
  const m = /^#\/([a-z]+)(?:\/([a-z0-9-]{1,60}))?(?:\/([a-z0-9-]{1,60}))?$/.exec(location.hash);
  if (!m) return { route: null, parts: [] };
  return { route: m[1], parts: [m[2], m[3]].filter(Boolean) };
}

// Recetario completo (base + propias) con los cambios fijos de ingrediente
// aplicados. Se recalcula solo si cambian las propias o los cambios.
let recipeCache = { mine: null, swaps: null, moments: null, list: RECIPES, byId: new Map(RECIPES.map((r) => [r.id, r])) };
function recipeCatalog(state) {
  if (recipeCache.mine !== state.myRecipes || recipeCache.swaps !== state.swaps || recipeCache.moments !== state.moments) {
    const list = [...RECIPES, ...state.myRecipes].map((r) => applyMoment(applySwaps(r, state.swaps, getIngredient), state.moments));
    recipeCache = { mine: state.myRecipes, swaps: state.swaps, moments: state.moments, list, byId: new Map(list.map((r) => [r.id, r])) };
  }
  return recipeCache;
}

async function main() {
  const root = document.getElementById('app');
  let db = null;
  try {
    db = await openDB();
  } catch {
    mount(root, h('p', { class: 'banner banner-warn' }, 'No se puede guardar nada en este navegador (IndexedDB no disponible o bloqueado). Prueba fuera del modo privado.'));
    return;
  }

  const raw = await db.get('state', 'app').catch(() => null);
  const LOAD_OPTIONS = {
    normalizeProfile: normalize,
    defaultPantry: DEFAULT_PANTRY,
    ingredientIds: INGREDIENT_IDS,
    recipeIds: RECIPES.map((r) => r.id),
  };
  const startState = loadState(raw, LOAD_OPTIONS);

  // Guardado inmediato tras cada cambio. Si ya hay una escritura en curso, se
  // guarda el último estado al terminar (nunca se pierde el último cambio ni se
  // escriben estados viejos encima de nuevos).
  let saving = false;
  let pending = null;
  async function save(state) {
    pending = state;
    if (saving) return;
    saving = true;
    while (pending) {
      const s = pending;
      pending = null;
      try {
        await db.put('state', 'app', s);
      } catch {
        showToast('No se han podido guardar los cambios.');
      }
    }
    saving = false;
  }
  const store = createStore(startState, save);
  // Fotos de recetas propias: Blob en IndexedDB, mostradas con URL blob:.
  const photos = createPhotoStore(db, () => render());
  photos.cleanup(new Set(startState.myRecipes.filter((r) => r.photo).map((r) => r.id))).catch(() => {});

  const storedPack = await db.get('state', STORED_PACK_KEY).catch(() => null);
  const today = todayIso();
  let packStatus;
  let pack;
  function usePack(packResult) {
    packStatus = packResult.kind === 'ok'
      ? { ...packResult, age: packAgeDays(packResult.pack, today) }
      : packResult;
    pack = packResult.kind === 'ok' ? packResult.pack : null;
  }
  usePack(await loadPack(storedPack));

  let lastGeneration = null;

  function priceContextFor(state) {
    return createPriceContext({
      chain: getChain(state.profile.chainId),
      zoneId: state.profile.zoneId,
      chains: CHAINS,
      zoneIds: ZONE_IDS,
      pack,
      overrides: state.overrides,
      today,
      getIngredient,
      offers: state.offers,
      stock: fridgeStock(state.fridge, today),
    });
  }

  function generate(state, { currentPlan = state.plan, profile = state.profile, fillOnly = false, alsoDiscard = [] } = {}) {
    const result = generatePlan({
      recipes: recipeCatalog(state).list,
      profile,
      currentPlan,
      favorites: state.favorites,
      discarded: alsoDiscard.length > 0 ? [...state.discarded, ...alsoDiscard] : state.discarded,
      priceCtx: priceContextFor(state),
      pantry: new Set(state.pantry),
      getIngredient,
      seed: state.seed,
      fillOnly,
      fridge: fridgeWeights(state.fridge, today),
      goals: state.goals,
    });
    lastGeneration = result;
    return result;
  }

  function regenerate(state = store.getState()) {
    store.dispatch({ type: 'SET_PLAN', plan: generate(state).plan });
  }

  const actions = {
    regenerate: () => regenerate(),
    /** Edición del menú a mano; avisa con opción de deshacer. */
    editPlan(edit, message) {
      const before = store.getState().plan;
      store.dispatch({ type: 'EDIT_PLAN', edit });
      if (store.getState().plan !== before && message) showToast(message, () => store.undo());
    },
    /** Termina "Elegir deslizando": fija lo elegido y la app rellena el resto. */
    applyPicks(plan, rejected) {
      const state = store.getState();
      const filled = generate(state, { currentPlan: plan, fillOnly: true, alsoDiscard: [...rejected] }).plan;
      store.dispatch({ type: 'SET_PLAN', plan: filled });
      location.hash = '#/semana';
      showToast('Semana lista con lo que has elegido.', () => store.undo());
    },
    fillEmpty() {
      const state = store.getState();
      store.dispatch({ type: 'SET_PLAN', plan: generate(state, { fillOnly: true }).plan });
      showToast('Huecos rellenados.', () => store.undo());
    },
    setMealMode(meals) {
      const state = store.getState();
      const profile = { ...state.profile, meals };
      const converted = changeMealMode(state.plan, meals);
      const { plan } = generate(state, { currentPlan: converted, profile, fillOnly: true });
      store.dispatch({ type: 'SET_MEAL_MODE', meals, plan });
      showToast(meals === 'cena' ? 'Ahora solo planificas cenas.' : 'Añadidas las comidas; tus cenas se mantienen.', () => store.undo());
    },
    toast: (text, undo) => showToast(text, undo ? () => store.undo() : null),
    saveProfile(input) {
      const result = normalize(input);
      if (!result.ok) return result;
      store.dispatch({ type: 'SET_PROFILE', profile: result.profile });
      regenerate(store.getState());
      if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
      location.hash = '#/semana';
      return result;
    },
    parseBackup(text) {
      return parseBackup(text, (raw) => loadState(raw, LOAD_OPTIONS));
    },
    async downloadBackup() {
      const state = store.getState();
      const photoData = {};
      for (const r of state.myRecipes.filter((x) => x.photo)) {
        const blob = await db.get('photos', r.id).catch(() => null);
        if (blob instanceof Blob) photoData[r.id] = `data:${blob.type || 'image/jpeg'};base64,${bytesToBase64(new Uint8Array(await blob.arrayBuffer()))}`;
      }
      const where = await downloadJson(`menu-semanal-copia-${todayIso()}.json`, buildBackup(state, photoData, { appVersion: APP_VERSION, createdAt: todayIso() }));
      if (where === null) showToast('No se ha podido guardar la copia.');
      else if (where === 'compartir') showToast('Elige dónde guardar la copia: contiene todos tus datos.');
      else showToast(`${where === 'descargas' ? 'Copia descargada' : `Copia guardada en ${where}`}. Guárdala en un sitio seguro: contiene todos tus datos.`);
    },
    async restoreBackup(parsed) {
      try {
        await db.clearAll();
        for (const p of parsed.photos) await db.put('photos', p.id, new Blob([p.bytes], { type: p.type }));
        await db.put('state', 'app', parsed.state);
      } catch {
        showToast('No se ha podido restaurar la copia.');
        return;
      }
      location.hash = '#/semana';
      location.reload();
    },
    async clearAll() {
      await db.clearAll();
      store.dispatch({ type: 'RESET', state: initialState(DEFAULT_PANTRY) });
      location.hash = '#/semana';
      showToast('Datos borrados.');
    },
  };

  // Derivados que dependen del estado: se recalculan en cada render.
  function derive(state) {
    const priceCtx = priceContextFor(state);
    const { byId } = recipeCatalog(state);
    const needs = planNeeds(state.plan, (id) => byId.get(id) ?? null, state.profile.people);
    return {
      priceCtx,
      priced: priceNeeds(needs, priceCtx, new Set(state.pantry)),
      weekly: weeklyBudget(state.profile),
      packStatus,
      lastGeneration,
      // Se calcula solo si la vista lo pide (son 5 tickets).
      compare: () => compareChains({
        needs,
        chains: CHAINS,
        makeCtx: (chainId) => priceContextFor({ ...state, profile: { ...state.profile, chainId } }),
        pantry: new Set(state.pantry),
        getIngredient,
        currentId: state.profile.chainId,
      }),
    };
  }

  const mainEl = document.getElementById('main');
  const nav = document.getElementById('tabs');
  let lastRoute = null;

  function render() {
    const state = store.getState();
    applyAppearance(state.settings);
    let { route, parts } = currentRoute();
    route ??= state.settings.tabOrder[0];
    const needsProfile = !state.profile || !state.plan;
    if (needsProfile && route !== 'ajustes') route = 'perfil';

    const cat = recipeCatalog(state);
    const ctx = {
      state, store, actions, getRecipe: (id) => cat.byId.get(id) ?? null, recipes: cat.list, rerender: render, today, photos, route: parts,
    };
    let view;
    if (route === 'perfil') view = renderOnboarding(ctx);
    else if (route === 'ajustes') view = renderSettings({ ...ctx, derived: { packStatus } });
    else if (route === 'gasto') view = renderSpend({ ...ctx, derived: derive(state), route: parts });
    else if (route === 'semana' && parts[0] === 'batch') view = renderBatch(ctx);
    else if (route === 'semana' && parts[0] === 'elegir') view = renderPick({ ...ctx, derived: derive(state) });
    else if (route === 'semana') view = renderWeek({ ...ctx, derived: derive(state) });
    else if (route === 'compra') view = renderShopping({ ...ctx, derived: derive(state), route: parts });
    else if (route === 'recetas' || route === 'receta') view = renderRecipes({ ...ctx, derived: derive(state), route: [route, ...parts] });
    else view = renderWeek({ ...ctx, derived: derive(state) });

    const scroll = window.scrollY;
    mount(mainEl, view);
    const routeKey = [route, ...parts].join('/');
    if (routeKey === lastRoute) window.scrollTo(0, scroll);
    else window.scrollTo(0, 0);
    lastRoute = routeKey;

    const tabs = state.settings.tabOrder.map((id) => TABS.find((t) => t.id === id)).filter(Boolean);
    mount(nav, tabs.map((t) => h('a', {
      href: `#/${t.id}`,
      class: ['tab', (route === t.id || (t.id === 'recetas' && route === 'receta')) && 'is-active'],
      'aria-current': route === t.id ? 'page' : null,
    }, t.label)));
    nav.hidden = needsProfile;
  }

  store.subscribe(render);
  // Historial de precios: tras cada cambio de estado (y al arrancar, por si
  // ha llegado un pack nuevo), apunta los precios que han cambiado en todas las
  // cadenas de tu zona. Solo recalcula si cambian tus precios o tu zona.
  let tracked = { overrides: null, zoneId: null };
  function trackPrices(state) {
    if (!state.profile) return;
    if (tracked.overrides === state.overrides && tracked.zoneId === state.profile.zoneId) return;
    tracked = { overrides: state.overrides, zoneId: state.profile.zoneId };
    for (const chain of CHAINS) {
      const pctx = priceContextFor({ ...state, profile: { ...state.profile, chainId: chain.id } });
      const items = INGREDIENTS.map((ing) => {
        const p = resolvePrice(ing.id, pctx);
        const fromTicket = p.origin === 'manual' && state.overrides[chain.id]?.[ing.id]?.via === 'ticket';
        return { id: ing.id, unitPrice: unitPrice(p.price, p.packQty, ing.unit), origin: fromTicket ? 'ticket' : p.origin };
      });
      const action = { type: 'RECORD_PRICES', key: historyKey(chain.id, state.profile.zoneId), today, items };
      const current = store.getState();
      if (recordPrices(current.priceHistory, action) !== current.priceHistory) store.dispatch(action);
    }
  }
  store.subscribe(() => queueMicrotask(() => trackPrices(store.getState())));
  trackPrices(store.getState());

  window.addEventListener('hashchange', render);
  render();

  if (isNative()) {
    // La app Android no usa service worker: sus ficheros ya están en el móvil.
    // Los precios y el aviso de versión nueva se comprueban por red.
    const syncNow = () => syncNative(db, () => pack, (result) => {
      usePack(result);
      tracked = { overrides: null, zoneId: null };
      trackPrices(store.getState());
      render();
      showToast(`Precios actualizados (pack ${result.pack.id}).`);
    });
    syncNow();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
  } else {
    registerServiceWorker();
  }
}

// --- App Android: precios y versión nueva -----------------------------------

const STORED_PACK_KEY = 'pricePack';
const SYNC_KEY = 'nativeSync';
const SYNC_EVERY_MS = 6 * 3600 * 1000;
let syncing = false;

async function syncNative(db, currentPack, onNewPack) {
  if (syncing) return;
  const last = await db.get('state', SYNC_KEY).catch(() => null);
  const lastAt = typeof last?.at === 'number' ? last.at : 0;
  if (typeof last?.latestVersion === 'string') showAppUpdate(last.latestVersion);
  if (Date.now() - lastAt < SYNC_EVERY_MS && Date.now() >= lastAt) return;
  syncing = true;
  try {
    let latestVersion = null;
    try {
      latestVersion = await fetchLatestVersion();
    } catch {
      // Sin conexión: lo intentamos la próxima vez.
    }
    let ok = latestVersion !== null;
    try {
      const parsed = parseEnvelopeText(await fetchPackText());
      if (parsed.ok) {
        const r = await acceptNewer(parsed.envelope, currentPack(), { keys: PRICE_KEYS, catalog: CATALOG });
        if (r.ok) {
          await db.put('state', STORED_PACK_KEY, r.envelope);
          onNewPack({ kind: 'ok', pack: r.pack, warnings: r.warnings });
        }
      }
      ok = true;
    } catch {
      // Sin conexión o respuesta no válida.
    }
    if (ok) await db.put('state', SYNC_KEY, { at: Date.now(), latestVersion }).catch(() => {});
    if (latestVersion) showAppUpdate(latestVersion);
  } finally {
    syncing = false;
  }
}

function showAppUpdate(latest) {
  if (compareVersions(latest, APP_VERSION) <= 0) return;
  const banner = document.getElementById('update');
  mount(banner,
    h('span', null, `Hay una versión nueva de la app (${latest}).`),
    h('a', { class: 'btn btn-primary', href: RELEASES_URL, rel: 'noopener noreferrer', target: '_blank' }, 'Descargar'));
  banner.hidden = false;
}

let toastTimer = null;

/** Aviso breve. Con `undo`, añade un botón "Deshacer". */
function showToast(text, undo = null) {
  const el = document.getElementById('toast');
  clearTimeout(toastTimer);
  mount(el,
    h('span', null, text),
    undo ? h('button', { type: 'button', class: 'toast-action', onClick: () => { el.hidden = true; undo(); } }, 'Deshacer') : null);
  el.hidden = false;
  toastTimer = setTimeout(() => { el.hidden = true; }, undo ? 6000 : 3500);
}

// --- Service worker -------------------------------------------------------
// Las versiones que solo cambian datos (precios) se aplican solas en el
// siguiente arranque. Las que cambian código piden confirmación.

function askVersion(worker) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), 3000);
    channel.port1.onmessage = (ev) => { clearTimeout(timer); resolve(ev.data); };
    worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
  });
}

async function handleWaiting(worker) {
  const active = navigator.serviceWorker.controller;
  const [next, current] = await Promise.all([askVersion(worker), active ? askVersion(active) : null]);
  if (next && current && next.codeHash === current.codeHash) {
    worker.postMessage({ type: 'SKIP_WAITING' });
    return;
  }
  const banner = document.getElementById('update');
  mount(banner,
    h('span', null, 'Hay una versión nueva de la app.'),
    h('button', {
      type: 'button',
      class: 'btn btn-primary',
      onClick: () => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        worker.postMessage({ type: 'SKIP_WAITING' });
      },
    }, 'Actualizar'));
  banner.hidden = false;
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register(serviceWorkerUrl(), { scope: './' });
    if (reg.waiting && navigator.serviceWorker.controller) handleWaiting(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) handleWaiting(w);
      });
    });
  } catch {
    // Sin service worker la app funciona igual, solo que no offline.
  }
}

main();
