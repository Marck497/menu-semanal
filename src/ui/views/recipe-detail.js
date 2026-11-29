// Detalle de una receta: foto, macros, coste, ingredientes (con "Cambiar"
// para hacer tu versión), pasos y acciones.

import { h, mount } from '../dom.js';
import { recipeNutrition } from '../../domain/nutrition.js';
import { costPerServing } from '../../domain/pricing.js';
import { whyNotAllowed, macroShares, searchKey } from '../../domain/user-recipes.js';
import { substitutionDraft } from '../../domain/recipe-import.js';
import { MOMENTS, momentOf } from '../../domain/moments.js';
import { DIETS } from '../../domain/profile.js';
import { DAYS, MEAL_NAMES, slotKeys, parseSlotKey, isRecipeSlot, isLeftoverSlot } from '../../domain/plan.js';
import { RECIPE_TYPES, APPLIANCES } from '../../data/recipes.js';
import { INGREDIENTS, getIngredient } from '../../data/ingredients.js';
import { AISLES } from '../../data/chains.js';
import { euros, quantity, percent } from '../format.js';
import { thumb, notFound } from './recipes.js';
import { editDraft } from './recipe-editor.js';

// Raciones mostradas (por receta), mientras la app está abierta.
const shownServings = new Map();

function dialogShell(title, ...body) {
  const dialog = h('dialog', { class: 'picker', 'aria-label': title },
    h('div', { class: 'picker-head' },
      h('h2', null, title),
      h('button', { type: 'button', class: 'chip', onClick: () => dialog.close() }, 'Cerrar')),
    ...body);
  dialog.addEventListener('click', (ev) => { if (ev.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.appendChild(dialog);
  dialog.showModal();
  return dialog;
}

function openSlotPicker(ctx, recipe) {
  const { plan } = ctx.state;
  const dayName = Object.fromEntries(DAYS.map((d) => [d.id, d.name]));
  const dialog = dialogShell(`Añadir "${recipe.name}" a la semana`,
    h('p', { class: 'muted small' }, 'Elige la comida. Si ya tiene receta, se sustituye (puedes deshacer).'),
    h('ul', { class: 'picker-list' }, slotKeys(plan.meals).map((key) => {
      const { day, meal } = parseSlotKey(key);
      const v = plan.slots[key];
      const now = isRecipeSlot(v) ? ctx.getRecipe(v.recipeId)?.name ?? '—' : isLeftoverSlot(v) ? 'Sobras' : 'Vacío';
      return h('li', null, h('button', {
        type: 'button',
        class: 'picker-item',
        onClick: () => {
          dialog.close();
          ctx.actions.editPlan({ op: 'set', key, recipeId: recipe.id }, `Añadida al ${dayName[day]} (${MEAL_NAMES[meal].toLowerCase()}).`);
        },
      }, h('span', { class: 'picker-name' }, `${dayName[day]} · ${MEAL_NAMES[meal]}`), h('span', { class: 'muted small' }, now)));
    })));
  return dialog;
}

function openCollections(ctx, recipe) {
  const body = h('div', { class: 'stack-sm' });
  const fill = () => {
    const { collections } = ctx.store.getState();
    const name = h('input', { type: 'text', placeholder: 'Nueva colección', 'aria-label': 'Nueva colección', maxlength: '40' });
    const create = () => {
      if (!name.value.trim()) return;
      ctx.store.dispatch({ type: 'ADD_COLLECTION', id: crypto.randomUUID(), name: name.value, recipeId: recipe.id });
      fill();
    };
    name.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') create(); });
    mount(body,
      collections.length > 0
        ? h('ul', { class: 'check-list' }, collections.map((c) => h('li', { class: 'check-item' },
          h('label', { class: 'check-label' },
            h('input', {
              type: 'checkbox',
              checked: c.recipeIds.includes(recipe.id),
              onChange: () => ctx.store.dispatch({ type: 'TOGGLE_IN_COLLECTION', id: c.id, recipeId: recipe.id }),
            }),
            h('span', { class: 'check-text' }, c.name)))))
        : h('p', { class: 'muted' }, 'Todavía no tienes colecciones.'),
      h('div', { class: 'add-custom-row' }, name, h('button', { type: 'button', class: 'btn', onClick: create }, 'Crear y añadir')));
  };
  fill();
  dialogShell('Colecciones', body);
}

function openSubstitute(ctx, recipe, fromId) {
  const from = getIngredient(fromId);
  const excludes = DIETS[ctx.state.profile.diet]?.excludes ?? [];
  const avoid = new Set(ctx.state.profile.avoid);
  const fits = (ing) => !avoid.has(ing.id) && !ing.flags.some((f) => excludes.includes(f)) && !(ctx.state.profile.glutenFree && ing.flags.includes('gluten'));
  const options = INGREDIENTS.filter((i) => i.id !== fromId && !recipe.ingredients.some((x) => x.id === i.id))
    // Primero los del mismo pasillo (suelen ser sustitutos naturales).
    .sort((a, b) => (a.aisle === from.aisle ? 0 : 1) - (b.aisle === from.aisle ? 0 : 1) || a.name.localeCompare(b.name, 'es'));
  const list = h('ul', { class: 'picker-list' });
  const search = h('input', { type: 'search', class: 'picker-search', placeholder: 'Buscar ingrediente', 'aria-label': 'Buscar ingrediente', maxlength: '40' });
  let dialog = null;
  const fill = () => {
    const q = searchKey(search.value.trim());
    const shown = options.filter((i) => !q || searchKey(i.name).includes(q));
    mount(list, shown.length === 0 ? h('li', { class: 'muted' }, 'Nada coincide.') : shown.map((ing) => h('li', null, h('button', {
      type: 'button',
      class: 'picker-item',
      onClick: () => {
        dialog.close();
        if (always.checked) {
          const before = ctx.store.getState().swaps;
          ctx.store.dispatch({ type: 'ADD_SWAP', from: fromId, to: ing.id });
          ctx.actions.toast(ctx.store.getState().swaps === before
            ? 'No se puede: ese ingrediente ya forma parte de otro cambio fijo.'
            : `A partir de ahora, ${from.name.toLowerCase()} \u2192 ${ing.name.toLowerCase()} en todas las recetas.`, ctx.store.getState().swaps !== before);
          return;
        }
        editDraft({ ...substitutionDraft(recipe, fromId, ing.id, getIngredient, 1), moment: momentOf(recipe) });
      },
    },
    h('span', { class: 'picker-name' }, ing.name),
    h('span', { class: 'muted small' }, [AISLES[ing.aisle], fits(ing) ? '' : ' · no encaja con tu perfil'].join(''))))));
  };
  search.addEventListener('input', fill);
  const always = h('input', { type: 'checkbox' });
  dialog = dialogShell(`Cambiar ${from.name.toLowerCase()} por…`,
    search,
    h('label', { class: 'choice' }, always, h('span', null, `Siempre, en todas las recetas que lleven ${from.name.toLowerCase()}`)),
    h('p', { class: 'muted small' }, 'Sin marcar: se crea tu versión de esta receta (en Mis recetas). Marcado: regla fija para todas, que puedes quitar en Ajustes. Precio, macros y lista se recalculan.'),
    list);
  fill();
  search.focus();
}

function macroCard(n) {
  const s = macroShares(n);
  const bar = h('div', { class: 'macro-bar', role: 'img', 'aria-label': `Proteína ${percent(s.protein)}, hidratos ${percent(s.carbs)}, grasa ${percent(s.fat)} de las calorías` },
    h('span', { class: 'macro-p' }), h('span', { class: 'macro-c' }), h('span', { class: 'macro-f' }));
  bar.style.setProperty('--p', `${(s.protein * 100).toFixed(1)}%`);
  bar.style.setProperty('--c', `${(s.carbs * 100).toFixed(1)}%`);
  bar.style.setProperty('--f', `${(s.fat * 100).toFixed(1)}%`);
  return h('section', { class: 'card stack-sm', 'aria-label': 'Información nutricional' },
    h('h2', { class: 'card-title' }, 'Por ración'),
    h('dl', { class: 'macros' },
      h('div', null, h('dt', null, 'Calorías'), h('dd', null, `${n.kcal} kcal`)),
      h('div', { class: 'm-p' }, h('dt', null, 'Proteína'), h('dd', null, `${n.protein} g`)),
      h('div', { class: 'm-c' }, h('dt', null, 'Hidratos'), h('dd', null, `${n.carbs} g`)),
      h('div', { class: 'm-f' }, h('dt', null, 'Grasa'), h('dd', null, `${n.fat} g`))),
    bar,
    h('p', { class: 'muted small' }, 'Valores aproximados de tablas de composición; orientativos.'));
}

function momentCard(ctx, recipe) {
  const current = momentOf(recipe);
  return h('section', { class: 'card stack-sm', 'aria-label': 'Momento del día' },
    h('div', { class: 'row-between' },
      h('h2', { class: 'card-title' }, 'Mejor para'),
      h('div', { class: 'choices', role: 'group', 'aria-label': 'Mejor para' }, Object.entries(MOMENTS).map(([m, label]) => h('button', {
        type: 'button',
        class: ['chip', current === m && 'chip-on'],
        'aria-pressed': current === m ? 'true' : 'false',
        onClick: () => ctx.store.dispatch({ type: 'SET_MOMENT', id: recipe.id, moment: m }),
      }, label)))),
    h('p', { class: 'muted small' }, 'El generador pone en la comida solo platos de comida o de las dos, y en la cena solo de cena o de las dos. A mano puedes poner cualquier plato en cualquier hueco.'));
}

export function renderRecipeDetail(ctx, id) {
  const recipe = ctx.getRecipe(id);
  if (!recipe) return notFound('Esta receta no existe (o la has borrado).');
  const { state } = ctx;
  const servings = shownServings.get(id) ?? state.profile.people;
  const n = recipeNutrition(recipe, getIngredient);
  const cost = costPerServing(recipe, ctx.derived.priceCtx);
  const reasons = whyNotAllowed(recipe, state.profile, getIngredient, APPLIANCES);
  const favorite = state.favorites.includes(id);
  const discarded = state.discarded.includes(id);
  const inPlan = Object.values(state.plan.slots).some((v) => isRecipeSlot(v) && v.recipeId === id);
  const inCollections = state.collections.filter((c) => c.recipeIds.includes(id)).map((c) => c.name);
  const setServings = (k) => { shownServings.set(id, Math.min(12, Math.max(1, servings + k))); ctx.rerender(); };

  return h('article', { class: 'view recipe-detail' },
    h('a', { href: recipe.mine ? '#/recetas/mias' : '#/recetas', class: 'back' }, '← Recetas'),
    recipe.photo ? thumb(ctx, recipe, 'hero') : null,
    h('header', { class: 'view-header' },
      h('h1', null, recipe.name),
      h('p', { class: 'muted' }, [
        RECIPE_TYPES[recipe.type], `${recipe.time} min`, `${euros(cost)}/ración`,
        recipe.mine ? (recipe.origin === 'importada' ? 'importada' : 'tuya') : null,
      ].filter(Boolean).join(' · ')),
      inCollections.length > 0 ? h('p', { class: 'muted small' }, `En: ${inCollections.join(', ')}`) : null),
    recipe.swapped?.length
      ? h('p', { class: 'banner banner-info' },
        `Con tus cambios fijos: ${recipe.swapped.map((x) => `${getIngredient(x.from).name.toLowerCase()} \u2192 ${getIngredient(x.to).name.toLowerCase()}`).join(', ')}. `,
        h('a', { href: '#/ajustes' }, 'Gestionar en Ajustes'))
      : null,
    reasons.length > 0
      ? h('p', { class: 'banner banner-warn' }, `No encaja con tu perfil: ${reasons.join('; ')}. El generador no la usará.`)
      : null,
    h('div', { class: 'row' },
      h('button', {
        type: 'button',
        class: ['btn', favorite && 'btn-primary'],
        'aria-pressed': favorite ? 'true' : 'false',
        onClick: () => ctx.store.dispatch({ type: 'TOGGLE_FAVORITE', id }),
      }, favorite ? '★ Favorita' : '☆ Favorita'),
      h('button', { type: 'button', class: 'btn', onClick: () => openSlotPicker(ctx, recipe) }, 'Añadir a la semana'),
      h('button', { type: 'button', class: 'btn', onClick: () => openCollections(ctx, recipe) }, 'Colecciones'),
      h('button', {
        type: 'button',
        class: 'btn',
        'aria-pressed': discarded ? 'true' : 'false',
        title: 'El generador no la propondrá',
        onClick: () => ctx.store.dispatch({ type: 'TOGGLE_DISCARD', id }),
      }, discarded ? 'Volver a proponer' : 'No me interesa')),
    momentCard(ctx, recipe),
    macroCard(n),
    h('section', { class: 'card stack-sm', 'aria-label': 'Ingredientes' },
      h('div', { class: 'row-between' },
        h('h2', { class: 'card-title' }, 'Ingredientes'),
        h('div', { class: 'stepper', role: 'group', 'aria-label': 'Raciones' },
          h('button', { type: 'button', class: 'chip', 'aria-label': 'Menos raciones', disabled: servings <= 1, onClick: () => setServings(-1) }, '−'),
          h('span', { 'aria-live': 'polite' }, `${servings} ${servings === 1 ? 'ración' : 'raciones'}`),
          h('button', { type: 'button', class: 'chip', 'aria-label': 'Más raciones', disabled: servings >= 12, onClick: () => setServings(1) }, '+'))),
      h('p', { class: 'muted small' }, `Coste de lo que se usa: ${euros(cost * servings)}. "Cambiar" crea tu versión con otro ingrediente.`),
      h('ul', { class: 'ing-list' }, recipe.ingredients.map(({ id: ingId, qty }) => {
        const ing = getIngredient(ingId);
        return h('li', { class: 'ing-item' },
          h('span', null, ing.name),
          h('span', { class: 'muted' }, quantity(qty * servings, ing.unit)),
          h('button', { type: 'button', class: 'chip', 'aria-label': `Cambiar ${ing.name} por otro ingrediente`, onClick: () => openSubstitute(ctx, recipe, ingId) }, 'Cambiar'));
      }))),
    recipe.steps.length > 0
      ? h('section', { class: 'card stack-sm', 'aria-label': 'Preparación' },
        h('h2', { class: 'card-title' }, 'Preparación'),
        h('ol', { class: 'steps' }, recipe.steps.map((s) => h('li', null, s))))
      : null,
    recipe.needs.length > 0
      ? h('p', { class: 'muted small' }, `Necesita: ${recipe.needs.map((g) => g.map((a) => APPLIANCES[a]).join(' o ')).join(' y ').toLowerCase()}.`)
      : null,
    h('div', { class: 'row' },
      recipe.mine
        ? [
          h('button', { type: 'button', class: 'btn', onClick: () => editDraft(null, state.myRecipes.find((r) => r.id === id) ?? recipe, { moment: momentOf(recipe) }) }, 'Editar'),
          h('button', {
            type: 'button',
            class: 'btn btn-danger',
            onClick: () => {
              ctx.store.dispatch({ type: 'DELETE_RECIPE', id });
              location.hash = '#/recetas/mias';
              ctx.actions.toast(inPlan ? `"${recipe.name}" borrada (y quitada de tu semana).` : `"${recipe.name}" borrada.`, true);
            },
          }, 'Borrar'),
        ]
        : h('button', { type: 'button', class: 'btn', onClick: () => editDraft(null, recipe, { copy: true }) }, 'Hacer mi versión')));
}
