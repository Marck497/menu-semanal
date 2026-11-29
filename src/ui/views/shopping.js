// Pestaña Compra: lista por pasillos con casillas, artículos propios,
// compartir como texto, descargar como fichero e importar la de otra persona.

import { h } from '../dom.js';
import {
  buildShoppingList, shoppingText, shoppingFile, parseShoppingFile, aisleName, OTHER_AISLE, OTHER_AISLE_NAME, SHOPPING_LIMITS,
} from '../../domain/shopping.js';
import { AISLES, getChain } from '../../data/chains.js';
import { getIngredient } from '../../data/ingredients.js';
import { euros, quantity, dateEs } from '../format.js';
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

export function renderShopping(ctx) {
  const { state, derived } = ctx;
  const chain = getChain(state.profile.chainId);
  const list = buildShoppingList({
    lines: derived.priced.lines,
    aisleOrder: chain?.aisles ?? Object.keys(AISLES),
    aisles: AISLES,
    getIngredient,
    shopping: state.shopping,
    formatQty: quantity,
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

  function download() {
    downloadJson(`lista-compra-${ctx.today}.json`, shoppingFile(list, { chain: chain?.name ?? '', createdAt: ctx.today }));
    ctx.actions.toast('Fichero descargado. Quien lo reciba lo abre en Compra → Importar lista.');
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
      fileInput,
      Object.keys(state.shopping.checked).length > 0
        ? h('button', { type: 'button', class: 'btn', onClick: () => ctx.store.dispatch({ type: 'CLEAR_CHECKS' }) }, 'Desmarcar todo')
        : null),
    h('p', { class: 'muted small' }, 'Se comparte lo que aún no has marcado. El texto va por pasillos; el fichero lo importa otra persona con esta app.'),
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
        detail: it.custom ? 'Artículo propio' : `${it.detail} · necesitas ${it.need}`,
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
        h('summary', null, `En tu despensa, no se compra (${list.pantry.length})`),
        h('ul', { class: 'plain-list' }, list.pantry.map((p) => h('li', null, `${p.name}: ${p.detail}`))),
        h('p', { class: 'muted small' }, 'Son básicos que se suponen en casa (aceite, sal, especias…). Podrás elegir los tuyos en la fase 4.'))
      : null,
    receivedSection(ctx));

  return view;
}
