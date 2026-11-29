// Editor de recetas propias e importación pegando texto.
//
// El formulario se construye una vez y se lee al guardar (no se repinta en
// cada tecla). El borrador vive en memoria hasta que se guarda o se cancela.

import { h, mount } from '../dom.js';
import { validateRecipe, RECIPE_LIMITS } from '../../domain/user-recipes.js';
import { parseRecipeText, IMPORT_MAX_CHARS } from '../../domain/recipe-import.js';
import { RECIPE_TYPES, APPLIANCES } from '../../data/recipes.js';
import { INGREDIENTS, getIngredient } from '../../data/ingredients.js';
import { AISLES } from '../../data/chains.js';
import { processPhoto } from '../photo.js';
import { notFound } from './recipes.js';

import { MOMENTS, isMoment, momentOf } from '../../domain/moments.js';
const CATALOG = Object.freeze({ getIngredient, applianceIds: Object.keys(APPLIANCES), typeIds: Object.keys(RECIPE_TYPES) });
const UNIT_LABEL = { g: 'g', ml: 'ml', ud: 'ud' };

// Borrador en edición: { id, name, type, time, servings, needs, ingredients:
// [{ line, ingId, qty, guess }], steps: string[], origin, moment, replaces?,
// ignored? }
let draft = null;
// Foto: undefined = no tocar; Blob = nueva; null = quitar.
let photoChange;
let photoPreviewUrl = null;
let importText = '';

function newRecipeId() {
  return `u-${crypto.randomUUID()}`;
}

function setPreview(blob) {
  if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
  photoPreviewUrl = blob ? URL.createObjectURL(blob) : null;
}

/** Empieza una receta en blanco. */
export function startNewRecipe() {
  draft = {
    id: newRecipeId(), name: '', type: 'verdura', time: 30, servings: 2, needs: [['placa']],
    ingredients: [{ line: '', ingId: null, qty: null, guess: false }], steps: [], origin: 'mine', moment: 'ambos',
  };
  photoChange = undefined;
  setPreview(null);
  location.hash = '#/recetas/nueva';
}

/**
 * Abre el editor con un borrador (p. ej. de una importación o de un cambio de
 * ingrediente) o con una receta existente.
 * @param {object|null} d
 * @param {object} [recipe]      receta a editar (o a copiar con copy: true)
 * @param {{copy?: boolean, moment?: string}} [o]  moment: momento efectivo (con
 *   la elección del usuario), si la receta pasada no lo lleva aplicado
 */
export function editDraft(d, recipe = null, { copy = false, moment = null } = {}) {
  photoChange = undefined;
  setPreview(null);
  if (d) {
    draft = { id: newRecipeId(), needs: [['placa']], moment: 'ambos', ...d };
    location.hash = '#/recetas/nueva';
    return;
  }
  draft = {
    id: copy ? newRecipeId() : recipe.id,
    name: copy ? `${recipe.name} (mi versión)`.slice(0, RECIPE_LIMITS.name) : recipe.name,
    type: recipe.type,
    time: recipe.time,
    servings: 1,
    needs: recipe.needs.map((g) => [...g]),
    ingredients: recipe.ingredients.map((i) => ({ line: '', ingId: i.id, qty: i.qty, guess: false })),
    steps: [...recipe.steps],
    origin: copy ? 'mine' : recipe.origin,
    moment: isMoment(moment) ? moment : momentOf(recipe),
    photo: copy ? false : recipe.photo,
    replaces: copy ? recipe.id : undefined,
  };
  location.hash = copy ? '#/recetas/nueva' : `#/recetas/editar/${recipe.id}`;
}

function ingredientSelect(selected) {
  const groups = new Map();
  for (const ing of INGREDIENTS) {
    if (!groups.has(ing.aisle)) groups.set(ing.aisle, []);
    groups.get(ing.aisle).push(ing);
  }
  return h('select', { class: 'ing-select', 'aria-label': 'Ingrediente' },
    h('option', { value: '', selected: !selected }, 'Elige ingrediente…'),
    [...groups].map(([aisle, list]) => h('optgroup', { label: AISLES[aisle] },
      list.map((ing) => h('option', { value: ing.id, selected: ing.id === selected }, ing.name)))));
}

// Datos de cada fila que no están en el formulario (línea original importada).
const rowMeta = new WeakMap();

function ingredientRow(it) {
  const select = ingredientSelect(it.ingId);
  const unit = h('span', { class: 'unit' }, it.ingId ? UNIT_LABEL[getIngredient(it.ingId).unit] : '');
  select.addEventListener('change', () => {
    const ing = getIngredient(select.value);
    unit.textContent = ing ? UNIT_LABEL[ing.unit] : '';
  });
  const qty = h('input', {
    type: 'number', class: 'qty', min: '0', step: 'any', inputmode: 'decimal', 'aria-label': 'Cantidad',
    value: it.qty !== null && it.qty !== undefined ? String(it.qty) : '',
  });
  const row = h('li', { class: 'ing-edit' },
    h('div', { class: 'ing-edit-row' },
      select, qty, unit,
      h('button', { type: 'button', class: 'chip', 'aria-label': 'Quitar ingrediente', onClick: () => row.remove() }, 'Quitar')),
    it.line && !it.ingId ? h('p', { class: 'hint hint-warn' }, `No reconocido: «${it.line}». Elige el ingrediente más parecido o quítalo.`) : null,
    it.line && it.ingId && it.guess ? h('p', { class: 'hint hint-warn' }, `Revisa la cantidad: «${it.line}».`) : null,
    it.line && it.ingId && !it.guess ? h('p', { class: 'hint' }, `«${it.line}»`) : null);
  rowMeta.set(row, it);
  return row;
}

function needsEditor() {
  const list = h('ul', { class: 'needs-list' });
  const render = () => mount(list, draft.needs.map((g, i) => h('li', { class: 'row' },
    h('span', null, g.map((a) => APPLIANCES[a]).join(' o ')),
    h('button', { type: 'button', class: 'chip', 'aria-label': 'Quitar', onClick: () => { draft.needs.splice(i, 1); render(); } }, 'Quitar'))));
  const select = h('select', { 'aria-label': 'Electrodoméstico' }, Object.entries(APPLIANCES).map(([id, name]) => h('option', { value: id }, name)));
  render();
  return h('fieldset', { class: 'field' },
    h('legend', null, 'Qué hace falta para cocinarla'),
    list,
    h('div', { class: 'row' }, select,
      h('button', {
        type: 'button',
        class: 'btn btn-small',
        onClick: () => {
          if (draft.needs.length >= 5 || draft.needs.some((g) => g.includes(select.value))) return;
          draft.needs.push([select.value]);
          render();
        },
      }, 'Añadir')),
    h('p', { class: 'hint' }, 'Si tu perfil no tiene alguno de estos, el generador no la propondrá.'));
}

function photoEditor(ctx) {
  const box = h('div', { class: 'photo-edit' });
  const status = h('p', { class: 'hint', role: 'status' });
  const input = h('input', {
    type: 'file',
    accept: 'image/jpeg,image/png,image/webp',
    class: 'visually-hidden',
    tabindex: '-1',
    'aria-hidden': 'true',
    onChange: async (ev) => {
      const file = ev.target.files?.[0];
      ev.target.value = '';
      status.textContent = 'Procesando foto…';
      const r = await processPhoto(file);
      if (!r.ok) { status.textContent = r.error; return; }
      photoChange = r.blob;
      setPreview(r.blob);
      status.textContent = 'Foto lista (sin datos de ubicación ni de cámara).';
      render();
    },
  });
  const render = () => {
    const current = photoChange === undefined && draft.photo ? ctx.photos.url(draft.id) : photoPreviewUrl;
    const has = photoChange instanceof Blob || (photoChange === undefined && draft.photo);
    mount(box,
      current ? h('img', { class: 'hero', src: current, alt: 'Foto de la receta' }) : null,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn btn-small', onClick: () => input.click() }, has ? 'Cambiar foto' : 'Añadir foto'),
        has ? h('button', { type: 'button', class: 'btn btn-small', onClick: () => { photoChange = null; setPreview(null); render(); } }, 'Quitar foto') : null),
      input, status);
  };
  render();
  return h('fieldset', { class: 'field' }, h('legend', null, 'Foto (opcional)'), box,
    h('p', { class: 'hint' }, 'Se guarda solo en este dispositivo, reducida y sin metadatos.'));
}

export function renderEditor(ctx, editId) {
  if (editId) {
    const recipe = ctx.getRecipe(editId);
    if (!recipe || !recipe.mine) return notFound('Solo puedes editar tus recetas.');
    if (!draft || draft.id !== editId) editDraft(null, recipe);
  } else if (!draft) {
    startNewRecipe();
  }
  const d = draft;
  const errors = h('div', { class: 'errors', role: 'alert' });
  const name = h('input', { type: 'text', value: d.name, maxlength: String(RECIPE_LIMITS.name), 'aria-label': 'Nombre', required: true });
  const type = h('select', { 'aria-label': 'Tipo de plato' }, Object.entries(RECIPE_TYPES).map(([id, l]) => h('option', { value: id, selected: id === d.type }, l)));
  const moment = h('select', { 'aria-label': 'Mejor para' }, Object.entries(MOMENTS).map(([id, l]) => h('option', { value: id, selected: id === d.moment }, l)));
  const time = h('input', { type: 'number', class: 'input-small', min: '1', max: String(RECIPE_LIMITS.maxTime), value: String(d.time), 'aria-label': 'Minutos' });
  const servings = h('input', { type: 'number', class: 'input-small', min: '1', max: String(RECIPE_LIMITS.maxServings), value: String(d.servings), 'aria-label': 'Raciones' });
  const ingList = h('ul', { class: 'ing-edit-list' }, d.ingredients.map(ingredientRow));
  const steps = h('textarea', { rows: '8', 'aria-label': 'Pasos, uno por línea', value: d.steps.join('\n'), maxlength: String(RECIPE_LIMITS.steps * (RECIPE_LIMITS.step + 1)) });

  function collect() {
    const rows = [...ingList.querySelectorAll('.ing-edit')];
    return {
      ...d,
      name: name.value,
      type: type.value,
      moment: moment.value,
      time: Number(time.value),
      servings: Number(servings.value),
      ingredients: rows.map((r) => ({ id: r.querySelector('select').value, qty: Number(String(r.querySelector('input').value).replace(',', '.')) })),
      steps: steps.value,
      photo: photoChange instanceof Blob || (photoChange === undefined && d.photo === true),
    };
  }

  // Si algo obliga a repintar (p. ej. termina de cargar una foto), el
  // formulario se reconstruye desde el borrador: lo mantenemos al día.
  function syncDraft() {
    const rows = [...ingList.querySelectorAll('.ing-edit')];
    Object.assign(d, {
      name: name.value,
      type: type.value,
      moment: moment.value,
      time: Number(time.value),
      servings: Number(servings.value),
      steps: steps.value.split('\n'),
      ingredients: rows.map((r) => {
        const meta = rowMeta.get(r) ?? {};
        const ingId = r.querySelector('select').value || null;
        const q = Number(String(r.querySelector('input').value).replace(',', '.'));
        return { line: meta.line ?? '', ingId, qty: Number.isFinite(q) && r.querySelector('input').value !== '' ? q : null, guess: ingId === meta.ingId ? meta.guess : false };
      }),
    });
  }

  async function save() {
    const input = collect();
    // Filas importadas sin ingrediente: mensaje con su texto original.
    const unresolved = [...ingList.querySelectorAll('.ing-edit')]
      .filter((r) => !r.querySelector('select').value)
      .map((r) => rowMeta.get(r)?.line)
      .filter(Boolean);
    if (unresolved.length > 0) {
      mount(errors, h('ul', null, unresolved.map((l) => h('li', null, `«${l}»: elige el ingrediente más parecido o quítalo.`))));
      errors.scrollIntoView({ block: 'center' });
      return;
    }
    const v = validateRecipe(input, CATALOG);
    if (!v.ok) {
      mount(errors, h('ul', null, v.errors.map((e) => h('li', null, e))));
      errors.scrollIntoView({ block: 'center' });
      return;
    }
    try {
      if (photoChange instanceof Blob) await ctx.photos.save(v.recipe.id, photoChange);
      else if (photoChange === null) await ctx.photos.remove(v.recipe.id);
    } catch {
      mount(errors, h('ul', null, h('li', null, 'No se ha podido guardar la foto. La receta se guarda sin ella.')));
    }
    const replaces = d.replaces;
    const chosenMoment = input.moment;
    draft = null;
    photoChange = undefined;
    setPreview(null);
    ctx.store.dispatch({ type: 'SAVE_RECIPE', recipe: v.recipe, moment: chosenMoment });
    let msg = 'Receta guardada.';
    if (replaces && Object.values(ctx.store.getState().plan.slots).some((s) => s?.recipeId === replaces)) {
      ctx.store.dispatch({ type: 'REPLACE_IN_PLAN', from: replaces, to: v.recipe.id });
      msg = 'Receta guardada y cambiada en tu semana.';
    }
    location.hash = `#/receta/${v.recipe.id}`;
    ctx.actions.toast(msg, true);
  }

  function cancel() {
    const id = d.id;
    draft = null;
    photoChange = undefined;
    setPreview(null);
    location.hash = ctx.getRecipe(id) ? `#/receta/${id}` : '#/recetas/mias';
  }

  return h('section', { class: 'view', onInput: syncDraft, onChange: syncDraft, onClick: (ev) => { if (ev.target.closest?.('.ing-edit .chip')) queueMicrotask(syncDraft); } },
    h('a', { href: '#/recetas/mias', class: 'back', onClick: () => { draft = null; } }, '\u2190 Mis recetas'),
    h('header', { class: 'view-header' }, h('h1', null, editId ? 'Editar receta' : 'Nueva receta')),
    d.replaces ? h('p', { class: 'banner banner-info' }, 'Es tu versión de una receta: la original no cambia. Si la original está en tu semana, se cambiará por esta al guardar.') : null,
    d.ignored?.length ? h('p', { class: 'banner banner-info' }, `No se compran y se han quitado: ${d.ignored.join(', ')}.`) : null,
    d.origin === 'importada' && d.servingsGuessed ? h('p', { class: 'banner banner-warn' }, 'No he encontrado para cuántas raciones es: pongo 2. Cámbialo si no es así.') : null,
    errors,
    h('div', { class: 'card stack' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nombre'), name),
      h('div', { class: 'row' },
        h('label', { class: 'inline-field' }, 'Tipo', type),
        h('label', { class: 'inline-field' }, 'Mejor para', moment),
        h('label', { class: 'inline-field' }, 'Minutos', time),
        h('label', { class: 'inline-field' }, 'Raciones', servings)),
      h('fieldset', { class: 'field' },
        h('legend', null, 'Ingredientes'),
        h('p', { class: 'hint' }, 'Cantidades para las raciones de arriba, en la unidad que se indica (g, ml o unidades). Se guardan por ración.'),
        ingList,
        h('button', {
          type: 'button',
          class: 'btn btn-small',
          onClick: () => {
            if (ingList.children.length >= RECIPE_LIMITS.ingredients) return;
            const row = ingredientRow({ line: '', ingId: null, qty: null, guess: false });
            ingList.appendChild(row);
            row.querySelector('select').focus();
          },
        }, 'Añadir ingrediente')),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Preparación (un paso por línea)'), steps),
      needsEditor(),
      photoEditor(ctx)),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-primary', onClick: save }, 'Guardar'),
      h('button', { type: 'button', class: 'btn', onClick: cancel }, 'Cancelar')));
}

export function renderImport(ctx) {
  const status = h('div', { class: 'errors', role: 'alert' });
  const text = h('textarea', {
    rows: '14',
    value: importText,
    maxlength: String(IMPORT_MAX_CHARS),
    'aria-label': 'Texto de la receta',
    placeholder: 'Pollo al curry\nPara 4 personas · 35 minutos\n\nIngredientes:\n- 600 g de pechuga de pollo\n- 1 cebolla\n…\n\nPreparación:\n1. Corta el pollo…',
    onInput: (ev) => { importText = ev.target.value; },
  });
  function analyze() {
    const r = parseRecipeText(text.value, { ingredients: INGREDIENTS, getIngredient });
    if (!r.ok) {
      mount(status, h('p', null, r.error));
      return;
    }
    importText = '';
    editDraft(r.draft);
  }
  return h('section', { class: 'view' },
    h('a', { href: '#/recetas/mias', class: 'back' }, '\u2190 Mis recetas'),
    h('header', { class: 'view-header' },
      h('h1', null, 'Importar receta'),
      h('p', { class: 'lead' }, 'Copia el texto de una receta (de una web, un mensaje o tus notas) y pégalo aquí. La app no se conecta a ningún sitio: solo lee lo que pegas.')),
    status,
    h('div', { class: 'card stack-sm' },
      text,
      h('p', { class: 'hint' }, 'Funciona mejor con un título en la primera línea, "Ingredientes" y "Preparación". Después podrás revisar y corregir todo antes de guardar.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn btn-primary', onClick: analyze }, 'Analizar'),
        h('button', { type: 'button', class: 'btn', onClick: () => { importText = ''; text.value = ''; } }, 'Vaciar'))));
}
