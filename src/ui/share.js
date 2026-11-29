// Compartir y guardar ficheros sin red.
//
// - shareText: hoja de compartir del sistema (Web Share) si existe; si no,
//   portapapeles. Ninguna de las dos hace peticiones de red: el texto pasa a
//   la app que el usuario elija.
// - downloadJson: crea el fichero en memoria (Blob) y lo descarga con un
//   enlace temporal. La URL blob: es local y se revoca enseguida.

/** @returns {Promise<'shared'|'copied'|'cancelled'|'unavailable'>} */
export async function shareText(title, text) {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
      // Si falla por otra causa, probamos con el portapapeles.
    }
  }
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      // Sin permiso para el portapapeles.
    }
  }
  return 'unavailable';
}

export function downloadJson(filename, data) {
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  // Asignación directa: h() no admite blob: en href a propósito, y esta URL
  // la acaba de crear la propia app.
  a.href = url;
  a.download = filename;
  a.hidden = true;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Lee un fichero elegido por el usuario con un límite de tamaño. */
export async function readTextFile(file, maxBytes) {
  if (!file) return { ok: false, error: 'No se ha elegido ningún fichero.' };
  if (file.size > maxBytes) return { ok: false, error: 'El fichero es demasiado grande.' };
  try {
    return { ok: true, text: await file.text() };
  } catch {
    return { ok: false, error: 'No se ha podido leer el fichero.' };
  }
}
