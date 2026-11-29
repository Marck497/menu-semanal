// Selector de recetas: un <dialog> con buscador.
//
// Muestra las recetas que encajan con el perfil (dieta, sin gluten,
// electrodomésticos, ingredientes a evitar) y no están descartadas, ordenadas
// por coste por ración con los precios de la cadena elegida.

import { h, mount } from '../dom.js';
import { recipeAllowed } from '../../domain/profile.js';
import { costPerServing } from '../../domain/pricing.js';
import { fitsMeal, momentOf } from '../../domain/moments.js';
import { MEAL_NAMES } from '../../domain/plan.js';
import { RECIPE_TYPES } from '../../data/recipes.js';
import { getIngredient } from '../../data/ingredients.js';
import { euros } from '../format.js';

/** Minúsculas y sin tildes, para buscar "albondigas" y encontrar "Albóndigas". */
export function searchKey(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/**
 * @param {object} o
 * @param {readonly object[]} o.recipes
 * @param {object} o.profile
 * @param {object} o.priceCtx
 * @param {readonly string[]} o.discarded
 * @param {Set<string>} o.usedIds        recetas que ya están en la semana
 * @param {string} [o.meal]            'comida' o 'cena': las que encajan salen primero
 * @param {string} o.title
 * @param {(recipeId: string) => void} o.onPick
 */
export function openRecipePicker({ recipes, profile, priceCtx, discarded, usedIds, meal = null, title, onPick }) {
  const discardedSet = new Set(discarded);
  const options = recipes
    .filter((r) => !discardedSet.has(r.id) && recipeAllowed(r, profile, getIngredient))
    .map((r) => ({ r, cost: costPerServing(r, priceCtx), fits: !meal || fitsMeal(r, meal), key: searchKey(`${r.name} ${RECIPE_TYPES[r.type]}`) }))
    .sort((a, b) => Number(b.fits) - Number(a.fits) || a.cost - b.cost || a.r.name.localeCompare(b.r.name, 'es'));

  const list = h('ul', { class: 'picker-list' });
  const search = h('input', {
    type: 'search',
    class: 'picker-search',
    placeholder: 'Buscar receta',
    'aria-label': 'Buscar receta',
    autocomplete: 'off',
    maxlength: '60',
    onInput: () => fill(),
  });
  const dialog = h('dialog', { class: 'picker', 'aria-label': title },
    h('div', { class: 'picker-head' },
      h('h2', null, title),
      h('button', { type: 'button', class: 'chip', onClick: () => dialog.close() }, 'Cerrar')),
    search,
    h('p', { class: 'muted small' }, meal
      ? `Solo recetas que encajan con tu perfil. Primero las de ${MEAL_NAMES[meal].toLowerCase()}, de la más barata a la más cara; después el resto, que también puedes elegir.`
      : 'Solo recetas que encajan con tu perfil, de la más barata a la más cara por ración.'),
    list);

  function fill() {
    const q = searchKey(search.value.trim());
    const shown = q ? options.filter((o) => o.key.includes(q)) : options;
    if (shown.length === 0) {
      mount(list, h('li', { class: 'muted' }, options.length === 0 ? 'Ninguna receta encaja con tu perfil.' : 'Nada coincide con la búsqueda.'));
      return;
    }
    mount(list, shown.map(({ r, cost, fits }) => h('li', null,
      h('button', {
        type: 'button',
        class: 'picker-item',
        onClick: () => {
          dialog.close();
          onPick(r.id);
        },
      },
      h('span', { class: 'picker-name' }, r.name),
      h('span', { class: 'muted small' }, [
        `${RECIPE_TYPES[r.type]} · ${r.time} min · ${euros(cost)}/ración`,
        fits ? '' : ` · mejor para ${MEAL_NAMES[momentOf(r)].toLowerCase()}`,
        usedIds.has(r.id) ? ' · ya está en la semana' : '',
      ].join(''))))));
  }

  // Cerrar al pulsar fuera del cuadro.
  dialog.addEventListener('click', (ev) => { if (ev.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  fill();
  document.body.appendChild(dialog);
  dialog.showModal();
  search.focus();
}
