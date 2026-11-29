// Pestañas que llegan en fases siguientes.

import { h } from '../dom.js';

const UPCOMING = {
  recetas: { title: 'Recetas', phase: 3, text: 'Biblioteca con filtros, tarjetas para deslizar, tus recetas con foto, colecciones e importar recetas pegando el texto.' },
  gasto: { title: 'Gasto', phase: 4, text: 'Apunta lo que gastas de verdad cada semana y compáralo con tu presupuesto y tu objetivo de ahorro.' },
};

export function renderUpcoming(name) {
  const u = UPCOMING[name];
  return h('section', { class: 'view' },
    h('header', { class: 'view-header' }, h('h1', null, u.title)),
    h('div', { class: 'card stack-sm' },
      h('p', null, u.text),
      h('p', { class: 'muted' }, `Llega en la fase ${u.phase}.`)));
}
