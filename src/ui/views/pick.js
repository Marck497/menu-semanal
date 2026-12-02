// Elegir la semana deslizando, día a día, viendo el presupuesto.

import { h } from '../dom.js';
import { startPickSession, currentKey, pickQueue, acceptPick, rejectPick, skipSlot, backPick, pickBudget, urgentUses } from '../../domain/pick.js';
import { DAYS, MEAL_NAMES, parseSlotKey, isRecipeSlot } from '../../domain/plan.js';
import { recipeNutrition } from '../../domain/nutrition.js';
import { weeklyBudget } from '../../domain/pricing.js';
import { fridgeWeights, fridgeUrgent, expiryWhen } from '../../domain/fridge.js';
import { RECIPE_TYPES } from '../../data/recipes.js';
import { getIngredient } from '../../data/ingredients.js';
import { euros } from '../format.js';
import { thumb } from './recipes.js';
import { makeSwipeable, clearSwipeKeys } from '../swipe.js';

const DAY_NAME = Object.fromEntries(DAYS.map((d) => [d.id, d.name]));
// La sesión vive mientras la app está abierta; se aplica al terminar.
let session = null;

function slotTitle(key) {
  const { day, meal } = parseSlotKey(key);
  return `${DAY_NAME[day]} · ${MEAL_NAMES[meal]}`;
}

function budgetBar(b, budget) {
  const ratio = budget > 0 ? Math.min(b.spent / budget, 1.5) : 0;
  const bar = h('div', { class: ['budget-bar', b.left < 0 && 'is-over'], role: 'presentation' }, h('div', { class: 'budget-fill' }));
  bar.firstChild.style.setProperty('--fill', `${Math.round((ratio / 1.5) * 100)}%`);
  bar.style.setProperty('--limit', `${Math.round((1 / 1.5) * 100)}%`);
  return h('section', { class: 'card budget pick-budget', 'aria-label': 'Presupuesto', 'aria-live': 'polite' },
    h('div', { class: 'budget-figures' },
      h('div', null, h('span', { class: 'label' }, 'Llevas'), h('strong', { class: ['big', b.left < 0 && 'text-over'] }, euros(b.spent))),
      h('div', { class: 'align-end' }, h('span', { class: 'label' }, b.left < 0 ? 'Te pasas' : 'Te quedan'), h('strong', { class: ['big', b.left < 0 && 'text-over'] }, euros(Math.abs(b.left))))),
    bar,
    h('p', { class: 'muted small' }, b.freeSlots > 0 && b.left > 0
      ? `De ${euros(budget)} a la semana. Quedan ${b.freeSlots} ${b.freeSlots === 1 ? 'hueco' : 'huecos'}: unos ${euros(b.left / b.freeSlots)} por hueco.`
      : `De ${euros(budget)} a la semana.`),
    h('p', { class: 'muted small' }, 'Cuenta paquetes enteros: los primeros platos suman más y lo que sobra lo aprovechan los siguientes.'));
}

export function renderPick(ctx) {
  const { state } = ctx;
  const mode = state.plan.meals;
  if (!session || session.plan.meals !== mode) session = startPickSession(state.plan, mode, state.seed);
  const s = session;
  const set = (next) => { session = next; ctx.rerender(); };
  const budget = weeklyBudget(state.profile);
  const common = { priceCtx: ctx.derived.priceCtx, pantry: new Set(state.pantry), getRecipe: ctx.getRecipe, people: state.profile.people, budget };
  const finish = () => { const done = session; session = null; ctx.actions.applyPicks(done.plan, done.rejected); };
  const restart = () => { session = startPickSession(state.plan, mode, (state.seed + Date.now()) >>> 0); ctx.rerender(); };
  const picked = Object.values(s.plan.slots).filter((v) => isRecipeSlot(v) && v.locked).length;

  const header = h('header', { class: 'view-header' },
    h('a', { href: '#/semana', class: 'back' }, '← Tu semana'),
    h('h1', null, 'Elige tu semana'),
    h('p', { class: 'lead' }, 'Día a día: desliza a la derecha el plato que quieres para ese hueco y a la izquierda los que no. Lo que dejes sin elegir lo completa la app al terminar, dentro del presupuesto.'));
  const footer = h('div', { class: 'row' },
    h('button', { type: 'button', class: 'btn btn-small', disabled: s.index === 0, onClick: () => set(backPick(s)) }, 'Atrás'),
    h('button', { type: 'button', class: 'btn btn-small', onClick: restart }, 'Empezar de nuevo'),
    h('button', { type: 'button', class: 'btn btn-small btn-primary', onClick: finish }, s.index < s.keys.length ? 'Terminar ya (la app completa)' : 'Ver mi semana'));

  const key = currentKey(s);
  if (!key) {
    clearSwipeKeys();
    return h('section', { class: 'view' }, header,
      budgetBar(pickBudget(s, common), budget),
      h('div', { class: 'card stack-sm' },
        h('h2', { class: 'card-title' }, 'Semana elegida'),
        h('p', null, `Has elegido ${picked} ${picked === 1 ? 'plato' : 'platos'}. ${picked < s.keys.length ? 'Los huecos que saltaste los completa la app.' : ''}`),
        h('button', { type: 'button', class: 'btn btn-primary', onClick: finish }, 'Ver mi semana')),
      footer);
  }

  const urgent = fridgeUrgent(state.fridge, ctx.today);
  const queue = pickQueue(s, {
    recipes: ctx.recipes, profile: state.profile, getIngredient, getRecipe: ctx.getRecipe,
    discarded: new Set(state.discarded), favorites: new Set(state.favorites), fridge: fridgeWeights(state.fridge, ctx.today), urgent,
  });
  const recipe = queue[0] ?? null;
  const b = pickBudget(s, { ...common, recipe });
  const progress = h('p', { class: 'pick-step' },
    h('strong', null, slotTitle(key)),
    h('span', { class: 'muted small' }, ` · hueco ${s.index + 1} de ${s.keys.length}`));

  if (!recipe) {
    clearSwipeKeys();
    return h('section', { class: 'view' }, header, budgetBar(b, budget), progress,
      h('p', { class: 'card muted' }, 'No hay más recetas que encajen con tu perfil para este hueco.'),
      h('button', { type: 'button', class: 'btn', onClick: () => set(skipSlot(s)) }, 'Que lo elija la app'),
      footer);
  }

  const n = recipeNutrition(recipe, getIngredient);
  const uses = urgentUses(s, recipe, urgent, ctx.getRecipe).slice(0, 2)
    .map((u) => `tu ${getIngredient(u.ingId).name.toLowerCase()}, que caduca ${expiryWhen(u.until, u.days)}`);
  const tooMuch = b.add !== null && b.add > b.left;
  const card = h('article', { class: 'swipe-card', tabindex: '0', 'aria-label': `${recipe.name} para ${slotTitle(key)}. Flecha derecha: elegir. Flecha izquierda: otra.` },
    thumb(ctx, recipe, 'swipe-photo pick-photo'),
    h('div', { class: 'swipe-body' },
      h('h2', null, recipe.name),
      h('p', { class: ['pick-add', tooMuch && 'text-over'] }, b.add !== null ? `+${euros(b.add)} a tu compra${tooMuch ? ' · te pasarías del presupuesto' : ''}` : ''),
      h('p', { class: 'muted' }, `${RECIPE_TYPES[recipe.type]} · ${recipe.time} min · ${n.kcal} kcal · ${n.protein} g proteína`),
      uses.length ? h('p', { class: 'pick-fridge' }, `Usa ${uses.join(' y ')}`) : null,
      state.favorites.includes(recipe.id) ? h('p', { class: 'small' }, '★ Favorita') : null,
      h('p', { class: 'muted small' }, recipe.ingredients.map((i) => getIngredient(i.id).name).join(', '))),
    h('span', { class: 'swipe-stamp stamp-like', 'aria-hidden': 'true' }, 'ESTE'),
    h('span', { class: 'swipe-stamp stamp-nope', 'aria-hidden': 'true' }, 'OTRO'));

  const decide = makeSwipeable(card, {
    routePrefix: '#/semana/elegir',
    onDecide: (like) => set(like ? acceptPick(s, recipe.id) : rejectPick(s, recipe.id)),
  });

  return h('section', { class: 'view' }, header,
    budgetBar(b, budget),
    progress,
    h('div', { class: 'swipe-stage' }, card),
    h('div', { class: 'swipe-actions' },
      h('button', { type: 'button', class: 'btn btn-danger', onClick: () => decide(false) }, 'Otro'),
      h('button', { type: 'button', class: 'btn', onClick: () => set(skipSlot(s)) }, 'Que elija la app'),
      h('a', { class: 'btn', href: `#/receta/${recipe.id}` }, 'Ver'),
      h('button', { type: 'button', class: 'btn btn-primary', onClick: () => decide(true) }, 'Este')),
    footer);
}
