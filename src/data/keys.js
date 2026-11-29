// Claves públicas Ed25519 aceptadas para verificar packs de precios.
// Formato: { [keyId]: 'clave pública en base64 (32 bytes, formato raw)' }.
//
// La clave privada vive solo en los secretos del repo privado de precios.
// keyId = primeros 16 caracteres hex del SHA-256 de la clave pública raw.

export const PRICE_KEYS = Object.freeze({
  // Clave de firma del repo de precios, creada el 2026-11-29.
  '2851936656d0db35': 'AkUys1V/Ou61EZWUhDwOSYcwNdjm4i7QklxrDlBQDdM=',
});
