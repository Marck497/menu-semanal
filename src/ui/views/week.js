// Vista de la semana: presupuesto, ticket, menú y desglose de precios.

import { h } from '../dom.js';
import { DAYS, MEAL_NAMES, mealsFor, isRecipeSlot } from '../../domain/plan.js';
import { ORIGIN_LABELS, REAL_SHARE_DAYS, STALE_PACK_DAYS, FRESH_DAYS, costPerServing } from '../../domain/pricing.js';
import { recipeNutrition } from '../../domain/nutrition.js';
import { AISLES, getChain } from '../../data/chains.js';
import { getZone } from '../../data/zones.js';
import { getIngredient } from '../../data/ingredients.js';
import { RECIPE_TYPES } from '../../data/recipes.js';
import { euros, percent, quantity, dateEs } from '../format.js';

function budgetCard(ctx) {
  const { weekly, priced } = ctx.derived;
  const over = priced.ticket - weekly;
  const ratio = weekly > 0 ? Math.min(priced.ticket / weekly, 1.5) : 0;
  const bar = h('div', { class: ['budget-bar', over > 0 && 'is-over'], role: 'presentation' }, h('div', { class: 'budget-fill' }));
  bar.firstChild.style.setProperty('--fill', `${Math.round((ratio / 1.5) * 100)}%`);
  bar.style.setProperty('--limit', `${Math.round((1 / 1.5) * 100)}%`);

  const chain = getChain(ctx.state.profile.chainId);
  const zone = getZone(ctx.state.profile.zoneId);

  return h('section', { class: 'card budget', 'aria-label': 'Presupuesto' },
    h('div', { class: 'budget-figures' },
      h('div', null,
        h('span', { class: 'label' }, 'Ticket estimado'),
        h('strong', { class: ['big', over > 0 && 'text-over'] }, euros(priced.ticket))),
      h('div', { class: 'align-end' },
        h('span', { class: 'label' }, 'Presupuesto semanal'),
        h('strong', { class: 'big' }, euros(weekly)))),
    bar,
    over > 0
      ? h('p', { class: 'over-msg', role: 'status' }, `Te pasas ${euros(over)}. Prueba a regenerar, activa "priorizar ahorro" o fija solo lo que quieras mantener.`)
      : h('p', { class: 'muted' }, `Te sobran ${euros(-over)}.`),
    h('dl', { class: 'facts' },
      h('div', null, h('dt', null, 'Lo que te comes'), h('dd', null, euros(priced.eaten))),
      h('div', null, h('dt', null, 'Precios reales'), h('dd', null, percent(priced.realShare))),
      h('div', null, h('dt', null, 'Supermercado'), h('dd', null, `${chain?.name ?? '?'} · ${zone?.name ?? '?'}`))),
    h('details', { class: 'explain' },
      h('summary', null, '¿Cómo se calcula?'),
      h('p', null, 'El ticket estimado suma los paquetes enteros que tendrías que comprar para todo el menú, sin contar lo que tienes siempre en la despensa (aceite, especias…). "Lo que te comes" es solo la parte de esos paquetes que gastas esta semana.'),
      h('p', null, `Cada precio sale, por este orden, de: el precio que hayas puesto tú; el precio real de tu cadena en tu zona; el precio real de tu cadena en otra zona; un índice por cadena aplicado a precios reales de otras cadenas; y, si no hay nada mejor, una estimación de referencia. "Precios reales" es la parte del ticket con precios tuyos o reales de menos de ${REAL_SHARE_DAYS} días.`),
      h('p', null, 'Son aproximaciones: el precio en tienda puede cambiar.')));
}

function packBanner(ctx) {
  const s = ctx.derived.packStatus;
  if (s.kind === 'none') {
    return h('p', { class: 'banner banner-info' }, 'Todavía no hay precios reales cargados: todos los precios son estimaciones por cadena.');
  }
  if (s.kind === 'invalid') {
    return h('p', { class: 'banner banner-warn', role: 'status' }, `No se han podido usar los precios reales (${s.error}). Uso estimaciones.`);
  }
  if (s.age > STALE_PACK_DAYS) {
    return h('p', { class: 'banner banner-warn', role: 'status' }, `Los precios reales tienen ${s.age} días. La actualización automática semanal puede haber fallado.`);
  }
  return null;
}

function recipeDetails(recipe, people) {
  const n = recipeNutrition(recipe, getIngredient);
  return h('details', { class: 'recipe-details' },
    h('summary', null, 'Ver receta'),
    h('p', { class: 'muted' }, `Por ración: ${n.kcal} kcal · ${n.protein} g proteína · ${n.carbs} g hidratos · ${n.fat} g grasa`),
    h('h4', null, `Ingredientes (${people} ${people === 1 ? 'ración' : 'raciones'})`),
    h('ul', { class: 'ingredients' }, recipe.ingredients.map(({ id, qty }) => {
      const ing = getIngredient(id);
      return h('li', null, `${ing.name}: ${quantity(qty * people, ing.unit)}`);
    })),
    h('h4', null, 'Preparación'),
    h('ol', { class: 'steps' }, recipe.steps.map((s) => h('li', null, s))));
}

function slotCard(ctx, key, meal) {
  const v = ctx.state.plan.slots[key];
  const label = h('span', { class: 'slot-meal' }, MEAL_NAMES[meal]);
  if (!isRecipeSlot(v)) {
    const text = v && v.leftoverOf ? 'Sobras' : 'Sin receta';
    return h('div', { class: 'slot slot-empty' }, label, h('span', { class: 'muted' }, text));
  }
  const recipe = ctx.getRecipe(v.recipeId);
  if (!recipe) return h('div', { class: 'slot slot-empty' }, label, h('span', { class: 'muted' }, 'Receta no disponible'));
  const n = recipeNutrition(recipe, getIngredient);
  const cost = costPerServing(recipe, ctx.derived.priceCtx);
  return h('article', { class: ['slot', v.locked && 'is-locked'] },
    h('div', { class: 'slot-head' },
      label,
      h('button', {
        type: 'button',
        class: ['chip', v.locked && 'chip-on'],
        'aria-pressed': v.locked ? 'true' : 'false',
        title: v.locked ? 'Se mantendrá al regenerar' : 'Fijar para que no cambie al regenerar',
        onClick: () => ctx.store.dispatch({ type: 'TOGGLE_LOCK', key }),
      }, v.locked ? 'Fijada' : 'Fijar')),
    h('h3', { class: 'slot-title' }, recipe.name),
    h('p', { class: 'slot-meta' }, `${RECIPE_TYPES[recipe.type]} · ${recipe.time} min · ${n.kcal} kcal · ${euros(cost)}/ración`),
    recipeDetails(recipe, ctx.state.profile.people));
}

function breakdown(ctx) {
  const { priced } = ctx.derived;
  const chain = getChain(ctx.state.profile.chainId);
  const groups = new Map();
  for (const line of priced.lines) {
    const ing = getIngredient(line.ingId);
    if (!groups.has(ing.aisle)) groups.set(ing.aisle, []);
    groups.get(ing.aisle).push({ line, ing });
  }
  const ordered = (chain?.aisles ?? Object.keys(AISLES)).filter((a) => groups.has(a));

  return h('details', { class: 'card breakdown' },
    h('summary', null, `Desglose del ticket (${priced.lines.length} productos)`),
    h('p', { class: 'muted' }, 'La lista de la compra completa, con casillas y artículos propios, llega en la fase 2.'),
    ordered.map((aisle) => h('section', null,
      h('h4', null, AISLES[aisle]),
      h('ul', { class: 'lines' }, groups.get(aisle).map(({ line, ing }) => h('li', { class: 'line' },
        h('div', { class: 'line-main' },
          h('span', null, ing.name),
          h('span', { class: 'muted' }, line.inPantry
            ? `${quantity(line.need, ing.unit)} · en tu despensa`
            : `${quantity(line.need, ing.unit)} · ${line.packs} × ${quantity(line.packQty, ing.unit)}`)),
        h('div', { class: 'line-side' },
          h('span', null, line.inPantry ? '—' : euros(line.ticketCost)),
          h('span', {
            class: ['badge', `badge-${line.origin}`, line.stale && 'badge-stale'],
            title: line.observedAt ? `Precio del ${dateEs(line.observedAt)}${line.stale ? ` (más de ${FRESH_DAYS} días)` : ''}` : 'Sin fecha',
          }, line.stale ? `${ORIGIN_LABELS[line.origin]} (antiguo)` : ORIGIN_LABELS[line.origin]))))))));
}

export function renderWeek(ctx) {
  const { plan, profile } = ctx.state;
  const meals = mealsFor(plan.meals);
  const gen = ctx.derived.lastGeneration;

  return h('section', { class: 'view' },
    h('header', { class: 'view-header row-between' },
      h('h1', null, 'Tu semana'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', disabled: !ctx.store.canUndo(), onClick: () => ctx.store.undo() }, 'Deshacer'),
        h('button', { type: 'button', class: 'btn btn-primary', onClick: () => ctx.actions.regenerate() }, 'Regenerar'))),
    packBanner(ctx),
    gen?.error === 'no-recipes'
      ? h('p', { class: 'banner banner-warn' }, 'Ninguna receta encaja con tu dieta, tus electrodomésticos y lo que evitas. Revisa tu perfil en Ajustes.')
      : null,
    budgetCard(ctx),
    h('div', { class: 'days' }, DAYS.map((d) => h('section', { class: 'day card', 'aria-label': d.name },
      h('h2', { class: 'day-name' }, d.name),
      meals.map((m) => slotCard(ctx, `${d.id}-${m}`, m))))),
    breakdown(ctx),
    h('p', { class: 'muted small' }, `Menú para ${profile.people} ${profile.people === 1 ? 'persona' : 'personas'}.`));
}
