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
import { makeSwipeable, clearSwipeKeys } from '../swipe.js';

// "Saltar" solo dura mientras la app está abierta.
const skipped = new Set();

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

  clearSwipeKeys();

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
  const card = h('article', { class: 'swipe-card', tabindex: '0', 'aria-label': `${recipe.name}. Flecha derecha: me gusta. Flecha izquierda: no me interesa.` },
    thumb(ctx, recipe, 'swipe-photo'),
    h('div', { class: 'swipe-body' },
      h('h2', null, recipe.name),
      h('p', { class: 'muted' }, `${RECIPE_TYPES[recipe.type]} · ${recipe.time} min · ${euros(cost)}/ración`),
      h('p', null, `${n.kcal} kcal · ${n.protein} g proteína · ${n.carbs} g hidratos · ${n.fat} g grasa`),
      h('p', { class: 'muted small' }, recipe.ingredients.map((i) => getIngredient(i.id).name).join(', '))),
    h('span', { class: 'swipe-stamp stamp-like', 'aria-hidden': 'true' }, 'ME GUSTA'),
    h('span', { class: 'swipe-stamp stamp-nope', 'aria-hidden': 'true' }, 'NO'));

  const decide = makeSwipeable(card, {
    routePrefix: '#/recetas/descubrir',
    onDecide: (like) => {
      ctx.store.dispatch({ type: 'SWIPE', id: recipe.id, like });
      ctx.actions.toast(like ? `"${recipe.name}" en favoritas.` : `"${recipe.name}" descartada.`, true);
    },
  });
  function skip() {
    skipped.add(recipe.id);
    ctx.rerender();
  }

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
