// Pack de precios firmado.
//
// Este fichero lo reescribe la actualización automática semanal (GitHub
// Action del repo privado de precios): exporta el sobre firmado
// { payload, sig, keyId }. Mientras no haya un pack, exporta null y la app
// usa precios estimados por índice de cadena.
//
// Va como módulo JS, no como .json leído con fetch, para que la CSP pueda
// mantener connect-src 'none'.

export default null;
