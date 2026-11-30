// Ajustes: tema, perfil, información de precios, privacidad y borrado.

import { validateGoals, hasGoals, GOAL_LIMITS } from '../../domain/goals.js';
import { h, mount } from '../dom.js';
import { THEMES, ACCENTS, FONT_SIZES } from '../../store/state.js';
import { readTextFile } from '../share.js';
import { BACKUP_LIMITS } from '../../domain/backup.js';
import { INGREDIENTS, getIngredient } from '../../data/ingredients.js';
import { AISLES } from '../../data/chains.js';
import { dateEs } from '../format.js';
import { APP_VERSION } from '../../version.js';

function pricesInfo(ctx) {
  const s = ctx.derived.packStatus;
  if (s.kind === 'none') return h('p', null, 'Sin precios reales cargados. Todos los precios son estimaciones por cadena.');
  if (s.kind === 'invalid') return h('p', null, `El pack de precios no es válido: ${s.error}`);
  const { pack } = s;
  return h('div', { class: 'stack-sm' },
    h('p', null, `Pack ${pack.id}, generado el ${dateEs(pack.generatedAt)} (hace ${s.age} días), con ${pack.count} precios.`),
    pack.source.summary ? h('p', null, `Fuentes: ${pack.source.summary}`) : null,
    pack.source.license ? h('p', null, `Licencia de los datos: ${pack.source.license}`) : null,
    pack.source.attribution ? h('p', { class: 'muted' }, pack.source.attribution) : null,
    s.warnings.length > 0
      ? h('details', null, h('summary', null, `${s.warnings.length} avisos al cargar el pack`), h('ul', null, s.warnings.map((w) => h('li', null, w))))
      : null);
}

function dangerButton(label, confirmLabel, action) {
  let armed = false;
  let timer = null;
  const btn = h('button', {
    type: 'button',
    class: 'btn btn-danger',
    onClick: () => {
      if (!armed) {
        armed = true;
        btn.textContent = confirmLabel;
        timer = setTimeout(() => { armed = false; btn.textContent = label; }, 5000);
        return;
      }
      clearTimeout(timer);
      action();
    },
  }, label);
  return btn;
}

const TAB_LABELS = { semana: 'Semana', compra: 'Compra', recetas: 'Recetas', gasto: 'Gasto', ajustes: 'Ajustes' };

function appearance(ctx) {
  const st = ctx.state.settings;
  const set = (settings) => ctx.store.dispatch({ type: 'SET_SETTINGS', settings });
  const move = (i, d) => {
    const order = [...st.tabOrder];
    [order[i], order[i + d]] = [order[i + d], order[i]];
    set({ tabOrder: order });
  };
  return h('section', { class: 'card stack' },
    h('h2', null, 'Apariencia'),
    h('label', { class: 'row' },
      h('span', null, 'Tema'),
      h('select', { 'aria-label': 'Tema', onChange: (ev) => ctx.store.dispatch({ type: 'SET_THEME', theme: ev.target.value }) },
        Object.entries(THEMES).map(([v, l]) => h('option', { value: v, selected: v === st.theme }, l)))),
    h('fieldset', { class: 'field' },
      h('legend', null, 'Color principal'),
      h('div', { class: 'choices', role: 'radiogroup' }, Object.entries(ACCENTS).map(([v, l]) => h('label', { class: 'choice' },
        h('input', { type: 'radio', name: 'accent', value: v, checked: v === st.accent, onChange: () => set({ accent: v }) }),
        h('span', { class: ['swatch', `swatch-${v}`], 'aria-hidden': 'true' }),
        h('span', null, l))))),
    h('fieldset', { class: 'field' },
      h('legend', null, 'Tamaño de letra'),
      h('div', { class: 'choices', role: 'radiogroup' }, Object.entries(FONT_SIZES).map(([v, l]) => h('label', { class: 'choice' },
        h('input', { type: 'radio', name: 'font', value: v, checked: v === st.fontSize, onChange: () => set({ fontSize: v }) }),
        h('span', null, l))))),
    h('label', { class: 'choice' },
      h('input', { type: 'checkbox', checked: st.compact, onChange: (ev) => set({ compact: ev.target.checked }) }),
      h('span', null, 'Vista compacta (menos espacio entre elementos, para ver más de un vistazo)')),
    h('fieldset', { class: 'field' },
      h('legend', null, 'Orden de las pestañas'),
      h('ol', { class: 'tab-order' }, st.tabOrder.map((t, i) => h('li', { class: 'row-between' },
        h('span', null, TAB_LABELS[t]),
        h('span', { class: 'row' },
          h('button', { type: 'button', class: 'chip', disabled: i === 0, 'aria-label': `Subir ${TAB_LABELS[t]}`, onClick: () => move(i, -1) }, '\u2191'),
          h('button', { type: 'button', class: 'chip', disabled: i === st.tabOrder.length - 1, 'aria-label': `Bajar ${TAB_LABELS[t]}`, onClick: () => move(i, 1) }, '\u2193'))))),
      h('p', { class: 'hint' }, 'La primera pestaña es la que se abre al entrar.')),
    h('button', {
      type: 'button',
      class: 'btn btn-small',
      onClick: () => set({ accent: 'verde', fontSize: 'm', compact: false, tabOrder: ['semana', 'compra', 'recetas', 'gasto', 'ajustes'] }),
    }, 'Restablecer apariencia'));
}

function ingredientSelect(label, firstLabel) {
  const groups = new Map();
  for (const ing of INGREDIENTS) {
    if (!groups.has(ing.aisle)) groups.set(ing.aisle, []);
    groups.get(ing.aisle).push(ing);
  }
  return h('select', { 'aria-label': label },
    h('option', { value: '' }, firstLabel),
    [...groups].map(([aisle, list]) => h('optgroup', { label: AISLES[aisle] }, list.map((i) => h('option', { value: i.id }, i.name)))));
}

function swapsSection(ctx) {
  const { swaps } = ctx.state;
  const from = ingredientSelect('Ingrediente que no quieres', 'Cambiar…');
  const to = ingredientSelect('Ingrediente que lo sustituye', 'por…');
  const err = h('p', { class: 'hint hint-warn', role: 'alert' });
  return h('section', { class: 'card stack-sm' },
    h('h2', null, 'Cambios fijos de ingredientes'),
    h('p', null, 'Cambia siempre un ingrediente por otro en todas las recetas: el menú, los precios, las macros y la lista se recalculan. También desde una receta, con "Cambiar".'),
    swaps.length > 0
      ? h('ul', { class: 'lines' }, swaps.map((r) => h('li', { class: 'line' },
        h('span', null, `${getIngredient(r.from).name} \u2192 ${getIngredient(r.to).name}`),
        h('button', {
          type: 'button',
          class: 'chip',
          'aria-label': `Quitar el cambio de ${getIngredient(r.from).name}`,
          onClick: () => { ctx.store.dispatch({ type: 'REMOVE_SWAP', from: r.from }); ctx.actions.toast('Cambio quitado.', true); },
        }, 'Quitar'))))
      : h('p', { class: 'muted' }, 'No tienes ningún cambio fijo.'),
    h('div', { class: 'add-custom-row' }, from, to,
      h('button', {
        type: 'button',
        class: 'btn',
        onClick: () => {
          if (!from.value || !to.value || from.value === to.value) { err.textContent = 'Elige dos ingredientes distintos.'; return; }
          const before = ctx.store.getState().swaps;
          ctx.store.dispatch({ type: 'ADD_SWAP', from: from.value, to: to.value });
          if (ctx.store.getState().swaps === before) err.textContent = 'No se puede encadenar: uno de los dos ya forma parte de otro cambio.';
          else ctx.actions.toast('Cambio fijo añadido.', true);
        },
      }, 'Añadir')),
    err);
}

function backupSection(ctx) {
  const result = h('div', { class: 'stack-sm', role: 'status' });
  const input = h('input', {
    type: 'file',
    accept: 'application/json,.json',
    class: 'visually-hidden',
    tabindex: '-1',
    'aria-hidden': 'true',
    onChange: async (ev) => {
      const file = ev.target.files?.[0];
      ev.target.value = '';
      mount(result, h('p', { class: 'muted' }, 'Comprobando la copia…'));
      const read = await readTextFile(file, BACKUP_LIMITS.fileChars);
      const parsed = read.ok ? ctx.actions.parseBackup(read.text) : read;
      if (!parsed.ok) {
        mount(result, h('p', { class: 'errors' }, parsed.error));
        return;
      }
      const s = parsed.state;
      mount(result,
        h('div', { class: 'banner banner-warn stack-sm' },
          h('p', null, `Copia${parsed.createdAt ? ` del ${dateEs(parsed.createdAt)}` : ''}: ${s.myRecipes.length} recetas propias, ${parsed.photos.length} fotos, ${s.spend.length} tickets, ${s.collections.length} colecciones.${parsed.dropped > 0 ? ` Se ignoran ${parsed.dropped} fotos no válidas.` : ''}`),
          h('p', null, 'Restaurarla SUSTITUYE todos los datos de este dispositivo.'),
          h('div', { class: 'row' },
            dangerButton('Restaurar esta copia', 'Pulsa otra vez para sustituir tus datos', () => ctx.actions.restoreBackup(parsed)),
            h('button', { type: 'button', class: 'btn', onClick: () => mount(result) }, 'Cancelar'))));
    },
  });
  return h('section', { class: 'card stack-sm' },
    h('h2', null, 'Copia de seguridad'),
    h('p', null, 'Un fichero con todos tus datos (perfil, menú, recetas con fotos, colecciones, lista, gasto, precios y ajustes) para guardarlo donde quieras o pasarlo a otro móvil. No se sube a ningún sitio.'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-primary', onClick: () => ctx.actions.downloadBackup() }, 'Descargar copia'),
      h('button', { type: 'button', class: 'btn', onClick: () => input.click() }, 'Restaurar copia'),
      input),
    result);
}

/** Objetivos diarios por persona: proteína mínima y kcal máximas. */
function goalsCard(ctx) {
  const g = ctx.state.goals;
  const onlyDinner = ctx.state.profile?.meals === 'cena';
  const protein = h('input', { type: 'number', class: 'input-small', min: String(GOAL_LIMITS.protein[0]), max: String(GOAL_LIMITS.protein[1]), value: g.protein ?? '', placeholder: '—', 'aria-label': 'Proteína mínima al día en gramos' });
  const kcal = h('input', { type: 'number', class: 'input-small', min: String(GOAL_LIMITS.kcal[0]), max: String(GOAL_LIMITS.kcal[1]), step: '50', value: g.kcal ?? '', placeholder: '—', 'aria-label': 'Kcal máximas al día' });
  const err = h('p', { class: 'hint hint-warn', role: 'alert' });
  const save = () => {
    const v = validateGoals({ protein: protein.value, kcal: kcal.value });
    if (!v.ok) { err.textContent = v.error; return; }
    ctx.store.dispatch({ type: 'SET_GOALS', goals: v.goals });
    ctx.actions.toast(hasGoals(v.goals) ? 'Objetivos guardados. Se aplican al regenerar la semana.' : 'Objetivos quitados.', true);
  };
  return h('section', { class: 'card stack-sm' },
    h('h2', null, 'Objetivos diarios'),
    h('p', { class: 'muted small' }, `Por persona, contando ${onlyDinner ? 'solo la cena, que es lo que planificas' : 'la comida y la cena'}. El generador intenta cumplirlos sin salirse del presupuesto, y en Semana verás cada día. Déjalo en blanco para no usarlos.`),
    h('div', { class: 'row' },
      h('label', { class: 'inline-field' }, 'Proteína mínima', protein, 'g'),
      h('label', { class: 'inline-field' }, 'Máximo', kcal, 'kcal')),
    err,
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-small btn-primary', onClick: save }, 'Guardar'),
      hasGoals(g) ? h('button', { type: 'button', class: 'btn btn-small', onClick: () => { ctx.store.dispatch({ type: 'SET_GOALS', goals: { protein: null, kcal: null } }); ctx.actions.toast('Objetivos quitados.', true); } }, 'Quitar') : null));
}

export function renderSettings(ctx) {
  return h('section', { class: 'view' },
    h('header', { class: 'view-header' }, h('h1', null, 'Ajustes')),

    appearance(ctx),
    h('section', { class: 'card stack-sm' },
      h('h2', null, 'Perfil'),
      h('p', null, 'Presupuesto, supermercado, zona, comensales, dieta y electrodomésticos.'),
      h('a', { class: 'btn', href: '#/perfil' }, 'Editar perfil')),
    goalsCard(ctx),

    h('section', { class: 'card stack-sm' },
      h('h2', null, 'Precios'),
      pricesInfo(ctx)),

    h('section', { class: 'card stack-sm' },
      h('h2', null, 'Despensa y precios'),
      h('p', null, 'Lo que tienes siempre en casa no se compra. Tus precios (de tickets o a mano) mandan sobre los automáticos.'),
      h('div', { class: 'row' },
        h('a', { class: 'btn', href: '#/compra/despensa' }, 'Mi despensa'),
        h('a', { class: 'btn', href: '#/gasto/precios' }, 'Mis precios'))),

    swapsSection(ctx),

    backupSection(ctx),

    h('section', { class: 'card stack-sm' },
      h('h2', null, 'Privacidad'),
      h('p', null, 'Tus datos se guardan solo en este dispositivo. La app no tiene cuentas, ni servidor, ni analítica, y su política de seguridad le impide conectarse a internet.'),
      dangerButton('Borrar todos mis datos', 'Pulsa otra vez para borrarlo todo', () => ctx.actions.clearAll())),

    h('p', { class: 'muted small' }, `Menú semanal ${APP_VERSION} · código abierto en `,
      h('a', { href: 'https://github.com/Marck497/menu-semanal', rel: 'noopener noreferrer', target: '_blank' }, 'GitHub'),
      '.'));
}
