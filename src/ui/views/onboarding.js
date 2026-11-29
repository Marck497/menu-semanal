// Configuración inicial y edición del perfil.

import { h } from '../dom.js';
import { CHAINS, AISLES } from '../../data/chains.js';
import { ZONES } from '../../data/zones.js';
import { INGREDIENTS } from '../../data/ingredients.js';
import { APPLIANCES, RECIPE_TYPES } from '../../data/recipes.js';
import { DIETS, MEAL_MODES, BUDGET_MODES, PROFILE_LIMITS } from '../../domain/profile.js';
import { parseDecimal } from '../format.js';

const DEFAULTS = {
  budget: 50,
  budgetMode: 'weekly',
  chainId: 'mercadona',
  zoneId: 'mad',
  people: 1,
  meals: 'cena',
  diet: 'omnivora',
  glutenFree: false,
  appliances: ['placa', 'horno', 'microondas'],
  avoid: [],
  preferredTypes: [],
  saveFirst: false,
};

function radioGroup(name, options, selected) {
  return h('div', { class: 'choices', role: 'radiogroup' },
    Object.entries(options).map(([value, label]) =>
      h('label', { class: 'choice' },
        h('input', { type: 'radio', name, value, checked: value === selected, required: true }),
        h('span', null, label))));
}

function checkGroup(name, options, selected) {
  const set = new Set(selected);
  return h('div', { class: 'choices' },
    Object.entries(options).map(([value, label]) =>
      h('label', { class: 'choice' },
        h('input', { type: 'checkbox', name, value, checked: set.has(value) }),
        h('span', null, label))));
}

function field(title, hint, ...control) {
  return h('fieldset', { class: 'field' },
    h('legend', null, title),
    hint ? h('p', { class: 'hint' }, hint) : null,
    ...control);
}

export function renderOnboarding(ctx) {
  const current = ctx.state.profile ?? DEFAULTS;
  const isFirstTime = !ctx.state.profile;
  const errorBox = h('div', { class: 'errors', role: 'alert', 'aria-live': 'polite' });

  const byAisle = new Map();
  for (const ing of INGREDIENTS) {
    if (!byAisle.has(ing.aisle)) byAisle.set(ing.aisle, []);
    byAisle.get(ing.aisle).push(ing);
  }
  const avoidSet = new Set(current.avoid);

  const form = h('form', {
    class: 'stack',
    novalidate: true,
    onSubmit: (ev) => {
      ev.preventDefault();
      const fd = new FormData(form);
      const input = {
        budget: parseDecimal(fd.get('budget')),
        budgetMode: fd.get('budgetMode'),
        chainId: fd.get('chainId'),
        zoneId: fd.get('zoneId'),
        people: Number(fd.get('people')),
        meals: fd.get('meals'),
        diet: fd.get('diet'),
        glutenFree: fd.get('glutenFree') === 'on',
        appliances: fd.getAll('appliances'),
        avoid: fd.getAll('avoid'),
        preferredTypes: fd.getAll('preferredTypes'),
        saveFirst: fd.get('saveFirst') === 'on',
      };
      const result = ctx.actions.saveProfile(input);
      if (!result.ok) {
        errorBox.replaceChildren(h('ul', null, result.errors.map((e) => h('li', null, e))));
        errorBox.scrollIntoView({ block: 'center' });
      }
    },
  },
  field('Presupuesto de comida', 'Lo que quieres gastarte. Si lo pones mensual, se reparte por semanas (× 12 / 52).',
    h('div', { class: 'row' },
      h('input', {
        type: 'text', name: 'budget', inputmode: 'decimal', autocomplete: 'off',
        value: String(current.budget).replace('.', ','), 'aria-label': 'Presupuesto en euros', class: 'input-money',
      }),
      h('span', null, '€'),
      h('select', { name: 'budgetMode', 'aria-label': 'Periodo del presupuesto' },
        Object.entries(BUDGET_MODES).map(([v, l]) => h('option', { value: v, selected: v === current.budgetMode }, l))))),
  field('Supermercado', 'Los precios se calculan para esta cadena.', radioGroup('chainId', Object.fromEntries(CHAINS.map((c) => [c.id, c.name])), current.chainId)),
  field('Zona', 'Algunas cadenas cambian los precios según la zona.', radioGroup('zoneId', Object.fromEntries(ZONES.map((z) => [z.id, z.name])), current.zoneId)),
  field('Comensales', null,
    h('input', {
      type: 'number', name: 'people', min: PROFILE_LIMITS.minPeople, max: PROFILE_LIMITS.maxPeople, step: 1,
      value: String(current.people), inputmode: 'numeric', 'aria-label': 'Número de comensales', class: 'input-small',
    })),
  field('Qué quieres planificar', null, radioGroup('meals', MEAL_MODES, current.meals)),
  field('Dieta', null,
    h('select', { name: 'diet', 'aria-label': 'Tipo de dieta' },
      Object.entries(DIETS).map(([v, d]) => h('option', { value: v, selected: v === current.diet }, d.label))),
    h('label', { class: 'choice' }, h('input', { type: 'checkbox', name: 'glutenFree', checked: current.glutenFree }), h('span', null, 'Sin gluten'))),
  field('Electrodomésticos que tienes', 'Solo se proponen recetas que puedas hacer.', checkGroup('appliances', APPLIANCES, current.appliances)),
  field('Tipos de plato que prefieres', 'Tendrán un poco más de peso al generar el menú.', checkGroup('preferredTypes', RECIPE_TYPES, current.preferredTypes)),
  field('Alimentos que no comes', null,
    h('details', { class: 'avoid' },
      h('summary', null, `Elegir alimentos (${avoidSet.size} marcados)`),
      [...byAisle.entries()].map(([aisle, list]) => h('div', { class: 'avoid-group' },
        h('h4', null, AISLES[aisle]),
        h('div', { class: 'choices' }, list.map((ing) =>
          h('label', { class: 'choice' },
            h('input', { type: 'checkbox', name: 'avoid', value: ing.id, checked: avoidSet.has(ing.id) }),
            h('span', null, ing.name)))))))),
  field('Ahorro', null,
    h('label', { class: 'choice' },
      h('input', { type: 'checkbox', name: 'saveFirst', checked: current.saveFirst }),
      h('span', null, 'Priorizar ahorro: entre los menús que caben, elegir el más barato'))),
  errorBox,
  h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, isFirstTime ? 'Crear mi menú' : 'Guardar y regenerar menú'));

  return h('section', { class: 'view' },
    h('header', { class: 'view-header' },
      h('h1', null, isFirstTime ? 'Vamos a configurar tu menú' : 'Tu perfil'),
      isFirstTime ? h('p', { class: 'lead' }, 'Todo se guarda solo en este dispositivo. No hay cuentas ni se envía nada a ningún sitio.') : null),
    form);
}
