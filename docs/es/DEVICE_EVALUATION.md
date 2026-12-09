> **Idioma:** [English](../DEVICE_EVALUATION.md) · Español
# Benchmark de modelos en un teléfono real

NIDO puede hacer benchmark de cualquier modelo instalado en un teléfono
Android real, dirigido desde tu computadora con un comando. El teléfono
corre las preguntas y muestra progreso en vivo en su pantalla de
Evaluación, y la computadora recoge los resultados.

```bash
npm run eval:device -- --models lfm2.5
```

```
✓ device SSYLAQFILNBEKBEQ
✓ team.nido.app installed (debuggable)
✓ Metro running, adb reverse tcp:8081 set
✓ request req-20260924t054219-safr written: {"requestId":"req-20260924t054219-safr","models":["lfm2.5"]}
✓ app reloading from Metro
  [00:00] waiting for the app to pick up the request…
  [00:20] 0/17 — model:hf-liquidai-lfm2-5-8b-a1b-… / greeting-1
  [01:52] 3/17 — model:hf-liquidai-lfm2-5-8b-a1b-… / explanation-1
  …
NIDO Device Evaluation — eval-2026-09-24T… (set v1, 17 queries)
  Queries:         17 ok · 0 failed · 0 cancelled (of 17)
  TTFT:            avg … · p50 …
  Tokens/sec:      avg … · p50 …
  Peak RSS:        … GB
  Battery:         … → … · … mAh drawn over … queries on battery
  Battery temp:    … at start · max …
  Thermal status:  max …
  …
Raw results (authoritative): eval-results/2026-09-24/eval-….jsonl
Answers for grading:         eval-results/2026-09-24/eval-….answers.md
```

Cada respuesta recibe las mismas mediciones, directo del teléfono: tiempo
de carga del modelo, cold/switched/resident, tiempo al primer token,
tiempo de generación, tokens/seg, tiempo total, memoria pico, qué
artículos se recuperaron, y qué formato de prompt recibió el modelo (su
propio chat template, o el fallback plano). También recibe el nivel de
batería, su temperatura y el estado térmico de Android antes y después de
la respuesta, y la carga que gastó cuando el teléfono iba a batería (ver
«Batería y calor» más abajo). Las líneas de batería solo aparecen si el
build instalado trae la sonda de batería (añadida después de la 0.1.134) y
el teléfono reporta esos valores; nada se estima.

## Dos formas de correrlo

**Desde la computadora (recomendado).** `npm run eval:device` verifica el
teléfono, envía la petición, recarga la app para que corra tu código
actual, espera, extrae los resultados e imprime el reporte. Nada que
tocar.

**En el teléfono.** Drawer → Execution Telemetry → 🧪 Evaluate. Marca los
modelos y el enrutamiento adaptativo, toca ▶ Run, y exporta JSONL o CSV
por el share sheet cuando termine.

Ambos corren el mismo código de evaluación (`src/eval/`), así los
resultados son idénticos en forma y comparables.

## Setup, una vez

1. **En la computadora:** Node/npm con `npm install` hecho, y `adb`
   (Android SDK platform-tools) en tu `PATH`.
2. **En el teléfono:** Opciones de desarrollador → depuración USB on.
   Conecta el cable y acepta "Allow USB debugging". `adb devices` debe
   mostrarlo como `device`.
3. **Una compilación de desarrollo de NIDO** instalada (`npx expo
   run:android`, o `npm run eval:device -- --install` compila e instala
   una). Las compilaciones release no pueden dirigirse así a propósito: la
   recogida de peticiones solo existe en compilaciones de desarrollo, y
   leer resultados necesita una app debuggable.
4. **Metro corriendo** en otra terminal: `make start` (o
   `npx expo start --localhost`).
5. **Modelos descargados** en la app (Configuración → Modelos). La
   herramienta nunca descarga modelos.

## Comandos

```bash
npm run eval:device                                   # every installed model + adaptive routing, all 17 questions
npm run eval:device -- --models qwen2.5-1.5b,phi-3.5  # specific models (id or a fragment of it)
npm run eval:device -- --adaptive                     # adaptive routing only
npm run eval:device -- --queries greeting-1,reasoning # some questions, by id or category
npm run eval:device -- --dry-run                      # print every adb command, run nothing
npm run eval:device -- --help                         # all options (--serial, --timeout-min, --no-reload, …)
npm run eval:summary -- --report <file.jsonl>         # re-print a report
npm run eval:summary -- --answers <file.jsonl>        # answers side by side, for grading
```

Un nombre de modelo debe coincidir con exactamente un modelo instalado.
Un typo o un nombre ambiguo (`qwen2.5` con dos modelos Qwen instalados)
detiene la corrida y lista lo instalado.

## Resultados

Guardados bajo `eval-results/<fecha>/` (gitignored; commitea una corrida a
propósito cuando quieras que quede en registro):

- `<runId>.jsonl` — una fila por respuesta, el resultado autoritativo
- `<runId>.answers.md` — la respuesta de cada modelo a cada pregunta, lado
  a lado
- `<runId>.status.json` — el estado final reportado por el teléfono
- `<runId>.run.json` — en qué corrió: fabricante y modelo del teléfono,
  chip, versión de Android, la build instalada de la app
  (versionName/versionCode), la versión del árbol y la de llama.rn. Un
  dato que no se puede leer queda en `null`, nunca se adivina. Compara
  corridas solo cuando estos datos coinciden.

Las preguntas y cada campo de resultado están descritos en
[EVAL_QUERIES.md](EVAL_QUERIES.md).

## Cómo funciona

La computadora nunca habla con el modelo. Solo escribe un pequeño archivo
de petición en el almacenamiento privado de la app (vía `adb run-as`) y
lee los resultados de vuelta igual. Dentro de la app, un watcher solo de
desarrollo recoge la petición, abre la pantalla de Evaluación y la corre;
la app nunca llama a adb.

```
computer                                    phone (NIDO, development build)
─────────                                   ───────────────────────────────
adb devices, checks install and Metro
write files/eval/requests/pending.json ───▶ picks up the request once models are loaded
reload the app from Metro                   runs every question on the selected models
poll …/<requestId>.status.json ◀─────────── writes progress after each answer
pull files/eval/<runId>.jsonl ◀──────────── saves the results
print the report
```

## Sondas de embeddings para una subida de motor

El mismo canal captura el conjunto sonda fijo de embeddings
(`src/rag/embeddingProbes.json`) con el motor propio del teléfono,
llama.rn, para la puerta de compatibilidad de embeddings (AGENTS.md,
punto 10):

```bash
npm run embed:probes:device -- --out viejo.json    # pin vigente de llama.rn
# instalar una build de desarrollo con el pin candidato, y después:
npm run embed:probes:device -- --out nuevo.json
npm run verify:embedding-compat -- viejo.json nuevo.json
```

El CLI escribe `files/eval/requests/embed-probes.pending.json`; el
vigilante de la app (solo desarrollo) incrusta cada sonda con el modelo
de embeddings activo y deja `files/eval/embed-probes-<requestId>.json`.
Hay que usar el mismo teléfono y el mismo modelo de embeddings en las dos
capturas, y `--prefix "passage: "` para multilingual-e5. Una captura de
escritorio (`npm run embed:probes`) mide node-llama-cpp, no llama.rn.

## Batería y calor

Cada respuesta anota lo que el teléfono reporta de su batería, leído justo
antes y justo después de la respuesta:

- nivel de batería (%), temperatura de la batería (°C) y estado térmico de
  Android (ninguno, ligero, moderado, severo, crítico, emergencia, apagado);
- si el teléfono estaba cargando en alguna de las dos lecturas;
- la carga gastada (mAh), del contador de carga de la batería, **solo** en
  las respuestas en que el teléfono fue a batería todo el tiempo.

El informe añade tres líneas por configuración: el nivel de batería de la
primera respuesta a la última con los mAh gastados, la temperatura de
batería inicial y la más alta, y el peor estado térmico.

**El cable USB carga el teléfono**, así que una corrida por USB da
temperaturas y estado térmico pero no consumo (el informe dice cuántas
respuestas fueron enchufadas). Para tener consumo, corre con el teléfono a
batería: la depuración inalámbrica (Opciones de desarrollador → Depuración
inalámbrica, luego `adb pair` y `adb connect`) mantiene adb sin el cable. El
porcentaje de batería se mueve en pasos enteros, así que en corridas cortas
la cifra que vale es la de mAh. Algunos teléfonos no reportan el contador de
carga o el estado térmico; esos campos faltan entonces, nunca se estiman.

## Tips

- **Mantén la pantalla encendida y la app abierta.** Bloquear el teléfono
  mueve NIDO al background, y algunos teléfonos cortan su conexión o lo
  limitan. Algunos teléfonos, como Xiaomi/HyperOS, bloquean cambiar "Stay
  awake" sobre adb. Si la pantalla se apagaría durante una corrida larga,
  envía una pulsación de tecla de vez en cuando:
  `while true; do adb shell input keyevent KEYCODE_WAKEUP; sleep 30; done`.
- **El calor importa.** Los tokens/seg cayeron cerca de un tercio en una
  corrida de 66 minutos conforme el teléfono se calentaba. Compara modelos
  de corridas en condiciones similares. Cada fila anota la temperatura de
  la batería y el estado térmico antes y después de la respuesta (ver
  «Batería y calor»).
- **No inicies una corrida durante una descarga de modelo.** La corrida
  recarga la app, y una descarga sorprendida a mitad de transferencia por
  la recarga puede tener que empezar de nuevo (una en pausa sí se reanuda).
- **Un modelo que falla al cargar no se salta silenciosamente.** Cada
  pregunta se registra como fallo con la razón, y la corrida sigue con el
  siguiente modelo.
- **Las respuestas varían ligeramente entre corridas** (temperature 0.7).
  Los timings comparan bien; para calidad, mira más de una corrida.
