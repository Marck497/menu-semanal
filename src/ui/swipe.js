// Tarjeta deslizable (Pointer Events) con flechas del teclado.
// La usan Descubrir y Elegir la semana deslizando.

const THRESHOLD = 90;
let keyHandler = null;

function reducedMotion() {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/**
 * Hace deslizable `card`. Derecha = sí, izquierda = no.
 * @param {HTMLElement} card
 * @param {{onDecide: (like: boolean) => void, routePrefix: string}} o
 *   routePrefix: el teclado solo actúa mientras la ruta empieza por él
 * @returns {(like: boolean) => void}  decide(like), para los botones
 */
export function makeSwipeable(card, { onDecide, routePrefix }) {
  let busy = false;
  function decide(like) {
    if (busy) return;
    busy = true;
    if (reducedMotion()) { onDecide(like); return; }
    card.classList.add(like ? 'fly-right' : 'fly-left');
    setTimeout(() => onDecide(like), 220);
  }

  let startX = null;
  let dx = 0;
  card.addEventListener('pointerdown', (ev) => {
    if (busy || ev.button > 0) return;
    startX = ev.clientX;
    dx = 0;
    card.setPointerCapture(ev.pointerId);
    card.classList.add('is-dragging');
  });
  card.addEventListener('pointermove', (ev) => {
    if (startX === null) return;
    dx = ev.clientX - startX;
    card.style.setProperty('--dx', `${dx}px`);
    card.classList.toggle('show-like', dx > THRESHOLD / 2);
    card.classList.toggle('show-nope', dx < -THRESHOLD / 2);
  });
  const end = () => {
    if (startX === null) return;
    startX = null;
    card.classList.remove('is-dragging', 'show-like', 'show-nope');
    if (Math.abs(dx) > THRESHOLD) decide(dx > 0);
    else card.style.setProperty('--dx', '0px');
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);

  if (keyHandler) document.removeEventListener('keydown', keyHandler);
  keyHandler = (ev) => {
    if (!location.hash.startsWith(routePrefix)) {
      document.removeEventListener('keydown', keyHandler);
      keyHandler = null;
      return;
    }
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement || ev.target instanceof HTMLSelectElement) return;
    if (ev.key === 'ArrowRight') decide(true);
    if (ev.key === 'ArrowLeft') decide(false);
  };
  document.addEventListener('keydown', keyHandler);
  return decide;
}

/** Quita el manejador de teclado (cuando no hay tarjeta que mostrar). */
export function clearSwipeKeys() {
  if (keyHandler) document.removeEventListener('keydown', keyHandler);
  keyHandler = null;
}
