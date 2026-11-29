// Escanear un ticket: foto → OCR en el dispositivo → revisión → guardar.
//
// Lo que sale del OCR es texto no fiable: pasa por parseReceipt (límites,
// rangos, limpieza) y se pinta siempre con h(), que lo inserta como texto.
// Nada se guarda hasta que el usuario revisa y pulsa Guardar.

import { h, mount } from '../dom.js';
import { parseReceipt, matchIngredient, priceFromLine } from '../../domain/receipt.js';
import { validateOffer, offerLabel } from '../../domain/offers.js';
import { addDays } from '../../domain/spend.js';
import { CHAINS, CHAIN_IDS } from '../../data/chains.js';
import { INGREDIENTS, getIngredient } from '../../data/ingredients.js';
import { euros, parseDecimal } from '../format.js';
import { ocrSupported, prepareImage, recognize } from '../ocr.js';

// Estado de la pantalla (solo en memoria; se pierde al salir de la app).
let scan = { phase: 'idle' };
const SORTED = [...INGREDIENTS].sort((a, b) => a.name.localeCompare(b.name, 'es'));

function reset() {
  scan.job?.cancel();
  scan = { phase: 'idle' };
}

async function start(ctx, file) {
  reset();
  scan = { phase: 'reading', stage: 'load', value: 0 };
  ctx.rerender();
  try {
    const image = await prepareImage(file);
    const job = recognize(image, (stage, value) => {
      scan.stage = stage;
      scan.value = value;
      const bar = document.getElementById('ocr-progress');
      const label = document.getElementById('ocr-stage');
      if (bar) bar.value = value;
      if (label) label.textContent = stageText(stage, value);
    });
    scan.job = job;
    const { text, confidence } = await job.promise;
    buildReview(ctx, text, confidence);
  } catch (err) {
    if (err?.message === 'cancelado') return;
    scan = { phase: 'error', error: err?.message ?? 'No se ha podido leer el ticket.' };
  }
  ctx.rerender();
}

function stageText(stage, value) {
  return stage === 'load'
    ? 'Preparando el lector de tickets (la primera vez descarga unos 5 MB de esta misma web)…'
    : `Leyendo el ticket… ${Math.round(value * 100)} %`;
}

function buildReview(ctx, text, confidence) {
  const parsed = parseReceipt(text, { today: ctx.today });
  const chainId = parsed.chainId ?? ctx.state.profile.chainId;
  const lines = parsed.items.map((it) => {
    const { ingId } = matchIngredient(it.name, INGREDIENTS);
    const lp = linePrice(ctx, it, ingId, chainId);
    return { item: it, ingId, save: lp.convertible, saveOffer: it.offer !== null && ingId !== null, ...lp };
  });
  scan = {
    phase: 'review',
    confidence,
    text: parsed.text,
    lineSum: parsed.lineSum,
    chainId,
    chainFound: parsed.chainId !== null,
    date: parsed.date ?? ctx.today,
    total: parsed.total,
    offerUntil: addDays(ctx.today, 6),
    lines,
  };
}

function linePrice(ctx, item, ingId, chainId) {
  const ing = ingId ? getIngredient(ingId) : null;
  if (!ing) return { price: item.unitPrice, packQty: null, convertible: false };
  // Tamaño de paquete: el tuyo de esa cadena si ya lo tienes; si no, el de
  // referencia del catálogo (no el de otra cadena).
  const current = ctx.state.overrides[chainId]?.[ing.id]?.packQty ?? ing.pack;
  const p = priceFromLine(item, ing, current);
  return { price: p?.price ?? null, packQty: p?.packQty ?? current, convertible: p !== null };
}

function save(ctx, errors) {
  const s = scan;
  const amount = s.totalInput ?? s.total;
  const id = crypto.randomUUID();
  const before = ctx.store.getState().spend;
  ctx.store.dispatch({ type: 'ADD_SPEND', today: ctx.today, entry: { id, date: s.date, amount, chainId: s.chainId, note: 'Ticket escaneado' } });
  if (ctx.store.getState().spend === before) {
    mount(errors, h('p', null, 'Revisa la fecha, el supermercado y el total del ticket.'));
    return;
  }
  const items = [];
  const offers = [];
  for (const l of s.lines) {
    if (!l.save || !l.ingId) continue;
    const price = Number(l.price);
    const packQty = Number(l.packQty);
    if (price > 0 && price <= 500 && packQty > 0 && packQty <= 100_000) {
      items.push({ chainId: s.chainId, ingId: l.ingId, price, packQty, at: s.date, via: 'ticket' });
    }
    if (l.saveOffer && l.item.offer) {
      const offer = { id: crypto.randomUUID(), chainId: s.chainId, ingId: l.ingId, kind: l.item.offer.kind, until: s.offerUntil, ...l.item.offer };
      if (validateOffer(offer, { chainIds: CHAIN_IDS, ingredientIds: new Set(INGREDIENTS.map((i) => i.id)), today: ctx.today }).ok) offers.push(offer);
    }
  }
  if (items.length > 0) ctx.store.dispatch({ type: 'SET_OVERRIDES', items });
  for (const offer of offers) ctx.store.dispatch({ type: 'ADD_OFFER', offer });
  const parts = ['Ticket guardado'];
  if (items.length > 0) parts.push(`${items.length} ${items.length === 1 ? 'precio actualizado' : 'precios actualizados'}`);
  if (offers.length > 0) parts.push(`${offers.length} ${offers.length === 1 ? 'oferta' : 'ofertas'}`);
  reset();
  ctx.actions.toast(`${parts.join(', ')}.`, true);
  location.hash = '#/gasto';
}

/** 3.6 → '3,60' para los campos de importe. */
function money(v) {
  return Number.isFinite(v) && v > 0 ? v.toFixed(2).replace('.', ',') : '';
}

function lineRow(ctx, l) {
  const ing = l.ingId ? getIngredient(l.ingId) : null;
  const priceInput = h('input', {
    type: 'text', inputmode: 'decimal', class: 'input-money', value: money(l.price),
    'aria-label': `Precio del paquete de ${l.item.name}`,
    onInput: (ev) => { l.price = parseDecimal(ev.target.value); },
  });
  const packInput = h('input', {
    type: 'text', inputmode: 'decimal', class: 'input-small', value: l.packQty ? String(l.packQty).replace('.', ',') : '',
    'aria-label': 'Tamaño del paquete',
    onInput: (ev) => { l.packQty = parseDecimal(ev.target.value); },
  });
  const select = h('select', {
    'aria-label': `Ingrediente para ${l.item.name}`,
    onChange: (ev) => {
      l.ingId = ev.target.value || null;
      Object.assign(l, linePrice(ctx, l.item, l.ingId, scan.chainId));
      l.save = l.convertible;
      l.saveOffer = l.item.offer !== null && l.ingId !== null;
      ctx.rerender();
    },
  },
  h('option', { value: '', selected: !l.ingId }, 'No está en mi lista (no guardar precio)'),
  SORTED.map((i) => h('option', { value: i.id, selected: i.id === l.ingId }, i.name)));
  const details = [l.item.qty > 1 ? `${l.item.qty} × ${euros(l.item.unitPrice)} = ${euros(l.item.amount)}` : euros(l.item.amount)];
  if (l.item.weightKg) details.push(`${String(l.item.weightKg).replace('.', ',')} kg a ${euros(l.item.perKg)}/kg`);
  if (l.item.discount > 0) details.push(`descuento ${euros(l.item.discount)}`);
  return h('li', { class: 'scan-line stack-sm' },
    h('div', { class: 'row-between' },
      h('strong', null, l.item.name),
      h('span', { class: 'muted' }, details.join(' · '))),
    select,
    ing && l.item.weightKg && ing.unit !== 'g' ? h('p', { class: 'hint' }, `En la app ${ing.name.toLowerCase()} va por unidades: si quieres guardar el precio, pon lo que cuesta un paquete de ${ing.pack} ${ing.unit}.`) : null,
    ing ? h('div', { class: 'row' },
      h('label', { class: 'inline-field' }, h('input', { type: 'checkbox', checked: l.save, onChange: (ev) => { l.save = ev.target.checked; } }), 'Guardar precio'),
      h('label', { class: 'inline-field' }, priceInput, '€'),
      h('label', { class: 'inline-field' }, 'por', packInput, ing.unit)) : null,
    ing && l.item.offer ? h('label', { class: 'inline-field' },
      h('input', { type: 'checkbox', checked: l.saveOffer, onChange: (ev) => { l.saveOffer = ev.target.checked; } }),
      `Guardar oferta: ${offerLabel({ ...l.item.offer }, euros)}`) : null);
}

function renderReview(ctx) {
  const s = scan;
  const errors = h('div', { class: 'errors', role: 'alert' });
  const date = h('input', { type: 'date', value: s.date, max: ctx.today, 'aria-label': 'Fecha', onChange: (ev) => { s.date = ev.target.value; } });
  const total = h('input', {
    type: 'text', inputmode: 'decimal', class: 'input-money', value: money(s.totalInput ?? s.total), placeholder: '0,00', 'aria-label': 'Total del ticket',
    onInput: (ev) => { s.totalInput = parseDecimal(ev.target.value); },
  });
  const chain = h('select', { 'aria-label': 'Supermercado', onChange: (ev) => { s.chainId = ev.target.value; } },
    CHAINS.map((c) => h('option', { value: c.id, selected: c.id === s.chainId }, c.name)));
  const mismatch = s.total && s.lineSum > 0 && Math.abs(s.total - s.lineSum) > 0.05;
  const withOffers = s.lines.some((l) => l.item.offer);
  return h('section', { class: 'view' },
    h('header', { class: 'view-header' }, h('h1', null, 'Revisar ticket'),
      h('p', { class: 'lead' }, 'Comprueba lo leído antes de guardar. Puedes cambiar cualquier dato.')),
    s.confidence < 60 ? h('p', { class: 'banner banner-warn' }, 'La foto se ha leído con dificultad: revisa bien los importes o prueba con otra foto más recta y con más luz.') : null,
    h('section', { class: 'card stack-sm', 'aria-label': 'Datos del ticket' },
      errors,
      h('div', { class: 'row' },
        h('label', { class: 'inline-field' }, 'Fecha', date),
        h('label', { class: 'inline-field' }, 'Total', total, '€')),
      h('div', { class: 'row' }, chain, s.chainFound ? null : h('span', { class: 'hint hint-warn' }, 'No he reconocido el supermercado: elígelo.')),
      mismatch ? h('p', { class: 'hint hint-warn' }, `La suma de las líneas leídas (${euros(s.lineSum)}) no cuadra con el total (${euros(s.total)}): puede faltar alguna línea.`) : null,
      withOffers ? h('label', { class: 'inline-field' }, 'Las ofertas duran hasta el',
        h('input', { type: 'date', value: s.offerUntil, min: ctx.today, 'aria-label': 'Fin de las ofertas', onChange: (ev) => { s.offerUntil = ev.target.value; } })) : null),
    h('section', { class: 'card stack-sm', 'aria-label': 'Productos' },
      h('h2', { class: 'card-title' }, `Productos leídos (${s.lines.length})`),
      s.lines.length === 0
        ? h('p', { class: 'muted' }, 'No he encontrado líneas de producto. Puedes guardar solo el total o probar con otra foto.')
        : h('ul', { class: 'lines' }, s.lines.map((l) => lineRow(ctx, l))),
      h('p', { class: 'hint' }, 'El precio se guarda como "tuyo" para esa cadena y manda sobre los automáticos. Para lo que va a peso se guarda lo que pagaste por lo que pesaste.')),
    h('details', { class: 'explain card' },
      h('summary', null, 'Texto leído'),
      h('pre', { class: 'ocr-text' }, s.text || '(vacío)')),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn btn-primary', onClick: () => save(ctx, errors) }, 'Guardar'),
      h('button', { type: 'button', class: 'btn', onClick: () => { reset(); ctx.rerender(); } }, 'Otra foto'),
      h('a', { href: '#/gasto', class: 'btn', onClick: reset }, 'Cancelar')));
}

function fileButton(ctx, label, capture, primary) {
  const input = h('input', {
    type: 'file', accept: 'image/*', class: 'visually-hidden', capture: capture ? 'environment' : null, 'aria-label': label,
    onChange: (ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; if (f) start(ctx, f); },
  });
  return h('label', { class: ['btn', primary && 'btn-primary'] }, label, input);
}

function renderStart(ctx) {
  const supported = ocrSupported();
  return h('section', { class: 'view' },
    h('header', { class: 'view-header' }, h('h1', null, 'Escanear ticket'),
      h('p', { class: 'lead' }, 'Haz una foto al ticket y la app lee los productos y los precios.')),
    scan.phase === 'error' ? h('p', { class: 'banner banner-warn', role: 'alert' }, scan.error) : null,
    h('section', { class: 'card stack-sm' },
      supported
        ? h('div', { class: 'row' }, fileButton(ctx, 'Hacer foto', true, true), fileButton(ctx, 'Elegir foto', false, false))
        : h('p', { class: 'banner banner-warn' }, 'Este navegador no puede leer tickets. Prueba con Chrome, Edge, Firefox o Safari actualizados.'),
      h('ul', { class: 'hint scan-tips' },
        h('li', null, 'Ticket estirado, sobre una mesa y con buena luz.'),
        h('li', null, 'Que el ticket ocupe toda la foto. Si es muy largo, haz la foto de la parte de los productos.')),
      h('p', { class: 'hint' }, 'Privado: la foto se lee en tu móvil, no se envía a ningún sitio y no se guarda. La primera vez se descarga el lector (unos 5 MB) desde esta misma web y queda guardado para usarlo sin conexión.')),
    h('a', { href: '#/gasto', class: 'btn' }, 'Volver'));
}

function renderReading(ctx) {
  return h('section', { class: 'view' },
    h('header', { class: 'view-header' }, h('h1', null, 'Escanear ticket')),
    h('section', { class: 'card stack-sm', 'aria-busy': 'true' },
      h('p', { id: 'ocr-stage', role: 'status' }, stageText(scan.stage, scan.value)),
      h('progress', { id: 'ocr-progress', max: '1', value: String(scan.value ?? 0), class: 'ocr-progress' }),
      h('button', { type: 'button', class: 'btn', onClick: () => { reset(); ctx.rerender(); } }, 'Cancelar')));
}

export function renderScan(ctx) {
  if (scan.phase === 'reading') return renderReading(ctx);
  if (scan.phase === 'review') return renderReview(ctx);
  return renderStart(ctx);
}

/** Para los tests: carga un texto de OCR directamente en la revisión. */
export function _reviewFromText(ctx, text, confidence = 90) {
  buildReview(ctx, text, confidence);
}

