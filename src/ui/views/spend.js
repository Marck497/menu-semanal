// Pestaña Gasto: lo que pagas de verdad, comparado con el presupuesto, y
// precios propios (de tus tickets o a mano), que se usan antes que los
// automáticos.

import { h, mount } from '../dom.js';
import { spendSummary, SPEND_LIMITS, addDays } from '../../domain/spend.js';
import { resolvePrice, ORIGIN_LABELS } from '../../domain/pricing.js';
import { searchKey } from '../../domain/user-recipes.js';
import { CHAINS, AISLES, getChain } from '../../data/chains.js';
import { INGREDIENTS, getIngredient } from '../../data/ingredients.js';
import { euros, quantity, dateEs, parseDecimal, priceChange, unitPriceText } from '../format.js';
import { historyKey, lastChange, recentChanges, UNIT_PRICE_LABEL } from '../../domain/price-history.js';
import { activeOffer, offerLabel, OFFER_KINDS, isActive } from '../../domain/offers.js';
import { renderScan } from './scan.js';

const HISTORY_ORIGIN = { ...ORIGIN_LABELS, ticket: 'Ticket' };

const SUBTABS = [['', 'Gasto'], ['precios', 'Mis precios']];
let priceQuery = '';

function subnav(current) {
  return h('nav', { class: 'subnav', 'aria-label': 'Gasto' }, SUBTABS.map(([id, label]) => h('a', {
    href: id ? `#/gasto/${id}` : '#/gasto',
    class: ['chip', current === id && 'chip-on'],
    'aria-current': current === id ? 'page' : null,
  }, label)));
}

function shortDate(iso) {
  const [, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}`;
}

/** Barras por semana con la línea del presupuesto (una sola serie). */
function weeksChart(summary, weekly) {
  const max = Math.max(weekly * 1.25, ...summary.weeks.map((w) => w.total), 1);
  const limit = weekly / max;
  const chart = h('div', { class: 'spend-chart', role: 'img', 'aria-label': `Gasto de las últimas ${summary.weeks.length} semanas frente a ${euros(weekly)} de presupuesto. El detalle está en la lista de abajo.` },
    h('div', { class: 'spend-limit', 'aria-hidden': 'true' }, h('span', null, euros(weekly))),
    summary.weeks.map((w, i) => {
      const over = w.total > weekly;
      const current = i === summary.weeks.length - 1;
      const bar = h('div', {
        class: ['spend-col', current && 'is-current'],
        tabindex: '0',
        title: `Semana del ${dateEs(w.start)}: ${w.count > 0 ? euros(w.total) : 'sin apuntes'}${over ? ` (${euros(w.total - weekly)} por encima)` : ''}`,
      },
      h('div', { class: ['spend-bar', over && 'is-over', w.count === 0 && 'is-empty'] }),
      // Etiqueta cada tres semanas (contando desde la actual) para que no se solapen.
      h('span', { class: 'spend-x' }, (summary.weeks.length - 1 - i) % 3 === 0 ? shortDate(w.start) : ''));
      bar.firstChild.style.setProperty('--h', String(w.total / max));
      return bar;
    }));
  chart.style.setProperty('--limit', String(limit));
  return chart;
}

function addSpendForm(ctx) {
  const { state } = ctx;
  const errors = h('div', { class: 'errors', role: 'alert' });
  const date = h('input', { type: 'date', value: ctx.today, max: addDays(ctx.today, 1), 'aria-label': 'Fecha' });
  const amount = h('input', { type: 'text', inputmode: 'decimal', class: 'input-money', placeholder: '0,00', 'aria-label': 'Importe en euros' });
  const chain = h('select', { 'aria-label': 'Supermercado' }, CHAINS.map((c) => h('option', { value: c.id, selected: c.id === state.profile.chainId }, c.name)));
  const note = h('input', { type: 'text', maxlength: String(SPEND_LIMITS.note), placeholder: 'Nota (opcional)', 'aria-label': 'Nota' });

  // Precios del ticket: lo que hay en la lista de la compra de esta semana.
  const lines = ctx.derived.priced.lines.filter((l) => !l.inPantry);
  const priceInputs = lines.map((l) => {
    const ing = getIngredient(l.ingId);
    const input = h('input', { type: 'text', inputmode: 'decimal', class: 'input-money', placeholder: euros(l.price).replace(/\s?€/, ''), 'aria-label': `Precio pagado por ${ing.name}` });
    return { line: l, ing, input };
  });

  function save() {
    const id = crypto.randomUUID();
    const before = ctx.store.getState().spend;
    ctx.store.dispatch({ type: 'ADD_SPEND', today: ctx.today, entry: { id, date: date.value, amount: amount.value, chainId: chain.value, note: note.value } });
    if (ctx.store.getState().spend === before) {
      const a = parseDecimal(amount.value);
      mount(errors, h('ul', null, h('li', null, !(a > 0) ? 'Pon el importe del ticket.' : 'Revisa la fecha y el importe.')));
      return;
    }
    const items = priceInputs
      .map(({ line, input }) => ({ line, price: parseDecimal(input.value) }))
      .filter((x) => x.price > 0 && x.price <= 500)
      .map(({ line, price }) => ({ chainId: chain.value, ingId: line.ingId, price, packQty: line.packQty, at: date.value, via: 'ticket' }));
    if (items.length > 0) ctx.store.dispatch({ type: 'SET_OVERRIDES', items });
    ctx.actions.toast(items.length > 0 ? `Ticket apuntado y ${items.length} ${items.length === 1 ? 'precio actualizado' : 'precios actualizados'}.` : 'Ticket apuntado.', true);
  }

  return h('section', { class: 'card stack-sm', 'aria-label': 'Apuntar ticket' },
    h('h2', { class: 'card-title' }, 'Apuntar un ticket'),
    h('a', { href: '#/gasto/escanear', class: 'btn btn-primary btn-block' }, 'Escanear ticket con la cámara'),
    h('p', { class: 'hint' }, 'O apúntalo a mano:'),
    errors,
    h('div', { class: 'row' },
      h('label', { class: 'inline-field' }, 'Fecha', date),
      h('label', { class: 'inline-field' }, 'Importe', amount, '€')),
    h('div', { class: 'row' }, chain, note),
    priceInputs.length > 0
      ? h('details', { class: 'explain' },
        h('summary', null, `Afinar precios con este ticket (${priceInputs.length} productos de tu lista)`),
        h('p', { class: 'hint' }, 'Pon lo que pagaste por el paquete. Ese precio pasa a ser "tuyo" para esa cadena y se usa antes que los automáticos en el menú, el ticket estimado y la lista.'),
        h('ul', { class: 'lines' }, priceInputs.map(({ line, ing, input }) => h('li', { class: 'line' },
          h('div', { class: 'line-main' },
            h('span', null, ing.name),
            h('span', { class: 'muted' }, `Paquete de ${quantity(line.packQty, ing.unit)} · ahora ${euros(line.price)} (${ORIGIN_LABELS[line.origin].toLowerCase()})`)),
          h('label', { class: 'inline-field' }, input, '€')))))
      : null,
    h('button', { type: 'button', class: 'btn btn-primary', onClick: save }, 'Guardar'));
}

function renderSpendHome(ctx) {
  const { state, derived } = ctx;
  const summary = spendSummary(state.spend, { today: ctx.today, weekly: derived.weekly });
  const tw = summary.thisWeek;
  const left = derived.weekly - tw.total;
  const history = [...state.spend].reverse();
  return h('section', { class: 'view' },
    h('header', { class: 'view-header' }, h('h1', null, 'Gasto')),
    subnav(''),
    h('section', { class: 'card stack-sm', 'aria-label': 'Esta semana' },
      h('div', { class: 'budget-figures' },
        h('div', null, h('span', { class: 'label' }, 'Gastado esta semana'), h('strong', { class: ['big', left < 0 && 'text-over'] }, euros(tw.total))),
        h('div', { class: 'align-end' }, h('span', { class: 'label' }, 'Presupuesto'), h('strong', { class: 'big' }, euros(derived.weekly)))),
      h('p', { class: left < 0 ? 'over-msg' : 'muted' }, left < 0 ? `Te has pasado ${euros(-left)} esta semana.` : `Te quedan ${euros(left)}. El menú estimaba ${euros(derived.priced.ticket)}.`),
      h('dl', { class: 'facts' },
        h('div', null, h('dt', null, 'Media semanal'), h('dd', null, summary.closedWeeks > 0 ? euros(summary.avg) : '—')),
        h('div', null, h('dt', null, summary.savedTotal >= 0 ? 'Ahorrado' : 'Por encima'), h('dd', { class: summary.savedTotal < 0 ? 'text-over' : null }, summary.closedWeeks > 0 ? euros(Math.abs(summary.savedTotal)) : '—')),
        h('div', null, h('dt', null, 'Semanas con datos'), h('dd', null, String(summary.closedWeeks)))),
      h('p', { class: 'muted small' }, 'Media y ahorro frente al presupuesto cuentan solo semanas ya cerradas con algún ticket.')),
    h('section', { class: 'card stack-sm', 'aria-label': 'Últimas semanas' },
      h('h2', { class: 'card-title' }, `Últimas ${summary.weeks.length} semanas`),
      weeksChart(summary, derived.weekly)),
    addSpendForm(ctx),
    h('section', { class: 'card stack-sm', 'aria-label': 'Historial' },
      h('h2', { class: 'card-title' }, 'Historial'),
      history.length === 0
        ? h('p', { class: 'muted' }, 'Aún no has apuntado ningún ticket.')
        : h('ul', { class: 'lines' }, history.map((e) => h('li', { class: 'line' },
          h('div', { class: 'line-main' },
            h('span', null, `${dateEs(e.date)} · ${getChain(e.chainId)?.name ?? e.chainId}`),
            e.note ? h('span', { class: 'muted' }, e.note) : null),
          h('div', { class: 'row' },
            h('strong', null, euros(e.amount)),
            h('button', {
              type: 'button',
              class: 'chip',
              'aria-label': `Borrar ticket del ${dateEs(e.date)}`,
              onClick: () => { ctx.store.dispatch({ type: 'DELETE_SPEND', id: e.id }); ctx.actions.toast('Ticket borrado.', true); },
            }, 'Borrar')))))));
}

function seriesFor(ctx, chainId) {
  return ctx.state.priceHistory[historyKey(chainId, ctx.state.profile.zoneId)] ?? {};
}

/** Variación respecto al precio anterior, en rojo si sube y en verde si baja. */
function changeTag(change, ing) {
  if (!change || change.delta === 0) return null;
  const up = change.delta > 0;
  return h('span', {
    class: ['price-change', up ? 'price-up' : 'price-down'],
    title: `Antes ${unitPriceText(change.from, UNIT_PRICE_LABEL[ing.unit])}, desde el ${dateEs(change.date)}`,
  }, `${up ? '▲' : '▼'} ${priceChange(change, UNIT_PRICE_LABEL[ing.unit])}`);
}

/** Historial corto: fecha, precio por kg/l/ud, de dónde sale y variación. */
function historyList(points, ing) {
  if (!points || points.length === 0) return h('p', { class: 'muted small' }, 'Aún no hay historial de este precio.');
  const label = UNIT_PRICE_LABEL[ing.unit];
  const rows = points.map((pt, i) => ({ pt, change: i > 0 ? lastChange([points[i - 1], pt]) : null })).reverse();
  return h('div', { class: 'stack-sm' },
    h('h3', { class: 'small' }, `Historial (${label})`),
    h('ol', { class: 'price-history', reversed: true }, rows.map(({ pt: [date, u, origin], change }) => h('li', null,
      h('span', { class: 'muted' }, dateEs(date)),
      h('span', null, unitPriceText(u, label)),
      h('span', { class: 'muted small' }, HISTORY_ORIGIN[origin] ?? ''),
      change && change.delta !== 0 ? h('span', { class: ['price-change', change.delta > 0 ? 'price-up' : 'price-down'] }, priceChange(change, '')) : h('span', null)))));
}

/** Formulario de oferta de un ingrediente en la cadena actual. */
function offerForm(ctx, ing, chainId) {
  const current = ctx.state.offers.find((o) => o.chainId === chainId && o.ingId === ing.id && o.until >= ctx.today) ?? null;
  const kind = h('select', { 'aria-label': 'Tipo de oferta' }, Object.entries(OFFER_KINDS).map(([v, l]) => h('option', { value: v, selected: (current?.kind ?? 'nxm') === v }, l)));
  const n = h('input', { type: 'number', class: 'input-small', min: '2', max: '10', value: String(current?.n ?? 3), 'aria-label': 'Te llevas' });
  const m = h('input', { type: 'number', class: 'input-small', min: '1', max: '9', value: String(current?.m ?? 2), 'aria-label': 'Pagas' });
  const pct = h('input', { type: 'number', class: 'input-small', min: '1', max: '100', value: String(current?.pct ?? 50), 'aria-label': 'Descuento de la 2ª unidad en %' });
  const price = h('input', { type: 'text', inputmode: 'decimal', class: 'input-money', value: current?.price ? String(current.price).replace('.', ',') : '', placeholder: '0,00', 'aria-label': 'Precio rebajado del paquete' });
  const until = h('input', { type: 'date', min: ctx.today, value: current?.until ?? addDays(ctx.today, 6), 'aria-label': 'Hasta el día' });
  const err = h('p', { class: 'hint hint-warn', role: 'alert' });
  const fields = h('div', { class: 'row' });
  const showFields = () => mount(fields,
    kind.value === 'nxm' ? [h('label', { class: 'inline-field' }, 'Llevas', n), h('label', { class: 'inline-field' }, 'pagas', m)] : null,
    kind.value === 'segunda' ? h('label', { class: 'inline-field' }, '2ª unidad', pct, '% dto.') : null,
    kind.value === 'precio' ? h('label', { class: 'inline-field' }, 'Precio', price, '€') : null,
    h('label', { class: 'inline-field' }, 'Hasta', until));
  kind.addEventListener('change', showFields);
  showFields();
  const save = () => {
    const offer = {
      id: current?.id ?? crypto.randomUUID(), chainId, ingId: ing.id, kind: kind.value, from: ctx.today, until: until.value,
      n: Number(n.value), m: Number(m.value), pct: Number(pct.value), price: parseDecimal(price.value),
    };
    const before = ctx.store.getState().offers;
    ctx.store.dispatch({ type: 'ADD_OFFER', offer });
    if (ctx.store.getState().offers === before) {
      err.textContent = kind.value === 'nxm' ? 'Revisa la promoción: por ejemplo 3x2 (llevas 3, pagas 2) y la fecha.' : kind.value === 'segunda' ? 'El descuento va de 1 a 100 %. Revisa también la fecha.' : 'Pon el precio rebajado (hasta 500 €) y la fecha.';
      return;
    }
    ctx.actions.toast(`Oferta de ${ing.name} guardada.`, true);
  };
  return h('fieldset', { class: 'field stack-sm offer-form' },
    h('legend', null, current ? `Oferta: ${offerLabel(current, euros)} hasta el ${dateEs(current.until)}` : 'Añadir oferta'),
    kind, fields, err,
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-small', onClick: save }, current ? 'Cambiar oferta' : 'Guardar oferta'),
      current ? h('button', { type: 'button', class: 'btn btn-small', onClick: () => { ctx.store.dispatch({ type: 'DELETE_OFFER', id: current.id }); ctx.actions.toast('Oferta quitada.', true); } }, 'Quitar oferta') : null));
}

function priceRow(ctx, ing, chainId) {
  const p = resolvePrice(ing.id, ctx.derived.priceCtx);
  const mine = ctx.state.overrides[chainId]?.[ing.id];
  const points = seriesFor(ctx, chainId)[ing.id];
  const change = lastChange(points);
  const offer = activeOffer(ctx.state.offers, chainId, ing.id, ctx.today);
  const li = h('li', { class: 'line' });
  const show = () => mount(li,
    h('div', { class: 'line-main' },
      h('span', null, ing.name),
      h('span', { class: 'muted' }, `${quantity(p.packQty, ing.unit)}${mine?.at ? ` · tuyo desde el ${dateEs(mine.at)}` : ''}`)),
    h('div', { class: 'line-side' },
      h('span', null, euros(p.price)),
      h('span', { class: ['badge', `badge-${p.origin}`, p.stale && 'badge-stale'] }, ORIGIN_LABELS[p.origin]),
      changeTag(change, ing),
      offer ? h('span', { class: 'badge badge-offer' }, `${offerLabel(offer, euros)} hasta ${shortDate(offer.until)}`) : null),
    h('button', { type: 'button', class: 'chip', 'aria-label': `Editar precio y ver historial de ${ing.name}`, onClick: edit }, 'Editar'));
  function edit() {
    const price = h('input', { type: 'text', inputmode: 'decimal', class: 'input-money', value: String(p.price).replace('.', ','), 'aria-label': 'Precio del paquete' });
    const pack = h('input', { type: 'text', inputmode: 'decimal', class: 'input-small', value: String(p.packQty).replace('.', ','), 'aria-label': `Tamaño del paquete en ${ing.unit}` });
    const err = h('p', { class: 'hint hint-warn', role: 'alert' });
    mount(li, h('div', { class: 'stack-sm price-edit' },
      h('strong', null, ing.name),
      h('div', { class: 'row' },
        h('label', { class: 'inline-field' }, 'Precio', price, '€'),
        h('label', { class: 'inline-field' }, 'Paquete', pack, ing.unit)),
      err,
      offerForm(ctx, ing, chainId),
      historyList(points, ing),
      h('div', { class: 'row' },
        h('button', {
          type: 'button',
          class: 'btn btn-small btn-primary',
          onClick: () => {
            const pr = parseDecimal(price.value);
            const pq = parseDecimal(pack.value);
            if (!(pr > 0 && pr <= 500) || !(pq > 0 && pq <= 100_000)) { err.textContent = 'Revisa el precio (hasta 500 €) y el tamaño del paquete.'; return; }
            ctx.store.dispatch({ type: 'SET_OVERRIDES', items: [{ chainId, ingId: ing.id, price: pr, packQty: pq, at: ctx.today }] });
            ctx.actions.toast(`Precio de ${ing.name} guardado.`, true);
          },
        }, 'Guardar'),
        mine ? h('button', {
          type: 'button',
          class: 'btn btn-small',
          onClick: () => { ctx.store.dispatch({ type: 'CLEAR_OVERRIDE', chainId, ingId: ing.id }); ctx.actions.toast('Vuelve a usarse el precio automático.', true); },
        }, 'Usar el automático') : null,
        h('button', { type: 'button', class: 'btn btn-small', onClick: show }, 'Cancelar'))));
    price.focus();
    price.select();
  }
  show();
  return li;
}

/** Ofertas vigentes o futuras de la cadena actual. */
function offersCard(ctx, chainId) {
  const list = ctx.state.offers.filter((o) => o.chainId === chainId && o.until >= ctx.today).sort((a, b) => a.until.localeCompare(b.until));
  return h('section', { class: 'card stack-sm', 'aria-label': 'Ofertas' },
    h('h2', { class: 'card-title' }, 'Ofertas'),
    list.length === 0
      ? h('p', { class: 'muted small' }, 'Si ves un 3x2, una 2ª unidad al 50 % o un precio rebajado, pulsa Editar en el ingrediente y añádela. El ticket compra lo justo para aprovecharla y el generador la tiene en cuenta hasta que termine.')
      : h('ul', { class: 'lines' }, list.map((o) => {
        const ing = getIngredient(o.ingId);
        return h('li', { class: 'line' },
          h('div', { class: 'line-main' },
            h('span', null, ing.name),
            h('span', { class: 'muted small' }, isActive(o, ctx.today) ? `Hasta el ${dateEs(o.until)}` : `Del ${dateEs(o.from)} al ${dateEs(o.until)}`)),
          h('div', { class: 'line-side' }, h('span', { class: 'badge badge-offer' }, offerLabel(o, euros))),
          h('button', { type: 'button', class: 'chip', 'aria-label': `Quitar oferta de ${ing.name}`, onClick: () => { ctx.store.dispatch({ type: 'DELETE_OFFER', id: o.id }); ctx.actions.toast('Oferta quitada.', true); } }, 'Quitar'));
      })));
}

function renderPrices(ctx) {
  const chainId = ctx.state.profile.chainId;
  const chain = getChain(chainId);
  const mineCount = Object.keys(ctx.state.overrides[chainId] ?? {}).length;
  const list = h('div', { class: 'stack' });
  const fill = () => {
    const q = searchKey(priceQuery.trim());
    const groups = new Map();
    for (const ing of INGREDIENTS) {
      if (q && !searchKey(ing.name).includes(q)) continue;
      if (!groups.has(ing.aisle)) groups.set(ing.aisle, []);
      groups.get(ing.aisle).push(ing);
    }
    const order = (chain?.aisles ?? Object.keys(AISLES)).filter((a) => groups.has(a));
    mount(list, order.length === 0 ? h('p', { class: 'muted' }, 'Nada coincide.') : order.map((a) => h('section', { class: 'card stack-sm' },
      h('h2', { class: 'aisle' }, AISLES[a]),
      h('ul', { class: 'lines' }, groups.get(a).map((ing) => priceRow(ctx, ing, chainId))))));
  };
  fill();
  const since = addDays(ctx.today, -30);
  const recent = recentChanges(seriesFor(ctx, chainId), { since, limit: 8 });
  const recentCard = recent.length > 0
    ? h('section', { class: 'card stack-sm', 'aria-label': 'Cambios de precio recientes' },
      h('h2', { class: 'card-title' }, 'Cambios del último mes'),
      h('ul', { class: 'lines' }, recent.map((c) => {
        const ing = getIngredient(c.id);
        return h('li', { class: 'line' },
          h('div', { class: 'line-main' },
            h('span', null, ing.name),
            h('span', { class: 'muted small' }, `${dateEs(c.date)} · ${HISTORY_ORIGIN[c.origin] ?? ''} · ahora ${unitPriceText(c.to, UNIT_PRICE_LABEL[ing.unit])}`)),
          h('div', { class: 'line-side' }, changeTag(c, ing)));
      })))
    : null;
  return h('section', { class: 'view' },
    h('header', { class: 'view-header' },
      h('h1', null, 'Mis precios'),
      h('p', { class: 'lead' }, `${chain?.name ?? ''}: ${mineCount} ${mineCount === 1 ? 'precio tuyo' : 'precios tuyos'}. Los tuyos mandan sobre los automáticos.`)),
    subnav('precios'),
    offersCard(ctx, chainId),
    recentCard,
    h('input', {
      type: 'search', class: 'picker-search', value: priceQuery, placeholder: 'Buscar ingrediente', 'aria-label': 'Buscar ingrediente', maxlength: '40',
      onInput: (ev) => { priceQuery = ev.target.value; fill(); },
    }),
    list);
}

export function renderSpend(ctx) {
  if (ctx.route[0] === 'escanear') return renderScan(ctx);
  return ctx.route[0] === 'precios' ? renderPrices(ctx) : renderSpendHome(ctx);
}
