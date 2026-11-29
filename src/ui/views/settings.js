// Ajustes: tema, perfil, información de precios, privacidad y borrado.

import { h } from '../dom.js';
import { THEMES } from '../../store/state.js';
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

export function renderSettings(ctx) {
  return h('section', { class: 'view' },
    h('header', { class: 'view-header' }, h('h1', null, 'Ajustes')),

    h('section', { class: 'card stack-sm' },
      h('h2', null, 'Apariencia'),
      h('label', { class: 'row' },
        h('span', null, 'Tema'),
        h('select', {
          'aria-label': 'Tema',
          onChange: (ev) => ctx.store.dispatch({ type: 'SET_THEME', theme: ev.target.value }),
        }, Object.entries(THEMES).map(([v, l]) => h('option', { value: v, selected: v === ctx.state.settings.theme }, l)))),
      h('p', { class: 'muted' }, 'Más opciones de personalización llegan en la fase 4.')),

    h('section', { class: 'card stack-sm' },
      h('h2', null, 'Perfil'),
      h('p', null, 'Presupuesto, supermercado, zona, comensales, dieta y electrodomésticos.'),
      h('a', { class: 'btn', href: '#/perfil' }, 'Editar perfil')),

    h('section', { class: 'card stack-sm' },
      h('h2', null, 'Precios'),
      pricesInfo(ctx)),

    h('section', { class: 'card stack-sm' },
      h('h2', null, 'Privacidad'),
      h('p', null, 'Tus datos se guardan solo en este dispositivo. La app no tiene cuentas, ni servidor, ni analítica, y su política de seguridad le impide conectarse a internet.'),
      dangerButton('Borrar todos mis datos', 'Pulsa otra vez para borrarlo todo', () => ctx.actions.clearAll())),

    h('p', { class: 'muted small' }, `Menú semanal ${APP_VERSION} · código abierto en `,
      h('a', { href: 'https://github.com/Marck497/menu-semanal', rel: 'noopener noreferrer', target: '_blank' }, 'GitHub'),
      '.'));
}
