// Tarjetas para deslizar: derecha = me gusta (favorita), izquierda = no me
// interesa (el generador no la propondrá). También con botones y flechas del
// teclado. Todo se puede deshacer.

import { h } from '../dom.js';
import { discoverQueue } from '../../domain/user-recipes.js';
import { recipeNutrition } from '../../domain/nutrition.js';
import { costPerServing } from '../../domain/pricing.js';
import { RECIPE_TYPES } from '../../data/recipes.js';
import { getIngredient } from '../../data/ingredients.js';
import { euros } from '../format.js';
import { subnav, thumb } from './recipes.js';

const THRESHOLD = 90;
// "Saltar" solo dura mientras la app está abierta.
const skipped = new Set();
let keyHandler = null;

function reducedMotion() {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

export function renderDiscover(ctx) {
  const { state } = ctx;
  const queue = discoverQueue(ctx.recipes, {
    profile: state.profile,
    favorites: new Set(state.favorites),
    discarded: new Set(state.discarded),
    getIngredient,
    skipped,
  });
  const recipe = queue[0] ?? null;

  if (keyHandler) document.removeEventListener('keydown', keyHandler);
  keyHandler = null;

  const header = [
    h('header', { class: 'view-header' }, h('h1', null, 'Descubrir')),
    subnav('descubrir'),
  ];

  if (!recipe) {
    return h('section', { class: 'view' }, ...header,
      h('div', { class: 'card stack-sm' },
        h('p', null, 'Has repasado todas las recetas que encajan con tu perfil.'),
        h('p', { class: 'muted' }, `Favoritas: ${state.favorites.length}. Descartadas: ${state.discarded.length}.`),
        h('div', { class: 'row' },
          skipped.size > 0 ? h('button', { type: 'button', class: 'btn', onClick: () => { skipped.clear(); ctx.rerender(); } }, 'Ver las saltadas') : null,
          h('button', { type: 'button', class: 'btn', disabled: !ctx.store.canUndo(), onClick: () => ctx.store.undo() }, 'Deshacer'))));
  }

  const n = recipeNutrition(recipe, getIngredient);
  const cost = costPerServing(recipe, ctx.derived.priceCtx);
  let busy = false;

  const card = h('article', { class: 'swipe-card', tabindex: '0', 'aria-label': `${recipe.name}. Flecha derecha: me gusta. Flecha izquierda: no me interesa.` },
    thumb(ctx, recipe, 'swipe-photo'),
    h('div', { class: 'swipe-body' },
      h('h2', null, recipe.name),
      h('p', { class: 'muted' }, `${RECIPE_TYPES[recipe.type]} · ${recipe.time} min · ${euros(cost)}/ración`),
      h('p', null, `${n.kcal} kcal · ${n.protein} g proteína · ${n.carbs} g hidratos · ${n.fat} g grasa`),
      h('p', { class: 'muted small' }, recipe.ingredients.map((i) => getIngredient(i.id).name).join(', '))),
    h('span', { class: 'swipe-stamp stamp-like', 'aria-hidden': 'true' }, 'ME GUSTA'),
    h('span', { class: 'swipe-stamp stamp-nope', 'aria-hidden': 'true' }, 'NO'));

  function decide(like) {
    if (busy) return;
    busy = true;
    const done = () => {
      ctx.store.dispatch({ type: 'SWIPE', id: recipe.id, like });
      ctx.actions.toast(like ? `"${recipe.name}" en favoritas.` : `"${recipe.name}" descartada.`, true);
    };
    if (reducedMotion()) { done(); return; }
    card.classList.add(like ? 'fly-right' : 'fly-left');
    setTimeout(done, 220);
  }
  function skip() {
    skipped.add(recipe.id);
    ctx.rerender();
  }

  // Arrastre con el dedo o el ratón (Pointer Events).
  let startX = null;
  let dx = 0;
  card.addEventListener('pointerdown', (ev) => {
    if (busy || ev.button > 0) return;
    startX = ev.clientX;
    dx = 0;
    card.setPointerCapture(ev.pointerId);
    card.classList.add('is-dragging');
  });
  card.addEventListener('pointermove', (ev) => {
    if (startX === null) return;
    dx = ev.clientX - startX;
    card.style.setProperty('--dx', `${dx}px`);
    card.classList.toggle('show-like', dx > THRESHOLD / 2);
    card.classList.toggle('show-nope', dx < -THRESHOLD / 2);
  });
  const end = () => {
    if (startX === null) return;
    startX = null;
    card.classList.remove('is-dragging', 'show-like', 'show-nope');
    if (Math.abs(dx) > THRESHOLD) decide(dx > 0);
    else card.style.setProperty('--dx', '0px');
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);

  keyHandler = (ev) => {
    if (!location.hash.startsWith('#/recetas/descubrir')) {
      document.removeEventListener('keydown', keyHandler);
      return;
    }
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
    if (ev.key === 'ArrowRight') decide(true);
    if (ev.key === 'ArrowLeft') decide(false);
  };
  document.addEventListener('keydown', keyHandler);

  return h('section', { class: 'view' }, ...header,
    h('p', { class: 'muted small' }, `Quedan ${queue.length}. Desliza a la derecha si te apetece (favorita) o a la izquierda si no (el generador no la propondrá).`),
    h('div', { class: 'swipe-stage' }, card),
    h('div', { class: 'swipe-actions' },
      h('button', { type: 'button', class: 'btn btn-danger', onClick: () => decide(false) }, 'No me interesa'),
      h('button', { type: 'button', class: 'btn', onClick: skip }, 'Saltar'),
      h('a', { class: 'btn', href: `#/receta/${recipe.id}` }, 'Ver'),
      h('button', { type: 'button', class: 'btn btn-primary', onClick: () => decide(true) }, 'Me gusta')),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-small', disabled: !ctx.store.canUndo(), onClick: () => ctx.store.undo() }, 'Deshacer')));
}
