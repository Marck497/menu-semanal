// Pestaña Compra: lista por pasillos con casillas, artículos propios,
// compartir como texto, descargar como fichero e importar la de otra persona.

import { h } from '../dom.js';
import {
  buildShoppingList, shoppingText, shoppingFile, parseShoppingFile, aisleName, OTHER_AISLE, OTHER_AISLE_NAME, SHOPPING_LIMITS,
} from '../../domain/shopping.js';
import { AISLES, getChain } from '../../data/chains.js';
import { INGREDIENTS, getIngredient } from '../../data/ingredients.js';
import { euros, quantity, dateEs, parseDecimal } from '../format.js';
import { daysLeft, SOON_DAYS, fridgeWeights, recipesUsingFridge } from '../../domain/fridge.js';
import { shareText, downloadJson, readTextFile } from '../share.js';

// Texto que se muestra si no se puede compartir ni copiar (se queda hasta
// que se cambia de pantalla).
let manualText = null;

function newId() {
  return crypto.randomUUID();
}

function checkItem({ checked, onToggle, name, detail, side, extra }) {
  return h('li', { class: ['check-item', checked && 'is-checked'] },
    h('label', { class: 'check-label' },
      h('input', { type: 'checkbox', checked, onChange: onToggle }),
      h('span', { class: 'check-text' },
        h('span', { class: 'check-name' }, name),
        detail ? h('span', { class: 'muted small' }, detail) : null)),
    side ? h('span', { class: 'check-side' }, side) : null,
    extra ?? null);
}

function addCustomRow(ctx) {
  const text = h('input', {
    type: 'text',
    placeholder: 'Añadir algo más (p. ej. papel de cocina)',
    'aria-label': 'Artículo propio',
    maxlength: String(SHOPPING_LIMITS.text),
    onKeydown: (ev) => { if (ev.key === 'Enter') add(); },
  });
  const aisle = h('select', { 'aria-label': 'Pasillo' },
    [...Object.entries(AISLES), [OTHER_AISLE, OTHER_AISLE_NAME]].map(([id, name]) => h('option', { value: id, selected: id === OTHER_AISLE }, name)));
  function add() {
    const value = text.value.trim();
    if (!value) return;
    if (ctx.state.shopping.custom.length >= SHOPPING_LIMITS.custom) {
      ctx.actions.toast(`Máximo ${SHOPPING_LIMITS.custom} artículos propios.`);
      return;
    }
    ctx.store.dispatch({ type: 'ADD_CUSTOM', id: newId(), text: value, aisle: aisle.value });
  }
  return h('div', { class: 'card add-custom' },
    h('h2', { class: 'card-title' }, 'Artículos propios'),
    h('div', { class: 'add-custom-row' }, text, aisle, h('button', { type: 'button', class: 'btn', onClick: add }, 'Añadir')));
}

function receivedSection(ctx) {
  const r = ctx.state.received;
  if (!r) return null;
  const done = new Set(r.checked);
  const groups = new Map();
  r.items.forEach((it, index) => {
    if (!groups.has(it.aisle)) groups.set(it.aisle, []);
    groups.get(it.aisle).push({ ...it, index });
  });
  const title = ['Lista recibida', r.chain, dateEs(r.createdAt)].filter(Boolean).join(' · ');
  return h('section', { class: 'card stack-sm', 'aria-label': 'Lista recibida' },
    h('div', { class: 'row-between' },
      h('h2', { class: 'card-title' }, title),
      h('button', {
        type: 'button',
        class: 'btn btn-small btn-danger',
        onClick: () => { ctx.store.dispatch({ type: 'CLEAR_RECEIVED' }); ctx.actions.toast('Lista recibida borrada.'); },
      }, 'Borrar')),
    h('p', { class: 'muted small' }, `${r.items.length - done.size} de ${r.items.length} pendientes. Es una copia: no cambia tu menú.`),
    [...groups].map(([aisle, items]) => h('div', null,
      h('h3', { class: 'aisle' }, aisleName(AISLES, aisle)),
      h('ul', { class: 'check-list' }, items.map((it) => checkItem({
        checked: done.has(it.index),
        onToggle: () => ctx.store.dispatch({ type: 'TOGGLE_RECEIVED_CHECK', index: it.index }),
        name: it.text,
        detail: it.detail,
      }))))));
}

function expiryText(item, today) {
  const d = daysLeft(item, today);
  if (d === null) return { text: 'Sin fecha', cls: 'muted' };
  if (d < 0) return { text: `Caducado hace ${-d} ${d === -1 ? 'día' : 'días'}`, cls: 'price-up' };
  if (d === 0) return { text: 'Caduca hoy', cls: 'price-up' };
  if (d <= SOON_DAYS) return { text: `Caduca en ${d} ${d === 1 ? 'día' : 'días'}`, cls: 'offer-note' };
  return { text: `Hasta el ${dateEs(item.until)}`, cls: 'muted' };
}

/** Nevera: lo que tienes y quieres gastar, con caducidad opcional. */
function renderFridge(ctx) {
  const sorted = INGREDIENTS.slice().sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const unitOf = h('span', { class: 'muted' }, sorted[0].unit);
  const ing = h('select', { 'aria-label': 'Ingrediente', onChange: () => { unitOf.textContent = getIngredient(ing.value)?.unit ?? ''; } },
    sorted.map((i) => h('option', { value: i.id }, i.name)));
  const qty = h('input', { type: 'text', inputmode: 'decimal', class: 'input-small', placeholder: '—', 'aria-label': 'Cantidad (opcional)' });
  const until = h('input', { type: 'date', 'aria-label': 'Caduca el' });
  const err = h('p', { class: 'hint hint-warn', role: 'alert' });
  const add = () => {
    const before = ctx.store.getState().fridge;
    const q = qty.value.trim() === '' ? undefined : parseDecimal(qty.value);
    ctx.store.dispatch({ type: 'ADD_FRIDGE', item: { id: crypto.randomUUID(), ingId: ing.value, qty: q, until: until.value || undefined } });
    if (ctx.store.getState().fridge === before) { err.textContent = 'Revisa la cantidad y la fecha (máximo 100 cosas).'; return; }
    ctx.actions.toast(`${getIngredient(ing.value).name} en tu nevera.`, true);
  };
  const items = ctx.state.fridge.slice().sort((a, b) => (a.until ?? '9999').localeCompare(b.until ?? '9999'));
  const weights = fridgeWeights(ctx.state.fridge, ctx.today);
  const ideas = recipesUsingFridge(ctx.recipes.filter((r) => !ctx.state.discarded.includes(r.id)), weights);
  return h('section', { class: 'view' },
    h('a', { href: '#/compra', class: 'back' }, '\u2190 Lista de la compra'),
    h('header', { class: 'view-header' },
      h('h1', null, 'Mi nevera'),
      h('p', { class: 'lead' }, 'Apunta lo que ya tienes y quieres gastar. Se descuenta de la compra y, al generar la semana, se priorizan las recetas que lo usan, sobre todo lo que caduca antes.')),
    h('section', { class: 'card stack-sm', 'aria-label': 'Añadir a la nevera' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Ingrediente'), ing),
      h('div', { class: 'row' },
        h('label', { class: 'inline-field' }, 'Cantidad', qty, unitOf),
        h('label', { class: 'inline-field' }, 'Caduca', until)),
      err,
      h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: add }, 'Añadir')),
    items.length === 0
      ? h('p', { class: 'muted' }, 'Tu nevera está vacía.')
      : h('section', { class: 'card stack-sm', 'aria-label': 'En tu nevera' },
        h('ul', { class: 'lines' }, items.map((it) => {
          const g = getIngredient(it.ingId);
          const e = expiryText(it, ctx.today);
          return h('li', { class: 'line' },
            h('div', { class: 'line-main' },
              h('span', null, g.name),
              h('span', { class: ['small', e.cls] }, [it.qty ? quantity(it.qty, g.unit) : 'Cantidad sin indicar', e.text].join(' · '))),
            h('button', { type: 'button', class: 'chip', 'aria-label': `Quitar ${g.name} de la nevera`, onClick: () => ctx.store.dispatch({ type: 'REMOVE_FRIDGE', id: it.id }) }, 'Quitar'));
        }))),
    ideas.length > 0
      ? h('section', { class: 'card stack-sm', 'aria-label': 'Ideas con lo que tienes' },
        h('h2', { class: 'card-title' }, 'Recetas que lo aprovechan'),
        h('ul', { class: 'plain-list' }, ideas.map((r) => h('li', null, h('a', { href: `#/receta/${r.id}` }, r.name)))),
        h('p', { class: 'muted small' }, 'Para rehacer la semana con lo de la nevera, ve a Semana y pulsa "Regenerar" (lo que tengas fijado se queda).'))
      : null);
}

/** Despensa: lo que tienes siempre en casa (no se compra ni suma al ticket). */
function renderPantry(ctx) {
  const set = new Set(ctx.state.pantry);
  const groups = new Map();
  for (const ing of INGREDIENTS) {
    if (!groups.has(ing.aisle)) groups.set(ing.aisle, []);
    groups.get(ing.aisle).push(ing);
  }
  return h('section', { class: 'view' },
    h('a', { href: '#/compra', class: 'back' }, '\u2190 Lista de la compra'),
    h('header', { class: 'view-header' },
      h('h1', null, 'Mi despensa'),
      h('p', { class: 'lead' }, 'Marca lo que tienes siempre en casa. No entra en la lista ni suma al ticket estimado (sí cuenta en "lo que te comes").')),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-small', onClick: () => ctx.store.dispatch({ type: 'SET_PANTRY', ids: INGREDIENTS.filter((i) => i.pantry).map((i) => i.id) }) }, 'Volver a lo básico'),
      h('button', { type: 'button', class: 'btn btn-small', disabled: !ctx.store.canUndo(), onClick: () => ctx.store.undo() }, 'Deshacer')),
    [...groups].map(([aisle, list]) => h('section', { class: 'card stack-sm', 'aria-label': AISLES[aisle] },
      h('h2', { class: 'aisle' }, AISLES[aisle]),
      h('ul', { class: 'check-list' }, list.map((ing) => checkItem({
        checked: set.has(ing.id),
        onToggle: () => ctx.store.dispatch({ type: 'TOGGLE_PANTRY', id: ing.id }),
        name: ing.name,
      }))))));
}

/** Cuánto costaría esta misma lista en cada supermercado. */
function compareCard(ctx, cmp) {
  const currentId = ctx.state.profile.chainId;
  const best = cmp.rows[0];
  const current = cmp.rows.find((r) => r.chainId === currentId);
  const summary = best.chainId === currentId
    ? `Comparar supermercados: ${best.name} ya es el más barato`
    : `Comparar supermercados: en ${best.name} ahorrarías ${euros(-best.diff)}`;
  return h('details', { class: 'card compare' },
    h('summary', null, summary),
    h('p', { class: 'muted small' }, 'La misma lista, con los precios de cada cadena en tu zona (los tuyos, los reales y, si no hay, estimados) y sus ofertas.'),
    best.chainId !== currentId && best.realShare < 0.3
      ? h('p', { class: 'hint hint-warn' }, `Ojo: de ${best.name} hay pocos precios reales y la mayoría son estimados. Compruébalo antes de cambiar.`)
      : null,
    h('ul', { class: 'lines' }, cmp.rows.map((r) => h('li', { class: ['line', r.chainId === currentId && 'is-current'] },
      h('div', { class: 'line-main' },
        h('span', null, r.chainId === currentId ? `${r.name} (el tuyo)` : r.name),
        h('span', { class: 'muted small' }, [
          `${Math.round(r.realShare * 100)} % con precios reales`,
          r.offers > 0 ? `${r.offers} en oferta` : '',
          r.scarce > 0 ? `${r.scarce} que no suele tener` : '',
        ].filter(Boolean).join(' · '))),
      h('div', { class: 'line-side' },
        h('span', null, euros(r.ticket)),
        r.chainId === currentId ? null : h('span', { class: ['price-change', r.diff > 0 ? 'price-up' : 'price-down'] }, `${r.diff > 0 ? '+' : '\u2212'}${euros(Math.abs(r.diff))}`)),
      r.chainId === currentId ? null : h('button', {
        type: 'button',
        class: 'chip',
        'aria-label': `Usar ${r.name} como mi supermercado`,
        onClick: () => {
          ctx.store.dispatch({ type: 'SET_PROFILE', profile: { ...ctx.state.profile, chainId: r.chainId } });
          ctx.actions.toast(`Ahora compras en ${r.name}.`, true);
        },
      }, 'Usar')))),
    cmp.split.chains > 1 && cmp.split.saving > 0.5
      ? h('p', { class: 'small' }, `Si compraras cada cosa donde es más barata (${cmp.split.chains} supermercados), serían ${euros(cmp.split.total)}: ${euros(cmp.split.saving)} menos que en ${current?.name ?? 'el tuyo'}.`)
      : null);
}

export function renderShopping(ctx) {
  if (ctx.route?.[0] === 'despensa') return renderPantry(ctx);
  if (ctx.route?.[0] === 'nevera') return renderFridge(ctx);
  const { state, derived } = ctx;
  const chain = getChain(state.profile.chainId);
  const list = buildShoppingList({
    lines: derived.priced.lines,
    aisleOrder: chain?.aisles ?? Object.keys(AISLES),
    aisles: AISLES,
    getIngredient,
    shopping: state.shopping,
    formatQty: quantity,
    chainId: chain?.id,
  });
  const title = `Lista de la compra · ${chain?.name ?? ''} · ${dateEs(ctx.today)}`;

  async function share() {
    const text = shoppingText(list, { title, aisles: AISLES });
    const result = await shareText(title, text);
    if (result === 'copied') ctx.actions.toast('Lista copiada. Pégala donde quieras.');
    if (result === 'unavailable') {
      manualText = text;
      ctx.rerender();
    }
  }

  async function download() {
    const where = await downloadJson(`lista-compra-${ctx.today}.json`, shoppingFile(list, { chain: chain?.name ?? '', createdAt: ctx.today }));
    if (where === null) ctx.actions.toast('No se ha podido guardar el fichero.');
    else {
      const saved = where === 'descargas' ? 'Fichero descargado.' : where === 'compartir' ? 'Elige dónde guardarlo o a quién enviarlo.' : `Guardado en ${where}.`;
      ctx.actions.toast(`${saved} Quien lo reciba lo abre en Compra → Importar lista.`);
    }
  }

  const fileInput = h('input', {
    type: 'file',
    accept: 'application/json,.json',
    class: 'visually-hidden',
    tabindex: '-1',
    'aria-hidden': 'true',
    onChange: async (ev) => {
      const file = ev.target.files?.[0];
      ev.target.value = '';
      const read = await readTextFile(file, SHOPPING_LIMITS.fileBytes);
      const parsed = read.ok ? parseShoppingFile(read.text, AISLES) : read;
      if (!parsed.ok) {
        ctx.actions.toast(parsed.error);
        return;
      }
      ctx.store.dispatch({ type: 'SET_RECEIVED', list: parsed.list });
      ctx.actions.toast(`Lista importada: ${parsed.list.items.length} artículos.`);
    },
  });

  const view = h('section', { class: 'view' },
    h('header', { class: 'view-header' },
      h('h1', null, 'Lista de la compra'),
      h('p', { class: 'lead' }, list.count === 0
        ? 'Tu menú no necesita comprar nada.'
        : `Faltan ${list.pendingCount} de ${list.count} · ${euros(list.pendingTotal)} de ${euros(list.total)}`)),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-primary', disabled: list.pendingCount === 0, onClick: share }, 'Compartir'),
      h('button', { type: 'button', class: 'btn', disabled: list.pendingCount === 0, onClick: download }, 'Descargar fichero'),
      h('button', { type: 'button', class: 'btn', onClick: () => fileInput.click() }, 'Importar lista'),
      h('a', { class: 'btn', href: '#/compra/despensa' }, 'Mi despensa'),
      h('a', { class: 'btn', href: '#/compra/nevera' }, ctx.state.fridge.length > 0 ? `Mi nevera (${ctx.state.fridge.length})` : 'Mi nevera'),
      fileInput,
      Object.keys(state.shopping.checked).length > 0
        ? h('button', { type: 'button', class: 'btn', onClick: () => ctx.store.dispatch({ type: 'CLEAR_CHECKS' }) }, 'Desmarcar todo')
        : null),
    h('p', { class: 'muted small' }, 'Se comparte lo que aún no has marcado. El texto va por pasillos; el fichero lo importa otra persona con esta app.'),
    list.count > 0 && derived.compare ? compareCard(ctx, derived.compare()) : null,
    manualText
      ? h('div', { class: 'card stack-sm' },
        h('p', null, 'Este navegador no deja compartir ni copiar automáticamente. Copia el texto a mano:'),
        h('textarea', { class: 'share-text', readonly: true, rows: '10', 'aria-label': 'Lista en texto', value: manualText, onFocus: (ev) => ev.target.select() }),
        h('button', { type: 'button', class: 'btn', onClick: () => { manualText = null; ctx.rerender(); } }, 'Cerrar'))
      : null,
    list.groups.map((g) => h('section', { class: 'card stack-sm', 'aria-label': g.name },
      h('h2', { class: 'aisle' }, g.name),
      h('ul', { class: 'check-list' }, g.items.map((it) => checkItem({
        checked: it.checked,
        onToggle: () => ctx.store.dispatch({ type: 'TOGGLE_CHECK', key: it.key }),
        name: it.name,
        detail: it.custom ? 'Artículo propio' : [`${it.detail} · necesitas ${it.need}${it.scarce ? ` · puede no estar en ${chain?.name ?? 'tu súper'}` : ''}`, it.extraPacks > 0 ? `${it.extraPacks} de más sin pagar más` : '', it.saving > 0 ? `ahorras ${euros(it.saving)}` : ''].filter(Boolean).join(' · '),
        side: it.custom ? null : euros(it.cost),
        extra: it.custom
          ? h('button', {
            type: 'button',
            class: 'chip',
            'aria-label': `Quitar ${it.name}`,
            onClick: () => { ctx.store.dispatch({ type: 'REMOVE_CUSTOM', id: it.id }); ctx.actions.toast(`${it.name} quitado.`, true); },
          }, 'Quitar')
          : null,
      }))))),
    addCustomRow(ctx),
    list.pantry.length > 0
      ? h('details', { class: 'card' },
        h('summary', null, `En tu despensa o tu nevera, no se compra (${list.pantry.length})`),
        h('ul', { class: 'plain-list' }, list.pantry.map((p) => h('li', null, `${p.name}: ${p.detail}`))),
        h('a', { class: 'btn btn-small', href: '#/compra/despensa' }, 'Cambiar mi despensa'))
      : null,
    receivedSection(ctx));

  return view;
}
