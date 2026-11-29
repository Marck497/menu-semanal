// Claves públicas Ed25519 aceptadas para verificar packs de precios.
// Formato: { [keyId]: 'clave pública en base64 (32 bytes, formato raw)' }.
//
// La clave privada vive solo en los secretos del repo privado de precios.
// Mientras esta lista esté vacía, la app rechaza cualquier pack firmado y solo
// acepta packs que importes tú a mano (marcados como "importado por ti").

export const PRICE_KEYS = Object.freeze({});
