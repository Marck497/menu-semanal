// Pestaña Recetas: biblioteca con filtros, tarjetas, mis recetas y
// colecciones. Reparte entre las subpantallas según la ruta.

import { h, mount } from '../dom.js';
import { filterRecipes, SORTS } from '../../domain/user-recipes.js';
import { RECIPE_TYPES } from '../../data/recipes.js';
import { getIngredient } from '../../data/ingredients.js';
import { euros } from '../format.js';
import { renderRecipeDetail } from './recipe-detail.js';
import { renderDiscover } from './discover.js';
import { renderEditor, renderImport, startNewRecipe } from './recipe-editor.js';

const SUBTABS = [
  ['', 'Biblioteca'],
  ['descubrir', 'Descubrir'],
  ['mias', 'Mis recetas'],
  ['colecciones', 'Colecciones'],
];

// Filtros de la biblioteca: se recuerdan mientras la app está abierta.
const filters = { q: '', types: [], maxTime: 0, onlyAsian: false, onlyFavorites: false, onlyFits: true, showDiscarded: false, moment: '', sort: 'coste' };

export function subnav(current) {
  return h('nav', { class: 'subnav', 'aria-label': 'Recetas' }, SUBTABS.map(([id, label]) => h('a', {
    href: id ? `#/recetas/${id}` : '#/recetas',
    class: ['chip', current === id && 'chip-on'],
    'aria-current': current === id ? 'page' : null,
  }, label)));
}

export function thumb(ctx, recipe, cls = 'thumb') {
  if (!recipe.photo) return h('div', { class: [cls, 'thumb-empty', `type-${recipe.type}`], 'aria-hidden': 'true' }, RECIPE_TYPES[recipe.type].slice(0, 1));
  const url = ctx.photos.url(recipe.id);
  return url
    ? h('img', { class: cls, src: url, alt: '', loading: 'lazy' })
    : h('div', { class: [cls, 'thumb-empty'], 'aria-hidden': 'true' });
}

export function recipeRow(ctx, row, extra = null) {
  const { recipe, cost, nutrition, fits, favorite } = row;
  return h('li', { class: ['recipe-row', !fits && 'is-unfit'] },
    thumb(ctx, recipe),
    h('a', { class: 'recipe-row-main', href: `#/receta/${recipe.id}` },
      h('span', { class: 'recipe-row-name' }, recipe.name),
      h('span', { class: 'muted small' }, [
        RECIPE_TYPES[recipe.type], `${recipe.time} min`, `${nutrition.kcal} kcal`, `${nutrition.protein} g prot.`, `${euros(cost)}/ración`,
      ].join(' · ')),
      h('span', { class: 'row-tags' },
        recipe.mine ? h('span', { class: 'badge badge-mine' }, recipe.origin === 'importada' ? 'Importada' : 'Tuya') : null,
        !fits ? h('span', { class: 'badge badge-stale' }, 'No encaja con tu perfil') : null,
        row.discarded ? h('span', { class: 'badge badge-estimado' }, 'Descartada') : null)),
    extra ?? h('button', {
      type: 'button',
      class: ['fav', favorite && 'is-on'],
      'aria-pressed': favorite ? 'true' : 'false',
      'aria-label': favorite ? `Quitar ${recipe.name} de favoritas` : `Marcar ${recipe.name} como favorita`,
      onClick: () => ctx.store.dispatch({ type: 'TOGGLE_FAVORITE', id: recipe.id }),
    }, favorite ? '★' : '☆'));
}

function rowsFor(ctx, f, recipes = ctx.recipes) {
  return filterRecipes(recipes, f, {
    profile: ctx.state.profile,
    favorites: new Set(ctx.state.favorites),
    discarded: new Set(ctx.state.discarded),
    priceCtx: ctx.derived.priceCtx,
    getIngredient,
  });
}

function renderLibrary(ctx) {
  const list = h('ul', { class: 'recipe-list' });
  const count = h('p', { class: 'muted small', role: 'status' });

  function refresh() {
    const rows = rowsFor(ctx, filters);
    count.textContent = `${rows.length} ${rows.length === 1 ? 'receta' : 'recetas'}`;
    mount(list, rows.length > 0 ? rows.map((r) => recipeRow(ctx, r)) : h('li', { class: 'muted' }, 'Ninguna receta con estos filtros.'));
  }

  const toggle = (key, label) => h('button', {
    type: 'button',
    class: ['chip', filters[key] && 'chip-on'],
    'aria-pressed': filters[key] ? 'true' : 'false',
    onClick: (ev) => {
      filters[key] = !filters[key];
      ev.currentTarget.classList.toggle('chip-on', filters[key]);
      ev.currentTarget.setAttribute('aria-pressed', String(filters[key]));
      refresh();
    },
  }, label);

  const typeChips = Object.entries(RECIPE_TYPES).map(([id, label]) => h('button', {
    type: 'button',
    class: ['chip', filters.types.includes(id) && 'chip-on'],
    'aria-pressed': filters.types.includes(id) ? 'true' : 'false',
    onClick: (ev) => {
      filters.types = filters.types.includes(id) ? filters.types.filter((t) => t !== id) : [...filters.types, id];
      ev.currentTarget.classList.toggle('chip-on', filters.types.includes(id));
      ev.currentTarget.setAttribute('aria-pressed', String(filters.types.includes(id)));
      refresh();
    },
  }, label));

  const view = h('section', { class: 'view' },
    h('header', { class: 'view-header' }, h('h1', null, 'Recetas')),
    subnav(''),
    h('div', { class: 'card stack-sm filters' },
      h('input', {
        type: 'search',
        value: filters.q,
        placeholder: 'Buscar por nombre o ingrediente',
        'aria-label': 'Buscar recetas',
        maxlength: '60',
        onInput: (ev) => { filters.q = ev.target.value; refresh(); },
      }),
      h('div', { class: 'choices' }, typeChips),
      h('div', { class: 'row' },
        toggle('onlyFits', 'Encajan con mi perfil'),
        toggle('onlyAsian', 'Asiáticas'),
        toggle('onlyFavorites', 'Favoritas'),
        toggle('showDiscarded', 'Ver descartadas')),
      h('div', { class: 'row' },
        h('label', { class: 'inline-field' }, 'Tiempo',
          h('select', { onChange: (ev) => { filters.maxTime = Number(ev.target.value); refresh(); } },
            [[0, 'Cualquiera'], [20, 'Hasta 20 min'], [30, 'Hasta 30 min'], [45, 'Hasta 45 min']].map(([v, l]) => h('option', { value: String(v), selected: filters.maxTime === v }, l)))),
        h('label', { class: 'inline-field' }, 'Para',
          h('select', { onChange: (ev) => { filters.moment = ev.target.value; refresh(); } },
            [['', 'Comida y cena'], ['comida', 'Comida'], ['cena', 'Cena']].map(([v, l]) => h('option', { value: v, selected: filters.moment === v }, l)))),
        h('label', { class: 'inline-field' }, 'Orden',
          h('select', { onChange: (ev) => { filters.sort = ev.target.value; refresh(); } },
            Object.entries(SORTS).map(([v, l]) => h('option', { value: v, selected: filters.sort === v }, l)))))),
    count,
    list);
  refresh();
  return view;
}

function renderMine(ctx) {
  const rows = rowsFor(ctx, { onlyMine: true, showDiscarded: true, sort: 'nombre' });
  return h('section', { class: 'view' },
    h('header', { class: 'view-header' }, h('h1', null, 'Mis recetas')),
    subnav('mias'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-primary', onClick: () => startNewRecipe() }, 'Nueva receta'),
      h('a', { class: 'btn', href: '#/recetas/importar' }, 'Importar pegando texto')),
    rows.length > 0
      ? h('ul', { class: 'recipe-list' }, rows.map((r) => recipeRow(ctx, r)))
      : h('p', { class: 'card muted' }, 'Aún no tienes recetas propias. Crea una, importa una pegando su texto o abre una receta y pulsa "Cambiar" en un ingrediente para hacer tu versión.'),
    h('p', { class: 'muted small' }, 'Tus recetas usan ingredientes del catálogo, así que tienen precio, macros y entran en el generador y en la lista de la compra como las demás.'));
}

function newId() {
  return crypto.randomUUID();
}

function renderCollections(ctx) {
  const name = h('input', { type: 'text', placeholder: 'Nombre (p. ej. Tápers, Rápidas)', 'aria-label': 'Nombre de la colección', maxlength: '40' });
  const add = () => {
    if (!name.value.trim()) return;
    const id = newId();
    ctx.store.dispatch({ type: 'ADD_COLLECTION', id, name: name.value });
  };
  name.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') add(); });
  const { collections } = ctx.state;
  return h('section', { class: 'view' },
    h('header', { class: 'view-header' }, h('h1', null, 'Colecciones')),
    subnav('colecciones'),
    h('div', { class: 'card add-custom' },
      h('h2', { class: 'card-title' }, 'Nueva colección'),
      h('div', { class: 'add-custom-row' }, name, h('button', { type: 'button', class: 'btn', onClick: add }, 'Crear'))),
    collections.length > 0
      ? h('ul', { class: 'recipe-list' }, collections.map((c) => h('li', { class: 'recipe-row' },
        h('a', { class: 'recipe-row-main', href: `#/recetas/coleccion/${c.id}` },
          h('span', { class: 'recipe-row-name' }, c.name),
          h('span', { class: 'muted small' }, `${c.recipeIds.length} ${c.recipeIds.length === 1 ? 'receta' : 'recetas'}`)))))
      : h('p', { class: 'muted' }, 'Agrupa recetas como quieras. Se añaden desde el detalle de cada receta.'));
}

function renderCollection(ctx, id) {
  const c = ctx.state.collections.find((x) => x.id === id);
  if (!c) return notFound('Esa colección no existe.');
  const set = new Set(c.recipeIds);
  const rows = rowsFor(ctx, { showDiscarded: true, sort: 'nombre' }).filter((r) => set.has(r.recipe.id));
  const rename = h('input', { type: 'text', value: c.name, 'aria-label': 'Nombre de la colección', maxlength: '40' });
  return h('section', { class: 'view' },
    h('header', { class: 'view-header' },
      h('a', { href: '#/recetas/colecciones', class: 'back' }, '← Colecciones'),
      h('h1', null, c.name)),
    h('div', { class: 'card add-custom' },
      h('div', { class: 'add-custom-row' },
        rename,
        h('button', { type: 'button', class: 'btn', onClick: () => ctx.store.dispatch({ type: 'RENAME_COLLECTION', id, name: rename.value }) }, 'Renombrar'),
        h('button', {
          type: 'button',
          class: 'btn btn-danger',
          onClick: () => {
            ctx.store.dispatch({ type: 'DELETE_COLLECTION', id });
            location.hash = '#/recetas/colecciones';
            ctx.actions.toast(`Colección "${c.name}" borrada.`, true);
          },
        }, 'Borrar'))),
    rows.length > 0
      ? h('ul', { class: 'recipe-list' }, rows.map((r) => recipeRow(ctx, r, h('button', {
        type: 'button',
        class: 'chip',
        'aria-label': `Quitar ${r.recipe.name} de la colección`,
        onClick: () => ctx.store.dispatch({ type: 'TOGGLE_IN_COLLECTION', id, recipeId: r.recipe.id }),
      }, 'Quitar'))))
      : h('p', { class: 'muted' }, 'Vacía. Abre una receta y pulsa "Colecciones" para añadirla.'));
}

export function notFound(text) {
  return h('section', { class: 'view' },
    h('a', { href: '#/recetas', class: 'back' }, '← Recetas'),
    h('p', { class: 'card' }, text));
}

export function renderRecipes(ctx) {
  const [top, a, b] = ctx.route;
  if (top === 'receta') return a ? renderRecipeDetail(ctx, a) : notFound('Receta no encontrada.');
  switch (a) {
    case undefined: return renderLibrary(ctx);
    case 'descubrir': return renderDiscover(ctx);
    case 'mias': return renderMine(ctx);
    case 'colecciones': return renderCollections(ctx);
    case 'coleccion': return renderCollection(ctx, b);
    case 'nueva': return renderEditor(ctx, null);
    case 'editar': return renderEditor(ctx, b);
    case 'importar': return renderImport(ctx);
    default: return notFound('Página no encontrada.');
  }
}
