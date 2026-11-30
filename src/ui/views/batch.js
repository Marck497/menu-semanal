// Vista de batch cooking: qué cocinar de una vez, en qué orden y cómo guardarlo.

import { h } from '../dom.js';
import { buildBatchPlan, FRIDGE_DAYS } from '../../domain/batch.js';
import { DAYS, MEAL_NAMES, parseSlotKey } from '../../domain/plan.js';
import { APPLIANCES } from '../../data/recipes.js';
import { getIngredient } from '../../data/ingredients.js';
import { quantity } from '../format.js';

const DAY_NAME = Object.fromEntries(DAYS.map((d) => [d.id, d.name]));

function whenText(keys) {
  return keys.map((k) => { const { day, meal } = parseSlotKey(k); return `${DAY_NAME[day].toLowerCase()} (${MEAL_NAMES[meal].toLowerCase()})`; }).join(', ');
}

function hours(min) {
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ''}`.trim() : `${min} min`;
}

export function renderBatch(ctx) {
  const { plan, profile } = ctx.state;
  const b = buildBatchPlan(plan, ctx.getRecipe, getIngredient, profile.people);
  const back = h('a', { href: '#/semana', class: 'back' }, '← Tu semana');
  if (b.cook.length === 0 && b.fresh.length === 0) {
    return h('section', { class: 'view' }, back, h('h1', null, 'Batch cooking'), h('p', { class: 'card muted' }, 'Tu semana no tiene recetas todavía.'));
  }
  return h('section', { class: 'view' },
    back,
    h('header', { class: 'view-header' },
      h('h1', null, 'Batch cooking'),
      h('p', { class: 'lead' }, b.cook.length > 0
        ? `Cocina ${b.cook.length} ${b.cook.length === 1 ? 'receta' : 'recetas'} en una sesión (por ejemplo, el domingo): unas ${hours(b.parallelTime)} usando horno y fuegos a la vez (${hours(b.totalTime)} si fueran una detrás de otra).`
        : 'Esta semana todo es mejor hacerlo en el momento.')),
    b.prep.length > 0
      ? h('section', { class: 'card stack-sm', 'aria-label': 'Preparación común' },
        h('h2', { class: 'card-title' }, '1. Prepara todo de una vez'),
        h('p', { class: 'muted small' }, 'Lava, pela y pica primero lo que se repite. Separa en cuencos por receta.'),
        h('ul', { class: 'lines' }, b.prep.map((p) => {
          const ing = getIngredient(p.ingId);
          return h('li', { class: 'line' },
            h('div', { class: 'line-main' }, h('span', null, ing.name), h('span', { class: 'muted small' }, p.recipes.join(', '))),
            h('div', { class: 'line-side' }, h('span', null, quantity(p.qty, ing.unit))));
        })))
      : null,
    b.cook.length > 0
      ? h('section', { class: 'card stack-sm', 'aria-label': 'Orden de cocinado' },
        h('h2', { class: 'card-title' }, `${b.prep.length > 0 ? '2' : '1'}. Cocina en este orden`),
        h('p', { class: 'muted small' }, 'Primero el horno (lo precalientas una vez) y los guisos largos; mientras se hacen, lo demás en los fuegos.'),
        h('ol', { class: 'steps' }, b.cook.map((c) => h('li', null,
          h('a', { href: `#/receta/${c.recipe.id}` }, c.recipe.name),
          h('span', { class: 'muted small' }, ` · ${c.servings} ${c.servings === 1 ? 'ración' : 'raciones'} · ${c.recipe.time} min · ${APPLIANCES[c.appliance] ?? ''}`),
          h('br'),
          h('span', { class: ['small', c.freeze ? 'offer-note' : 'muted'] }, c.freeze
            ? `Para ${whenText(c.eatKeys)}: congela lo que se come del jueves en adelante y sácalo a la nevera la víspera.`
            : `Para ${whenText(c.eatKeys)}: en la nevera, en táper cerrado.`)))))
      : null,
    b.fresh.length > 0
      ? h('section', { class: 'card stack-sm', 'aria-label': 'Mejor en el momento' },
        h('h2', { class: 'card-title' }, 'Mejor hacerlo en el momento'),
        h('p', { class: 'muted small' }, `Huevos, ensaladas, plancha y platos rápidos, o lo que no aguanta más de ${FRIDGE_DAYS} días y no congela bien.`),
        h('ul', { class: 'plain-list' }, b.fresh.map((c) => h('li', null,
          h('a', { href: `#/receta/${c.recipe.id}` }, c.recipe.name),
          h('span', { class: 'muted small' }, ` · ${whenText(c.eatKeys)} · ${c.recipe.time} min`)))))
      : null,
    h('p', { class: 'muted small' }, 'Consejo general: enfría rápido antes de guardar, etiqueta los tápers con la fecha y no recongeles lo descongelado.'));
}
