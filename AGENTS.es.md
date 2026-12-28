> **Idioma:** [English](AGENTS.md) · Español

# AGENTS.md — compilar e instalar NIDO desde el código fuente

Este archivo es para un agente de codificación de IA (o cualquiera que
automatice un build) que necesita pasar de un checkout limpio a una app
funcionando en un dispositivo Android real — los comandos exactos y las
restricciones no evidentes que hacen fallar el camino ingenuo. Para saber
qué *es* la app y cómo está diseñada, lee primero `README.es.md` y
`ARCHITECTURE.es.md`; este archivo solo cubre la mecánica de
build/instalación.

## El dato que lo cambia todo: esta NO es una app de Expo Go

Los `plugins` de `app.json` **no** incluyen `expo-dev-client` (retirado el 2026-09-27;
ver `.github/workflows/android-apk.yml`), y este repo tiene diecisiete
**módulos nativos personalizados** (`modules/bundled-assets`, `modules/download-wake-lock`,
`modules/exact-alarm`, `modules/nido-cpr`, `modules/nido-geo`, `modules/nido-keyvault`, `modules/nido-kokoro`, `modules/nido-launch`, `modules/nido-notify`,
`modules/nido-ocr`, `modules/nido-p2p`, `modules/nido-pdf-text`,
`modules/nido-secure-dialog`, `modules/nido-vectors`, `modules/ram-monitor`,
`modules/voice-input`) además de `llama.rn` (inferencia LLM nativa). Nada de eso
funciona dentro de la app genérica Expo Go del Play Store. Cada build debe pasar
por `expo prebuild` para generar un proyecto Android nativo real, luego un
build nativo real (`expo run:android` o un build en la nube con EAS) — no existe
la ruta "`expo start` + escanear el QR con Expo Go" para esta app. Si te tienta
ejecutar `npx expo start` y esperar que funcione de forma autónoma: no lo hará —
solo arranca el bundler Metro, al que luego se conecta un build dev-client
(construido por alguna de las dos rutas siguientes).

## Requisitos previos

- Node.js (cualquier LTS reciente; desarrollado con Node 24) y npm.
- Una de estas opciones:
  - **Un Android SDK + NDK + JDK local** (Android Studio instala los tres) —
    necesario para `expo run:android` (compila e instala directamente en un
    dispositivo/emulador conectado por USB).
  - **Ningún Android SDK local** — usa en su lugar la ruta de build en la nube
    con EAS (`eas.json` ya está configurado; necesita una cuenta de Expo,
    `npx eas-cli login`, sin toolchain local).
- Un dispositivo Android físico con la depuración USB habilitada y `adb` capaz
  de verlo (`adb devices` lo lista), si instalas localmente en lugar de vía
  EAS. El bounty/proyecto al que apunta esta app exige explícitamente un
  dispositivo real, no solo un emulador, para la verificación final — pero un
  emulador funciona bien para iterar durante el desarrollo.

## Compilar desde el código fuente e instalar (ruta con Android SDK local)

```bash
git clone <repo-url>
cd aoair_app
npm install
npx expo prebuild -p android --clean   # generates ./android from app.json + plugins — gitignored, regenerate any time
npx expo run:android --device          # builds the native app AND installs it on the connected device
```

O vía el `Makefile` (`make help` lo lista todo):

```bash
make install        # npm install (+ tells you whether you have the Android SDK)
make run-android    # prebuild + run:android
```

**`--clean` en prebuild no es opcional después de tocar `app.json` o sus
plugins** (icono, nombre, cualquier configuración nativa). Sin él, `expo prebuild`
puede dejar un proyecto `android/` desactualizado con valores viejos embebidos,
y un simple `npm install` nunca lo arreglará — jamás toca `android/`. Ante la
duda, `--clean`.

`make setup` es el asistente interactivo para humanos (`scripts/setup.mjs`); un
agente debería usar en su lugar los comandos explícitos de arriba. Lee las
respuestas de stdin, así que se puede automatizar si hace falta (p. ej.
`printf '2\n1\n' | node scripts/setup.mjs`).

## APK release (sin necesidad de Metro)

```bash
npx expo prebuild -p android --clean
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
# -> android/app/build/outputs/apk/release/app-release.apk
```

`plugins/withReleaseSigning.js` lo firma con la clave nombrada por
`NIDO_UPLOAD_STORE_FILE`, `NIDO_UPLOAD_KEY_ALIAS`, `NIDO_UPLOAD_STORE_PASSWORD`
y `NIDO_UPLOAD_KEY_PASSWORD` en `~/.gradle/gradle.properties` (nunca en el
repo). Con esa llave, la compilación revisa además el APK ya terminado
(`scripts/check-release-apk.py`): cada librería y módulo nativo, cada paquete de
guías, la versión y la firma. Si falta algo de lo que NIDO promete, falla; una
librería nativa nueva se apunta en `scripts/apk-contents.json` con para qué sirve.
Sin la llave, el build release se firma en modo debug, lo cual está bien
para tu propio teléfono. Un APK firmado con otra clave no puede instalarse
sobre un NIDO existente: Android exige desinstalar primero, lo que borra los
modelos descargados por la app. Un primer build release tarda unos 40 minutos.

## Publicar una versión: mantener el repo al día

Cada subida de versión (el workflow del APK publica cuando cambia la versión
de `package.json` en `main`) va acompañada, en el mismo PR, de:

1. `package.json`, `app.json` (`version` y `android.versionCode` + 1) y
   `APP_VERSION` en `src/security/backup.ts`, todos con la misma versión.
2. Una entrada en `CHANGELOG.md` escrita para usuarios (qué cambia para
   ellos, no cómo).
3. Si cambió una función o limitación visible: la lista "Qué hace hoy" de
   `README.md` **y** `README.es.md`, y "What's working" / "Known
   limitations" en `docs/ALPHA_RELEASE_NOTES.md`.
4. Si cambió la búsqueda, los modelos o los paquetes: `docs/KNOWLEDGE_PACKS.md`
   / `docs/MODELS.md` y sus copias en `docs/es/`.
5. Si se completó o añadió algo del roadmap: `docs/ROADMAP.md` y
   `docs/es/ROADMAP.md`.
6. Si el cambio toca cómo se comporta el asistente: revisarlo contra
   [la constitución de NIDO](docs/es/NIDO_CONSTITUTION.md). Cambiar una regla
   firme es cambiar la constitución a propósito, con tests
   (`docs/constitution-rules.json`, `scripts/check-constitution.mjs`).
7. Si las notas citan una cifra de pruebas: copiar la «Line for the release
   notes» del resumen **Test count** del run de la CI, para que lleve
   comando, entorno y run. `scripts/check-release-test-figures.mjs` lo
   comprueba (ver docs/es/release/RELEASE_MODEL.md §6).
8. Antes de cada versión, pasar la medición del coste por mensaje en
   Hermes, el motor de JavaScript del teléfono: `HERMES_BIN=<ruta a
   hermes> node scripts/hermes-router-cost.mjs`. Sale con 1 si algún
   mensaje hostil de 4.000 caracteres pasa de 60 ms. Las pruebas normales
   corren en V8, que esconde algunas regex cuadráticas (en la 0.1.141 se
   vieron tres extractores a ~285 ms cada uno que V8 no mostraba). Usa
   `hermes-engine-cli` 0.12.0 (`linux64-bin/hermes`) desde una carpeta
   temporal; a propósito no es una dependencia del repo.
9. La cara pública anuncia la versión nueva, en el mismo PR: la insignia
   de versión y el enlace de descarga de `README.md` y `README.es.md`, el
   enlace a la release vigente del PC en los dos, y «(versión X)» más las
   cifras de pruebas de la corrida de CI en `ARCHITECTURE.md` y
   `ARCHITECTURE.es.md`. La CI exige la parte de este repo con
   `node scripts/check-public-face.mjs` (la 0.1.142 salió con todo eso
   todavía en la 0.1.141). La corrida que se cita es la que construyó el
   commit publicado (la de Android APK en `main` tras la fusión), no la
   del pull request de la rama de versión (la 0.1.146 citó la de la rama).
9b. Si cambió una tabla de reglas de los enrutadores (cualquier tabla con
   `lang:` en `src/agent/loop`), corre `node scripts/check-rule-census.mjs --print`.
   Cada tabla debe tener el mismo número de reglas en es, en y pt, o una
   asimetría declarada con sus números exactos y su razón gramatical (la
   0.1.146 salió con el portugués en 5 de 9 formas de «enviar por NIDO»).
   La CI también lo corre.
10. Si la versión cambia el pin de `llama.rn` (el motor de inferencia
    del teléfono) o el de `node-llama-cpp` (el motor de escritorio que
    construye los paquetes de conocimiento), la puerta de
    compatibilidad de embeddings tiene que pasar antes de publicar.
    Capturar el conjunto sonda fijo (`src/rag/embeddingProbes.json`)
    dos veces **con el motor que se sube**, con el mismo modelo de
    embeddings y el mismo prefijo (`""` para bge-small,
    `--prefix "passage: "` para multilingual-e5), y después
    `npm run verify:embedding-compat -- <viejo.json> <nuevo.json>`
    tiene que salir con 0 (el coseno de cada sonda ≥ 0.99988, el
    suelo de `src/rag/embeddingCompat.ts`):
    - **`llama.rn`**: en un mismo teléfono, con una build de
      desarrollo depurable servida por Metro y la pantalla del chat
      abierta — `npm run embed:probes:device -- --out viejo.json` con
      el pin vigente, y otra vez con el pin candidato instalado
      (`--out nuevo.json`). Solo el teléfono ejecuta llama.rn; una
      captura de escritorio no lo mide.
    - **`node-llama-cpp`**: `npm run embed:probes -- <modelo.gguf>
      viejo.json` con la versión vigente, y después con la nueva.

    La comprobación rechaza dos capturas con distinto modelo, prefijo
    o motor. Por debajo del suelo el motor no se publica, o los
    paquetes se re-incrustan primero: cada paquete en la calle se
    incrustó con los motores vigentes, y un motor que deriva deshace
    sus vectores sin hacer ruido. Dependabot no propone ninguno de los
    dos pines (ver `.github/dependabot.yml`): una subida de motor es
    un PR manual que lleva la salida de la puerta.

Tras la release:

- Comprobar que el `app-release.apk.sha256` publicado coincide con el
  digest del archivo.
- Barrer la cara pública fuera de este repo, el mismo día, cada uno en su
  repo y por PR: el README del PC (`README.md` y `README.es.md` de
  Nido008: enlace a la release vigente del móvil; en una release del PC,
  además la insignia, el texto de portada, el nombre del instalador y su
  SHA-256), en una release del PC el README de la rama viva de
  nido-pc-dev (nombre del instalador, enlace a la release y SHA-256), la
  portada de la web (`salvorapacks-site/index.html`: «la
  versión actual» de Android y del PC) y su página de instalación
  (`salvorapacks-site/instalar-tu-pack/index.html`:
  `window.SALVORA_DATOS.nido`, versión y huella, y el texto de respaldo
  de cada elemento `data-nido`). Cada huella se copia del `.sha256` de la
  propia release, nunca de memoria. Después, con esos repos clonados al
  lado de este, tiene que pasar el barrido de cierre:

  ```bash
  node scripts/check-public-face.mjs \
    --apk-sha256 <app-release.apk.sha256 de esta release> \
    --pc-dir ../Nido008 --pc-dev-dir ../nido-pc-dev \
    --pc-version <versión vigente del PC> \
    --pc-sha256 <.sha256 del instalador de la release vigente del PC> \
    --site-dir ../salvorapacks-site
  ```

  Una release del PC corre la misma orden tras su propio barrido. Si
  cambió `PRIVACY.md`, se vuelve a publicar también en la rama `gh-pages`.

## Sin Android SDK local: compila vía EAS en su lugar

```bash
npm install
npx eas-cli login                                      # one-time, needs an Expo account
npx eas-cli build --platform android --profile preview # builds an installable .apk in the cloud
```

o `make build-eas`. Esto produce un `.apk` descargable (ver el perfil `preview`
de `eas.json`) — descárgalo y haz `adb install <archivo>.apk`, o transfiérelo
al dispositivo directamente.

## Después de instalar: la app no es usable de inmediato — falta un paso

El primer arranque muestra una **pantalla de configuración obligatoria y única**
que descarga el modelo por defecto (Qwen2.5-1.5B en teléfonos con RAM suficiente, Qwen2.5-0.5B en los más pequeños, más un modelo de embeddings — alrededor de 0,4 a 1,1 GB en total según el dispositivo) — este es el único acceso a red requerido por la
app, y la app está bloqueada detrás de él
(`ModelManager.requiredModelsPresent()` en `src/models/ModelManager.ts` decide
si se muestra la pantalla de chat o el asistente de configuración). Si estás
automatizando un flujo desatendido de instalación-y-verificación, esta descarga
tiene que completarse (o pre-siembras los archivos — ver la siguiente sección)
antes de que la app sea usable de otro modo. Tras esa primera configuración, la
app funciona completamente offline.

### Omitir la descarga en la app (pre-sembrar modelos)

La ruta de build que embebía los pesos GGUF en el propio APK (el plugin
de config `withBundledModels.js`, alimentado por `scripts/setup-models.sh`
+ `assets/models/`) se retiró en la 0.1.99: el plugin copiaba los pesos a
la build sin verificarlos al copiar. Lo que queda es la ruta para un build
**debuggable** ya instalado: empujar los archivos verificados directo al
almacenamiento privado de la app con `adb` — ver la sección "Pre-cargar
modelos que ya tienes en local" de `docs/es/MODELS.md` para los
nombres/checksums exactos y los comandos. Los builds release siempre
hacen la descarga en la app.

## Verificar el build sin dispositivo (lo que un agente sin acceso a un dispositivo puede comprobar realmente)

```bash
npm run typecheck   # tsc --noEmit — must be clean
npm test            # vitest run — the full unit suite, native-module-dependent
                     # code (expo-sqlite/llama.rn/expo-file-system) is deliberately
                     # untested here; see src/rag/pure.ts and its siblings for
                     # what IS unit-tested and why
```

Ninguna de las dos prueba que el build/la instalación nativa funcione de
verdad — solo prueban que la capa JS/TS es internamente consistente. No hay
forma de verificar una instalación en un dispositivo real sin un dispositivo
real; no declares éxito solo con typecheck/tests si la tarea era específicamente
compilar/instalar.

## Medir el rendimiento de modelos en un teléfono conectado

Con un teléfono por USB, un agente puede ejecutar la evaluación de principio a
fin sin que nadie toque la pantalla. Guía completa:
[docs/es/DEVICE_EVALUATION.md](docs/es/DEVICE_EVALUATION.md).

```bash
adb devices                                  # exactly one device, state "device"
curl -s http://localhost:8081/status         # "packager-status:running" (Metro)
npm run eval:device -- --dry-run             # see every adb command first
npm run eval:device -- --models <name>       # run; results in eval-results/<date>/
npm run eval:summary -- --report <jsonl>     # report from a saved run
```

Antes y durante una ejecución:

- **Comprueba que el teléfono no esté ocupado.** `eval:device` recarga la app.
  No lo ejecutes, reinstales, fuerces la detención ni recargues mientras una
  descarga de modelo esté en curso (`adb shell dumpsys power | grep
  NIDO:ModelDownload`, o un archivo creciendo en `adb exec-out run-as
  team.nido.app ls -l files/models`); una descarga sorprendida a mitad de
  transferencia por el reinicio puede tener que empezar de nuevo, y una en
  pausa sí se reanuda. Es posible que el dueño del teléfono lo esté usando: pregunta
  primero.
- **No edites archivos fuente de la app durante una ejecución.** Metro los
  hot-reload en la app en ejecución, lo que puede interrumpir la evaluación.
  Documentos y scripts están bien.
- **Mantén la pantalla encendida.** Bloquear el teléfono pone la app en segundo
  plano. Si el teléfono no acepta `settings put global
  stay_on_while_plugged_in`, envía `adb shell input keyevent KEYCODE_WAKEUP`
  cada 30 segundos durante la ejecución y luego deténlo.
- **Usa `--queries greeting-1` para una prueba rápida** de un modelo nuevo (¿carga?,
  ¿qué formato de prompt recibe?) antes de una ejecución completa de 17 preguntas.
- **Reporta solo lo que el teléfono midió.** El JSONL es la fuente de verdad;
  un modelo que no carga se registra como fallos, no se omite.

Para comprobar un GGUF de Hugging Face antes de que nadie lo descargue, lee su
cabecera (los primeros MB) buscando `general.architecture` y
`tokenizer.chat_template`: la arquitectura debe ser compatible con el build de
llama.rn en `node_modules`.

## Construir un paquete de conocimiento

Guía completa: [docs/es/KNOWLEDGE_PACKS.md](docs/es/KNOWLEDGE_PACKS.md).

```bash
npm run pack:build -- --limit 200 --id test-pack   # quick check that the pipeline works
npm run pack:build                                 # the full Vital Articles level 5 pack
npm run pack:push -- build/knowledge-pack/<id>.sqlite  # copy onto a USB-connected dev build
```

- Un build completo de nivel 5 tarda horas (descargar ~50k introducciones, luego
  embedder); ejecútalo en segundo plano y deja que se reanude si se interrumpe,
  ya que cada paso queda cacheado en `build/knowledge-pack/<id>/`.
- Los packs deben embedderse con el modelo de la app
  (`assets/models/embedding.gguf`, verificado por SHA-256); la app ignora los
  packs construidos con otro.
- No commitees packs `.sqlite` a git; van a un asset de release (ver la guía).

## Problemas comunes

- **Pantalla en blanco/blanca, o "Failed to connect to `<LAN IP>`" tras arrancar
  Metro**: casi siempre es aislamiento cliente/AP del Wi-Fi (común en hotspots
  de teléfono y muchos routers) que impide que el teléfono y la máquina de
  desarrollo se alcancen entre sí, aun en la misma red. La depuración USB no se
  ve afectada. Solución: fuerza Metro por el túnel USB `adb reverse` en lugar
  del Wi-Fi — `npx expo start --localhost` (o `make start`, que ya lo hace).
- **`ClassNotFoundException: expo.modules.splashscreen.SplashScreenManager`
  en los logs**: una pista falsa — una excepción capturada, inofensiva y
  esperada de una comprobación de dependencia blanda dentro de
  `expo-dev-launcher`, no un problema real de build. No pierdas tiempo
  persiguiéndola.
- **Un directorio `android/` desactualizado causando errores raros de build tras
  editar `app.json`**: ver la nota de `--clean` más arriba.
- **No ejecutes comandos destructivos de git/reset nativo para "arreglar" un
  problema de build** (`rm -rf android`, force-pushes, etc.) sin comprobar
  primero `git status` y entender por qué falló realmente el build — la mayoría
  de los fallos de build aquí son los dos puntos anteriores, no algo que
  requiera arrasar el estado del repo.
