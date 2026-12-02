// Vista de la semana: presupuesto, ticket, menú y desglose de precios.

import { dayTotals, dayStatus, hasGoals } from '../../domain/goals.js';
import { offerLineText } from '../../domain/offers.js';
import { h } from '../dom.js';
import {
  DAYS, MEAL_NAMES, MAX_COVERS, mealsFor, isRecipeSlot, isLeftoverSlot, parseSlotKey, planRecipeIds, setCovers,
} from '../../domain/plan.js';
import { openRecipePicker } from './picker.js';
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
      ? h('p', { class: 'over-msg', role: 'status' }, `Te pasas ${euros(over)}. Cambia algún plato caro, cocina para varias comidas, regenera o activa "priorizar ahorro".`)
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

// Estado de la pantalla que no se guarda: el hueco que se está moviendo.
let moving = null;

const DAY_NAME = Object.fromEntries(DAYS.map((d) => [d.id, d.name]));

function slotLabel(key) {
  const { day, meal } = parseSlotKey(key);
  return `${DAY_NAME[day]} (${MEAL_NAMES[meal].toLowerCase()})`;
}

function chip(text, onClick, extra = {}) {
  return h('button', { type: 'button', class: ['chip', extra.class], onClick, title: extra.title, 'aria-label': extra.label }, text);
}

function pickRecipe(ctx, key, title) {
  const used = new Set(planRecipeIds(ctx.state.plan));
  openRecipePicker({
    recipes: ctx.recipes,
    profile: ctx.state.profile,
    priceCtx: ctx.derived.priceCtx,
    discarded: ctx.state.discarded,
    usedIds: used,
    meal: parseSlotKey(key).meal,
    title,
    onPick: (recipeId) => ctx.actions.editPlan({ op: 'set', key, recipeId }, `${slotLabel(key)}: receta cambiada.`),
  });
}

function placeHere(ctx, key) {
  return h('button', {
    type: 'button',
    class: 'btn btn-primary btn-small',
    onClick: () => {
      const from = moving;
      moving = null;
      ctx.actions.editPlan({ op: 'swap', a: from, b: key }, `Movida a ${slotLabel(key)}.`);
    },
  }, 'Poner aquí');
}

function coversSelect(ctx, key, v) {
  const id = `covers-${key}`;
  return h('label', { class: 'covers', for: id },
    h('span', { class: 'muted small' }, 'Cocinar para'),
    h('select', {
      id,
      onChange: (ev) => {
        const want = Number(ev.target.value);
        const after = setCovers(ctx.state.plan, key, want).slots[key].covers;
        let msg = want === 1 ? 'Sin sobras.' : `Las ${after - 1 === 1 ? 'siguiente comida queda' : `${after - 1} comidas siguientes quedan`} como sobras.`;
        if (after < want) msg = after === 1 ? 'No caben sobras: la comida siguiente está fijada o esta es la última de la semana.' : `Solo caben ${after} comidas: después hay una receta fijada o se acaba la semana.`;
        if (after === v.covers && v.locked) {
          // Nada cambia: lo explicamos y devolvemos el selector a su valor.
          ctx.actions.toast(msg);
          ctx.rerender();
        } else {
          ctx.actions.editPlan({ op: 'covers', key, covers: want }, msg);
        }
      },
    }, Array.from({ length: MAX_COVERS }, (_, i) => i + 1).map((n) => h('option', { value: String(n), selected: n === v.covers },
      n === 1 ? '1 comida' : `${n} comidas (${n - 1} de sobras)`))));
}

function slotCard(ctx, key, meal) {
  const v = ctx.state.plan.slots[key];
  const label = h('span', { class: 'slot-meal' }, MEAL_NAMES[meal]);
  const isTarget = moving !== null && moving !== key;

  if (isLeftoverSlot(v)) {
    const src = ctx.state.plan.slots[v.leftoverOf];
    const recipe = isRecipeSlot(src) ? ctx.getRecipe(src.recipeId) : null;
    return h('div', { class: 'slot slot-leftover' },
      h('div', { class: 'slot-head' }, label, h('span', { class: 'badge badge-leftover' }, 'Sobras')),
      h('p', { class: 'slot-title' }, recipe ? `Sobras de ${recipe.name}` : 'Sobras'),
      h('p', { class: 'slot-meta' }, `Cocinado el ${slotLabel(v.leftoverOf)}. No suma compra.`),
      h('div', { class: 'slot-actions' },
        isTarget ? placeHere(ctx, key) : chip('Quitar', () => ctx.actions.editPlan({ op: 'clear', key }, 'Sobras quitadas.'), { label: `Quitar sobras del ${slotLabel(key)}` })));
  }

  if (!isRecipeSlot(v)) {
    return h('div', { class: 'slot slot-empty' },
      h('div', { class: 'slot-head' }, label, h('span', { class: 'muted' }, 'Sin receta')),
      h('div', { class: 'slot-actions' },
        isTarget ? placeHere(ctx, key) : chip('Añadir', () => pickRecipe(ctx, key, `Añadir: ${slotLabel(key)}`), { label: `Añadir receta al ${slotLabel(key)}` })));
  }

  const recipe = ctx.getRecipe(v.recipeId);
  if (!recipe) {
    return h('div', { class: 'slot slot-empty' }, label, h('span', { class: 'muted' }, 'Receta no disponible'),
      chip('Quitar', () => ctx.actions.editPlan({ op: 'clear', key }, 'Quitada.')));
  }
  const n = recipeNutrition(recipe, getIngredient);
  const cost = costPerServing(recipe, ctx.derived.priceCtx);
  const isMoving = moving === key;
  return h('article', { class: ['slot', v.locked && 'is-locked', isMoving && 'is-moving'] },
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
    coversSelect(ctx, key, v),
    h('div', { class: 'slot-actions' },
      isTarget
        ? placeHere(ctx, key)
        : [
          chip('Cambiar', () => pickRecipe(ctx, key, `Cambiar: ${slotLabel(key)}`), { label: `Cambiar receta del ${slotLabel(key)}` }),
          isMoving
            ? chip('Cancelar', () => { moving = null; ctx.rerender(); })
            : chip('Mover', () => { moving = key; ctx.rerender(); }, { label: `Mover ${recipe.name}` }),
          chip('Quitar', () => ctx.actions.editPlan({ op: 'clear', key }, `${recipe.name} quitada.`), { label: `Quitar ${recipe.name}` }),
        ]),
    recipeDetails(recipe, ctx.state.profile.people * v.covers));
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
    h('p', { class: 'muted' }, 'Para ir a comprar, usa la pestaña Compra: tiene casillas, artículos propios y se puede compartir.'),
    ordered.map((aisle) => h('section', null,
      h('h4', null, AISLES[aisle]),
      h('ul', { class: 'lines' }, groups.get(aisle).map(({ line, ing }) => h('li', { class: 'line' },
        h('div', { class: 'line-main' },
          h('span', null, ing.name),
          h('span', { class: 'muted' }, line.inPantry
            ? `${quantity(line.need, ing.unit)} · ${line.inFridge ? 'en tu nevera' : 'en tu despensa'}`
            : `${quantity(line.need, ing.unit)}${line.fromFridge > 0 ? ` (${quantity(line.fromFridge, ing.unit)} de tu nevera)` : ''} · ${line.packs} × ${quantity(line.packQty, ing.unit)}`),
          line.offer ? h('span', { class: 'offer-note' }, offerLineText(line, euros)) : null),
        h('div', { class: 'line-side' },
          h('span', null, line.inPantry ? '—' : euros(line.ticketCost)),
          h('span', {
            class: ['badge', `badge-${line.origin}`, line.stale && 'badge-stale'],
            title: line.observedAt ? `Precio del ${dateEs(line.observedAt)}${line.stale ? ` (más de ${FRESH_DAYS} días)` : ''}` : 'Sin fecha',
          }, line.stale ? `${ORIGIN_LABELS[line.origin]} (antiguo)` : ORIGIN_LABELS[line.origin]))))))));
}

function stickyBar(ctx) {
  const { weekly, priced } = ctx.derived;
  const over = priced.ticket > weekly;
  return h('div', { class: ['week-sticky', over && 'is-over'] },
    h('span', { class: 'week-sticky-total' },
      h('strong', null, euros(priced.ticket)),
      ` de ${euros(weekly)}`,
      over ? h('span', { class: 'text-over' }, ` · te pasas ${euros(priced.ticket - weekly)}`) : null),
    h('button', { type: 'button', class: 'btn btn-small', disabled: !ctx.store.canUndo(), onClick: () => ctx.store.undo() }, 'Deshacer'));
}

function mealModeSwitch(ctx) {
  const current = ctx.state.plan.meals;
  return h('div', { class: 'row', role: 'group', 'aria-label': 'Comidas a planificar' },
    [['cena', 'Solo cenas'], ['comida-cena', 'Comidas y cenas']].map(([mode, text]) => h('button', {
      type: 'button',
      class: ['chip', current === mode && 'chip-on'],
      'aria-pressed': current === mode ? 'true' : 'false',
      onClick: () => { if (current !== mode) { moving = null; ctx.actions.setMealMode(mode); } },
    }, text)));
}

/** kcal y proteína del día por persona, marcado si no cumple los objetivos. */
function dayNutrition(t, goals) {
  if (!t || t.meals === 0) return null;
  const s = dayStatus(t, goals);
  const why = [s.lowProtein ? `menos de ${goals.protein} g de proteína` : '', s.highKcal ? `más de ${goals.kcal} kcal` : ''].filter(Boolean).join(' y ');
  return h('span', {
    class: ['day-nutri', 'small', hasGoals(goals) && (s.ok ? 'is-ok' : 'is-off')],
    title: why ? `Por persona: ${why}` : 'Por persona',
  }, `${Math.round(t.kcal)} kcal · ${Math.round(t.protein)} g prot.${why ? ' \u26a0' : ''}`);
}

export function renderWeek(ctx) {
  const { plan, profile } = ctx.state;
  const totals = dayTotals(plan, (id) => { const r = ctx.getRecipe(id); return r ? recipeNutrition(r, getIngredient) : null; });
  const meals = mealsFor(plan.meals);
  const gen = ctx.derived.lastGeneration;
  if (moving !== null && !isRecipeSlot(plan.slots[moving])) moving = null;
  const movingRecipe = moving ? ctx.getRecipe(plan.slots[moving].recipeId) : null;
  const hasEmpty = Object.values(plan.slots).some((v) => v === null);

  return h('section', { class: 'view' },
    h('header', { class: 'view-header row-between' },
      h('h1', null, 'Tu semana'),
      h('div', { class: 'row' },
        hasEmpty ? h('button', { type: 'button', class: 'btn', onClick: () => ctx.actions.fillEmpty() }, 'Rellenar huecos') : null,
        h('button', { type: 'button', class: 'btn btn-primary', title: 'Cambia todo lo que no esté fijado', onClick: () => { moving = null; ctx.actions.regenerate(); } }, 'Regenerar'),
        h('a', { class: 'btn', href: '#/semana/elegir' }, 'Elegir deslizando'),
        h('a', { class: 'btn', href: '#/semana/batch' }, 'Batch cooking'))),
    mealModeSwitch(ctx),
    packBanner(ctx),
    gen?.error === 'no-recipes'
      ? h('p', { class: 'banner banner-warn' }, 'Ninguna receta encaja con tu dieta, tus electrodomésticos y lo que evitas. Revisa tu perfil en Ajustes.')
      : null,
    budgetCard(ctx),
    stickyBar(ctx),
    movingRecipe
      ? h('p', { class: 'banner banner-info move-banner', role: 'status' },
        `Moviendo «${movingRecipe.name}». Toca «Poner aquí» en el hueco de destino (si tiene receta, se intercambian). `,
        h('button', { type: 'button', class: 'chip', onClick: () => { moving = null; ctx.rerender(); } }, 'Cancelar'))
      : null,
    h('div', { class: 'days' }, DAYS.map((d) => h('section', { class: 'day card', 'aria-label': d.name },
      h('div', { class: 'day-head' }, h('h2', { class: 'day-name' }, d.name), dayNutrition(totals.get(d.id), ctx.state.goals)),
      meals.map((m) => slotCard(ctx, `${d.id}-${m}`, m))))),
    breakdown(ctx),
    h('p', { class: 'muted small' }, `Menú para ${profile.people} ${profile.people === 1 ? 'persona' : 'personas'}. Lo que eliges o cambias a mano queda fijado; "Regenerar" solo cambia lo que no está fijado.`));
}
