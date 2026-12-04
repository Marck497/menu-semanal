# App Android

La misma app web, empaquetada como APK con [Capacitor](https://capacitorjs.com/) 8. No hay una segunda base de código: `android/` es solo el contenedor nativo y la web que lleva dentro se genera desde este repo.

## Instalar

1. En el móvil, abre la última Release `android-v…` del repo (**Releases → Latest**) y descarga `menu-semanal-X.Y.Z.apk`.
2. Ábrelo. Android pedirá permiso para instalar apps desde el navegador o la app de archivos: acéptalo solo para esa app.
3. Las versiones nuevas se instalan igual, encima de la anterior, sin perder datos (todas van firmadas con la misma clave). La app avisa con un banner cuando hay una versión nueva.

**Pasar los datos desde la PWA**: la PWA y el APK no comparten almacenamiento. En la PWA, *Ajustes → Descargar copia*; en el APK, *Ajustes → Restaurar copia* con ese fichero.

## Qué cambia respecto a la PWA

| | PWA (navegador) | App Android |
| --- | --- | --- |
| Red | Ninguna (`connect-src 'none'`) | Solo `https://marck497.github.io` para bajar el pack de precios firmado y la versión publicada |
| Precios | Llegan con cada despliegue de la web | Se descargan solos (al abrir la app, como mucho cada 6 h), se verifican con Ed25519 y solo se aceptan si son más recientes |
| Código | Service worker con confirmación | Va dentro del APK; para cambiarlo hay que instalar un APK nuevo |
| Copia y lista en fichero | Descarga del navegador | `Documentos/MenuSemanal/` (o la hoja de compartir si no se puede) |
| Compartir lista | Web Share o portapapeles | Hoja de compartir de Android |
| Escanear ticket | Cámara del navegador | App de cámara del sistema; las fotos temporales se borran al día siguiente |
| Datos | IndexedDB del navegador (el navegador puede borrarlos) | IndexedDB dentro de la app: solo se borran al desinstalar o borrar datos |

Permisos: solo `INTERNET`. Sin permiso de cámara (se usa la app de cámara del sistema) ni de almacenamiento. Copia de seguridad en la nube de Google desactivada.

## Cómo se construye

```sh
npm ci                                   # solo instala Capacitor (dev)
node tools/build-site.mjs www --android  # web para el APK
npx cap sync android
cd android && ./gradlew assembleDebug    # necesita JDK 21 y el SDK de Android
```

`tools/build-site.mjs --android` copia la app sin service worker ni manifiesto web y cambia dos cosas en `index.html`: `connect-src` pasa de `'none'` a `https://marck497.github.io` y se quita `viewport-fit=cover`. El resto de la CSP (incluidos Trusted Types) es idéntico. El puente de Capacitor se inyecta como *document start script*, fuera de la CSP de la página; la web no carga ninguna librería de Capacitor y llama a los plugins con `Capacitor.nativePromise` (`src/native/android.js`).

GitHub Pages publica además `pack-precios.json` (el sobre firmado de `src/data/prices.js`) y `app-version.json`, que son lo único que lee la app Android.

## CI y firma

`.github/workflows/android.yml` construye el APK en cada push. En `main`, si la versión de `package.json` no tiene Release todavía, publica `android-vX.Y.Z` con el APK y su SHA-256. `versionCode` = `x*10000 + y*100 + z`.

La firma usa un keystore que solo existe en los secrets del repo:

| Secret | Contenido |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | el fichero `.jks` en base64 |
| `ANDROID_KEYSTORE_PASSWORD` | contraseña del keystore |
| `ANDROID_KEY_ALIAS` | alias de la clave |
| `ANDROID_KEY_PASSWORD` | contraseña de la clave |

Sin esos secrets CI construye un APK de debug (para comprobar que compila) y no publica nada. **No pierdas el keystore**: con otra clave Android no deja actualizar y habría que desinstalar.

Crear uno (JDK instalado):

```sh
keytool -genkeypair -v -keystore menu-semanal.jks -alias menu-semanal \
  -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Menu semanal"
base64 -w0 menu-semanal.jks   # en macOS: base64 -i menu-semanal.jks
```
