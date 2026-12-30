> **Idioma:** [English](../MODELS.md) · Español

# Modelos, índices y datasets

Este archivo documenta cada asset offline que la app incluye o del que depende,
según el requisito del bounty de "documentar claramente los modelos, datasets,
índices y otros recursos usados".

## Phi-3.5-mini — retirado para instalaciones nuevas desde la 0.1.143 (opcional antes; el default hasta 2026-09-24)

**[Phi-3.5-mini-instruct](https://huggingface.co/microsoft/Phi-3.5-mini-instruct)**
(Microsoft, **licencia MIT**), GGUF cuantizado de
**[bartowski/Phi-3.5-mini-instruct-GGUF](https://huggingface.co/bartowski/Phi-3.5-mini-instruct-GGUF)**,
archivo `Phi-3.5-mini-instruct-Q4_K_M.gguf` (~2.23GB, sha256 abajo).

- **Retirado de las nuevas elecciones (2026-12-09)**: la entrada del
  catálogo está marcada `hidden` — ya no aparece en las listas de
  modelos de un teléfono que no lo tiene, y un teléfono que ya lo
  descargó lo sigue viendo y usando como antes. El archivo, el pin y
  la firma de arriba no cambian.
- 3.8B parámetros, denso, cuantización Q4_K_M
- Elegido sobre Qwen2.5-3B-Instruct porque el GGUF de 3B de Qwen se distribuye con la
  restrictiva licencia `qwen-research` (no comercial/solo investigación), un mal encaje
  para una presentación pública open-source del bounty; la licencia MIT de Phi-3.5-mini
  no tiene tal restricción.
- Buen razonamiento por parámetro para su tamaño (supera a la mayoría de modelos densos
  de 1–3B en benchmarks estilo MMLU/GSM8K según su model card), apuntando directamente
  al listón de razonamiento del bounty para "modelos densos >1B".
- Corre vía `llama.cpp`/`llama.rn` en CPU Android, mmap-streamable para que los pesos no
  queden totalmente fijados en RAM.
- **Ruta de mejora (no implementada aún)**: un modelo MoE de verdad (p. ej. una variante
  con licencia Apache/MIT de la familia Qwen1.5-MoE / OLMoE, ~2–3B parámetros activos)
  para más conocimiento del mundo con coste RAM/velocidad similar en parámetros activos,
  una vez bencheado en el dispositivo contra esta línea base.

## Modelo de embeddings — elegido

**[bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5)** (BAAI, **licencia
MIT**), GGUF cuantizado de
**[CompendiumLabs/bge-small-en-v1.5-gguf](https://huggingface.co/CompendiumLabs/bge-small-en-v1.5-gguf)**,
archivo `bge-small-en-v1.5-q8_0.gguf` (~35MB, sha256 abajo).

- 33M parámetros, muy por debajo del sub-presupuesto de 300MB, lo bastante rápido para
  quedarse residente junto al LLM principal sin afectar de forma significativa el
  presupuesto de 12GB de RAM.

## Base de conocimiento local / índice de recuperación

- **Léxico**: tabla virtual FTS5 de SQLite (`chunks_fts`), construida del mismo corpus
  fuente que el índice vectorial. Ver `src/rag/db.ts`.
- **Semántico**: búsqueda coseno por fuerza bruta sobre embeddings float32 almacenados
  (tabla `chunk_embeddings`). Suficiente a la escala de corpus que un teléfono puede
  sostener dentro del presupuesto de almacenamiento; reconsiderar con un índice ANN
  de verdad (p. ej. HNSW cuantizado) solo si el tamaño del corpus hace la fuerza bruta
  demasiado lenta en el dispositivo.
- **Enciclopedia integrada**: `assets/essentials/`, el principio de 3.806
  artículos de **Wikipedia** en español, 3.855 en inglés y 3.717 en portugués
  (CC BY-SA 4.0), elegidos a mano en `topics.txt`. `scripts/build-essentials.mjs`
  rehace los textos y `.github/workflows/essentials-vectors.yml` sus vectores
  de búsqueda, uno por texto y modelo; el teléfono no calcula ninguno.
- **Atribución**: cada entrada enlaza a su artículo, y toda respuesta que la usa
  enseña ese enlace. Ver `assets/essentials/ATTRIBUTION.txt` y
  [ATTRIBUTION.es.md](../../ATTRIBUTION.es.md).
- **Limitación conocida**: solo las introducciones, no los artículos enteros.

## Alcance de idioma: búsqueda multilingüe (opcional, desde la 0.1.11)

> **Actualización.** La sección de abajo describe la decisión original. Desde
> entonces NIDO ofrece un modelo de embeddings multilingüe opcional,
> **multilingual-e5-small** (GGUF Q8_0 convertido en CI por
> `.github/workflows/multilingual-e5.yml`, licencia MIT), con una versión
> multilingüe del pack Vital. Viene desactivado; al activarlo descarga el
> modelo una vez y reconstruye el índice de búsqueda en segundo plano. Sus
> pisos, margen y "distintividad" se calibran en CI con preguntas en español,
> inglés y portugués (ver `src/rag/embeddingProfile.ts` y
> [KNOWLEDGE_PACKS.md](KNOWLEDGE_PACKS.md#con-la-búsqueda-multilingüe-activada)).

### Decisión original: solo inglés

bge-small-en-v1.5 es un modelo de embeddings solo-inglés, y el corpus bootstrap es
solo-inglés. Fue una elección deliberada, no un descuido: cambiar a un modelo de
embeddings por locale también exigiría una base de conocimiento por locale y pruebas
separadas de calidad de recuperación por idioma, y el LLM principal
(Phi-3.5-mini-instruct) está a su vez afinado principalmente para inglés — un modelo
de embeddings multilingüe no ayudaría de forma significativa sin un LLM y corpus
multilingües a juego. Vale la pena reconsiderarlo (p. ej. un modelo de embeddings
multilingüe emparejado con el locale del dispositivo, junto a un candidato LLM
multilingüe y corpus) como trabajo futuro, no en esta versión.

## Modelo de generación por defecto: Qwen2.5-1.5B (requerido, descargado en la configuración inicial)

**[Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct)**
(Alibaba, **licencia Apache-2.0**), GGUF cuantizado de
**[bartowski/Qwen2.5-1.5B-Instruct-GGUF](https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF)**,
archivo `Qwen2.5-1.5B-Instruct-Q4_K_M.gguf` (~0.92GB, sha256 en `src/models/manifest.ts`).

Descargado junto a Phi-3.5-mini y el modelo de embeddings durante la configuración
inicial obligatoria — `required: true`, igual que los otros dos — en lugar de dejarlo
como descarga opcional en la pantalla de Ajustes. Es deliberado: el trabajo de enrutado
adaptativo (`src/routing/`, ver `docs/ADAPTIVE_ROUTING.md`) necesita al menos
dos modelos reales, de tamaños verdaderamente distintos, entre los que enrutar (un rol
`fast` y un rol `general`/`reasoning`) desde el momento en que la app es usable, no solo
después de que un usuario obtenga manualmente un segundo modelo más tarde. Curado como
`fast` en `ModelCapabilities` (`src/models/manifest.ts`) — el más pequeño/rápido de los
tres LLM del catálogo.

## Catálogo LLM opcional (elige tu modelo)

Además del default requerido, Ajustes ofrece estos modelos, cada uno probado en un
teléfono real (Xiaomi 2311DRK48G, Dimensity 8300, 11.6 GB RAM; ver
[DEVICE_EVALUATION.md](DEVICE_EVALUATION.md)):

| Candidate | Params | Quant | Size | License | Measured on the phone |
|---|---|---|---|---|---|
| Qwen3-0.6B | 0.6B dense | Q4_K_M (unsloth) | 0.40GB | Apache-2.0 | aún sin medir; opcional, responde sin «pensar» (noThink), n_ctx 3072 |
| Phi-3.5-mini-instruct | 3.8B dense | Q4_K_M | 2.39GB | MIT | ~4 tok/s; most complete comparisons and syntheses |
| Qwen2.5-7B-Instruct | 7B dense | Q4_K_M | 4.68GB | Apache-2.0 | ~2.7 tok/s; accurate, often too slow for the 120s step limit |
| LFM2.5-8B-A1B | 8B MoE, ~1.5B active | Q4_K_M | 5.16GB | LFM Open License v1.0 | ~15 tok/s; best reasoning, but it thinks first and needs a larger answer budget |
| Gemma 4 E4B | ~4B effective | QAT Q4_0 | 5.15GB | Apache-2.0 | loads and answers; not benchmarked yet |
| Gemma 4 E2B | ~2B efectivos | Q4_0 (ggml-org, desde el checkpoint QAT de Google) | 2.84GB | Apache-2.0 | aún sin medir; para teléfonos de unos 6 GB de RAM, donde Gemma 4 E4B no cabe |

Tamaños y checksums SHA-256 en `src/models/manifest.ts`. Cambiar de modelo recarga el
motor de inferencia (`LlamaEngine`/`EmbeddingEngine` ahora liberan su contexto
previo antes de cargar uno nuevo, evitando una fuga de memoria nativa al cambiar).

## Opciones al empezar

El primer arranque ofrece dos (`TIERS` en `src/models/manifest.ts`). Las dos
descargan los mismos modelos; solo cambia lo que NIDO sabe:

| Opción | Qué trae | Descarga extra |
|---|---|---|
| Lo que NIDO ya trae | La enciclopedia integrada y los nueve paquetes de guías | ninguna |
| Con la Wikipedia ampliada | Lo anterior, más el principio de los ~50.000 Artículos Vitales de Wikipedia, en inglés | ~164MB |

Los conjuntos `corpus-standard` y `corpus-full` (artículos al azar, en inglés)
ya no se ofrecen, y un teléfono que los tenía los quita al actualizar.

## "Deep Research Mode" — nota honesta de alcance

Ajustes tiene un toggle "🔬 Deep Research Mode" (`src/services/orchestrator.ts`)
que descompone una pregunta en 2-3 sub-preguntas, recupera + responde cada una
por separado, y luego sintetiza una respuesta final. Esto **no** son múltiples modelos
de IA/agentes corriendo concurrentemente — ejecutar 3 modelos a la vez, o un
modelo planificador/crítico dedicado, genuinamente no cabe en el presupuesto de
12GB de RAM junto a todo lo demás. Son varias llamadas secuenciales a
`llamaEngine.generate()` sobre el *mismo* modelo cargado, interpretando distintos
roles por turnos. Notablemente más lento que una respuesta normal (múltiples pasadas
LLM en lugar de una) — el badge de la UI dice "Deep Research", no "multi-agent", y la
descripción en la app lo explica, para no sobredimensionar lo que realmente ocurre.

`modules/ram-monitor` también expone `getDeviceTotalRamBytes()` (RAM física del
dispositivo, no solo el uso de esta app) para que el catálogo de modelos pueda mostrar
una pista aproximada de compatibilidad 🟢/🟡/🔴 antes de descargar un modelo grande —
estimada como pesos + KV cache calculada + buffers de cómputo
(src/inference/ramBudget.ts, la misma fórmula que usa el pre-flight en
tiempo de carga), que es una aproximación, no una garantía. Se consideró un navegador de modelos en vivo de Hugging
Face (búsqueda, repos GGUF arbitrarios) y se descartó deliberadamente — alcance real
más allá del catálogo estático curado y verificado por sha256 ya en su lugar, por
beneficio incierto.

## Historial de chat multi-sesión y memoria de conversación

Las sesiones/mensajes de chat persisten localmente en la misma base SQLite que la
base de conocimiento (tablas `chat_sessions`/`chat_messages` de `src/rag/db.ts`) —
`src/services/chatHistory.ts` es la capa CRUD, expuesta como lista "Recent
Chats" en el drawer con títulos autogenerados y borrado por sesión.

Para conversaciones largas, `src/services/summarize.ts` condensa los turnos antiguos
en un resumen continuo (antepuesto al prompt junto a los últimos 3 intercambios
conservados verbatim — ver el parámetro `history` de `assemblePrompt` en
`src/rag/pure.ts`), en lugar de enviar toda la transcripción cada vez.

**Restricción de concurrencia que vale la pena explicitar**: resumir es una llamada
al LLM por el *mismo* contexto `llamaEngine` que el chat principal — los contextos de
`llama.cpp` solo ejecutan una completion a la vez. Corre por detrás
(`src/ui/chat/backgroundSummary.ts`), cuando la conversación lleva 15 segundos quieta,
y cada mensaje se resume una vez. Un mensaje nuevo nunca espera por él: se le dice que
pare y el mensaje se ve en el acto. Solo espera lo que necesita el modelo o el buscador
por significado, justo antes de usarlo, a que el modelo suelte el trozo que estaba
leyendo. Una guía abierta desde Emergencia no usa ninguno de los dos y sale enseguida.

## Decisiones de dependencias de UI

Las animaciones de la UI de chat (pulso del mic/aura rings, indicador de procesado,
slide del drawer) usan la API `Animated` integrada de React Native en lugar de
`react-native-reanimated`, y el drawer lateral es artesanal en lugar de
`@react-navigation/drawer`. Ambos funcionarían, pero ambos son cadenas de dependencias
nativas más pesadas (worklets + plugin Babel; gesture-handler + screens + un
navigator completo) para efectos que `Animated` y un simple componente de panel
deslizante ya entregan aquí — dado que esta app es una máquina de estados de una
sola pantalla, no un navigator multi-ruta, traer una biblioteca de enrutado se sintió
como resolver un problema que esta app no tiene. `expo-linear-gradient` es la única
dependencia nativa nueva añadida para el look de fondo degradado/glassmorphism.

## Entrada de voz (speech-to-text offline)

`modules/voice-input` envuelve el `SpeechRecognizer` integrado de Android con
`EXTRA_PREFER_OFFLINE`, expuesto vía `src/voice/VoiceInput.ts` y el botón de mic
en `ChatScreen`. No se llama a ninguna API STT en la nube.

**Nota honesta de alcance**: esto depende de que haya un servicio de reconocimiento
provisto por el sistema (el de Google, o el de un OEM) instalado en el dispositivo.
La mayoría de builds stock de Android/OEM traen uno; **GrapheneOS y otras builds
de-Googled típicamente no**, así que la entrada de voz no funcionará ahí de serie —
`isAvailable()` lo detecta y la UI muestra un mensaje claro de "no disponible"
en lugar de fingir que escucha. Escribir siempre funciona en todas partes.

**Whisper (0.1.125)**: la entrada opcional del catálogo `whisper-base` (whisper.cpp
base, multilingüe, ~148 MB, MIT) da un dictado que funciona en cualquier teléfono sin
el reconocedor de Android. Con ella descargada, el dictado graba un WAV de 16 kHz mono
en la caché de la app (`modules/voice-input`, `startRecording`), lo transcribe con
`whisper.rn` después de que el modelo pase la puerta de confianza, libera el modelo y
borra el audio, salga bien o mal (`src/voice/whisperDictation.ts`). `whisper-small-q5`
(~190 MB, MIT) es otra descarga opcional. En español y portugués comete cerca de la mitad
de errores, y tarda unas cinco veces más. En inglés ayuda con frases largas leídas en voz
alta y va algo peor con frases cortas (`eval/dictation/in-app-*.json`). Nunca sustituye al
modelo base: con menos de unos 6 GB de memoria, o si no cabe en la libre de ese momento,
NIDO usa el base. Si Whisper no cabe
en la memoria libre de ese momento (~388 MB, la cifra que publica whisper.cpp para
base), o falla al grabar o al transcribir, el dictado sigue con el reconocedor de
Android en el teléfono (decisión del dueño: Whisper primero, Android de respaldo); con
dos fallos seguidos en la misma versión de la app, va directo a Android.

**Parakeet v3**: la entrada opcional del catálogo `parakeet-tdt-0.6b-v3-q4_k`
(Parakeet TDT 0.6B v3 de NVIDIA, convertido por ggml-org, Q4_K, ~416 MB, CC BY 4.0)
va delante si está descargada y cabe en la memoria (680 MB, un cuarto más que los
543 MB de pico medidos). Corre en el mismo `whisper.rn`. Whisper calcula siempre
treinta segundos; Parakeet, solo lo que dura la grabación. Escribe los números con
palabras, así que NIDO los pasa a cifras (`src/translate/numberWords.ts`), y no dice
en qué idioma oyó, así que NIDO lo decide por el texto (`talkLang.ts`). Medido el
2026-12-29 con las mismas grabaciones en un ordenador de cuatro núcleos, en palabras
mal escritas de cada cien, antes de pasar los números a cifras:

| Grabaciones | Parakeet v3 Q4_K | Whisper small | Whisper base |
| --- | --- | --- | --- |
| Personas que leen frases (FLEURS), español | 2,5 | 5,0 | 11,7 |
| Lo mismo, inglés | 3,2 | 4,6 | 7,7 |
| Lo mismo, portugués | 3,6 | 6,2 | 9,7 |
| Frases cortas de una charla, voz de ordenador, español | 5,5 | 7,1 | 10,2 |
| Lo mismo, inglés | 10,1 | 3,2 | 4,0 |
| Lo mismo, portugués | 6,5 | 10,6 | 18,0 |
| Segundos por frase, personas | 0,6 | 7,0 | 1,3 |

Con los números en cifras, esas frases cortas pasan de 10,1 a cerca de 2 en inglés,
de 5,5 a cerca de 3 en español y de 6,5 a cerca de 6 en portugués. También se midieron el fichero Q8 (669 MB) y el Q4_0 (356 MB): el Q8 no
mejora la cadena entera (382 de 516 frases bien oídas y traducidas, por 381) y el
Q4_0 la empeora (369). Whisper small se queda en 379, y base, en 351.

**Traductor (Hy-MT3 1.8B)**: la entrada opcional del catálogo `hy-mt3-1.8b-q4km`
(Tencent, Q4_K_M, ~1,35 GB, Apache-2.0) solo traduce, y solo la usan el traductor
cara a cara y el botón «Traducir» de los mensajes NIDO. Sin ella traduce el modelo
del chat, y la pantalla lo dice. Se eligió midiendo, con 516 frases en los seis
sentidos entre español, inglés y portugués (`src/translate/talkCases.ts` y
`safetyCases.ts`): sola acierta 479; Qwen2.5 1.5B, 370; el traductor de Firefox,
442; NLLB 600M, 449; MADLAD-400 3B, 481. Con lo que añade NIDO (quién habla a
quién, lo dicho justo antes, las horas y los números en cifras, un glosario corto,
los días puestos con reglas y volver a pedir la frase cuando algo no cuadra) acierta
499. En 180 frases nuevas, escritas después (`finalCases.ts`), acierta 169, y sola,
157. El archivo Q8 pesa un 40 % más y no acierta más, así que no se ofrece. Si un
«no», un número, un día o un lado no coinciden, la pantalla avisa a las dos personas.

**Voz de lectura Kokoro**: las entradas opcionales del catálogo `kokoro-82m-fp16`
(Kokoro-82M v1.0, el fichero ONNX fp16, ~177 MB, pesos Apache-2.0) y
`kokoro-voice-es`, `kokoro-voice-en` y `kokoro-voice-pt` (una voz por idioma, de
522.240 bytes cada una) dan a la lectura en voz alta una voz neuronal que corre en
el teléfono. El texto pasa a fonemas en JavaScript (`src/voice/kokoro`: reglas
propias para el español y el portugués de Brasil, el diccionario de `phonemize`
para el inglés) y al módulo nativo `modules/nido-kokoro` solo llegan números; el
módulo corre el modelo con ONNX Runtime y reproduce el audio mientras prepara la
frase siguiente. Con el modelo y la voz del idioma de la app descargados, la
lectura los usa primero; si no caben en la memoria libre de ese momento (450 MB,
redondeo hacia arriba de unos 433 MB medidos en un ordenador con el mismo modelo),
faltan o fallan, la lectura usa la voz del sistema. La práctica de RCP usa siempre
la voz del sistema, porque sus avisos van al compás. El fichero int8 (92 MB) se
descartó: daba muestras inválidas en un tercio de las frases de prueba. Detalles
en `docs/KOKORO_DESIGN.md`.

## Entrega: descarga única en la primera ejecución

Los dos assets requeridos (Qwen2.5-1.5B y el modelo de embeddings) se declaran con
`required: true` en `src/models/manifest.ts` (alrededor de 1 GB en total). Qwen2.5-7B, LFM2.5-8B-A1B, Gemma 4 E4B y Gemma 4 E2B son sugerencias opcionales en el mismo
catálogo. Phi-3.5-mini lo fue hasta la 0.1.143: queda retirado para las
instalaciones nuevas (`hidden` en el catálogo) y solo sigue listado en los
teléfonos que lo tienen, o que guardan bytes suyos (una descarga a medias o
un archivo desactualizado) por gestionar. La
app en sí se distribuye pequeña (sin assets multi-GB embebidos, para builds/instalaciones
rápidas); en el primer arranque muestra una pantalla de configuración obligatoria que
los descarga — ver `ARCHITECTURE.md` "First-run model setup". Una vez hecho, la app
funciona completamente offline desde entonces, cumpliendo "funciona completamente
offline una vez instalada".

Cada descarga tiene un timeout de *inactividad* de 60 segundos (`ModelManager.
downloadCatalogModel`, no un deadline plano — una descarga lenta pero progresando
no se penaliza, solo cero progreso durante 60s se trata como estancada) y, en el
asistente de configuración, un error visible + botón Retry por asset fallido. Antes
de esto, una descarga estancada (p. ej. un host limitando la conexión) se quedaba en 0%
para siempre sin error y sin forma de reintentar — la pantalla obligatoria de primera
ejecución no tenía ninguna vía de escape.

La misma pantalla, accesible después vía el botón "Models" de la UI de chat, permite
además al usuario obtener modelos **opcionales, no por defecto** por la red — solo cuando
toca explícitamente "Download" en una entrada concreta. `ModelManager.downloadCatalogModel`
es la única ruta de código en la app distribuida que realiza una petición de red;
`android.permission.INTERNET` está presente en el build por esa razón, pero por lo
demás no se usa (en particular, nunca durante chat/inferencia/recuperación).

Una ruta de build alternativa (`modules/bundled-assets` + `plugins/withBundledModels.js`)
permitía embeber los modelos por defecto directamente en el APK, para un build
que no necesitara red jamás. Se retiró en la 0.1.99 — el plugin copiaba los
pesos sin verificarlos al copiar — ver `ARCHITECTURE.md`.

### Pre-cargar modelos que ya tienes en local

Dos situaciones distintas, dos mecanismos distintos:

- **Pesos verificados en tu máquina de desarrollo**: `scripts/setup-models.sh`
  descarga los archivos GGUF a `assets/models/` (nombres exactos:
  `primary-llm.gguf`, `qwen2.5-1.5b-instruct-q4km.gguf`, `embedding.gguf`) y
  verifica por sha256 lo que ya haya, omitiendo re-descargar lo que ya
  coincida. Hasta la 0.1.98 un plugin de config los embebía después en el
  APK al hacer `expo prebuild`; ese plugin se retiró en la 0.1.99 (copiaba
  sin verificar al copiar), así que hoy este paso solo produce archivos
  locales verificados — la fuente de la ruta `adb` de abajo. No hace nada
  para una app ya instalada en un dispositivo.
- **Un build dev-client ya instalado**, saltándose la descarga en la app por
  completo: empuja los archivos directo al almacenamiento privado de la app con
  `adb`. El almacenamiento de la app no es escribible directamente por `adb push`,
  así que prepara en `/sdcard` primero y usa `run-as` (solo funciona en un build
  **debuggable**, p. ej. `expo-dev-client` — un build release firmado lo rechazará):

  ```bash
  adb push primary-llm.gguf /sdcard/Download/
  adb shell run-as team.nido.app mkdir -p files/models
  adb shell run-as team.nido.app cp /sdcard/Download/primary-llm.gguf files/models/primary-llm.gguf
  ```

  Repite por asset. Dos cosas deben coincidir exactamente o `ModelManager.statusOf`
  trata el archivo como corrupto/ausente y lo borra: el **nombre de archivo**
  (`models/<name>.gguf`, según el campo `filename` de `src/models/manifest.ts`)
  y el **tamaño en bytes** (`sizeBytes` en el mismo archivo — esta es la única
  comprobación que la app hace en runtime; sha256 solo se comprueba bajo demanda,
  nada lo llama automáticamente). Vale la pena confirmarlo con `ls -la` contra el
  manifest antes de empujar, ya que un archivo re-subido o cuantizado de forma
  distinta desde Hugging Face puede diferir en tamaño silenciosamente.

## Aceleración por hardware (desde 0.1.110)

La inferencia sigue corriendo con llama.cpp (`llama.rn`), en la CPU
por defecto. Una puerta (`src/inference/accelGate.ts`) lee la lista
de dispositivos del backend al cargar: un dispositivo GPU solo se
usa si declara un Adreno 700 o más nuevo, salvo el Adreno 730 (desde la
0.1.140: con este motor su backend OpenCL puede cerrar la app al cargar,
ver `ADRENO_OPENCL_EXCLUDED`), y una GPU o un NPU que alguna vez cerró la
app al cargar no se vuelve a intentar en ese teléfono (`accelGuard.ts`), y el perfil acelerado
presupuesta sus capas descargadas desde la memoria real del aparato
(la misma guarda de presupuesto de RAM que los perfiles de CPU, con
la caché KV cobrada a 1,5 bytes por elemento por su disposición
K q8_0 / V f16 y el flash attention apagado). Si la creación del
contexto acelerado falla, corre la cascada de CPU de siempre y la
conversación queda intacta. Un NPU Hexagon (v73 o más nuevo) nunca
se elige solo: una opción experimental de Ajustes, apagada por
defecto y visible solo cuando hay un dispositivo HTP, le deja ganar
para los modelos cuyo formato declarado en el catálogo sí puede
acelerar (Q4_0 o Q8_0; el campo `quant` de cada entrada de
`src/models/manifest.ts`). El botón de medición del gestor cronometra
el modelo cargado en el dispositivo que lo ejecutó. Todavía no se
afirma ninguna cifra de aceleración: ningún aparato del proyecto
alcanza hoy el suelo de la puerta (la Tab A9+ del dueño es Adreno
619 / Hexagon v66), así que la ganancia está sin medir. El APK vuelve
a llevar los backends OpenCL y Hexagon, unos 18 MB más;
`scripts/check-apk-trims.py` tumba la compilación de release si
faltan la pareja o los activos HTP, o si el símbolo del backend
Hexagon no está definido en la biblioteca construida.

## Verificación

Cada entrada del catálogo se declara en `src/models/manifest.ts` con un `sha256` y
`sizeBytes`. `ModelManager` verifica instalaciones empaquetadas por tamaño exacto en
bytes (barato, seguro para archivos multi-GB) y puede verificar sha256 completo bajo
demanda (usado para el modelo de embeddings pequeño; un sha256 completo en JS de un
archivo multi-GB es una limitación conocida y documentada — ver `ARCHITECTURE.md`
Status). `scripts/setup-models.sh` hace la verificación sha256 autoritativa, una vez,
en la máquina de desarrollo, antes de que `expo prebuild` embeba los archivos en el
build.

## Decodificación especulativa (0.1.127, experimental)

En aparatos con 8 GiB de RAM o más, con el ajuste encendido (apagado por
defecto) y `qwen2.5-0.5b-instruct-q4km` descargado, `qwen2.5-7b-instruct-q4km`
se carga con `speculative: { type: "draft-simple", n_max: 4, p_min: 0.6 }` de
llama.rn y el 0.5B como borrador en CPU (`src/inference/speculative.ts`). Los
pesos y la KV del borrador entran en el mismo plan de carga; si con él el
modelo no conserva el mismo contexto y perfil, se carga sin él, y si llama.cpp
rechaza la pareja, el mismo perfil carga sin borrador. Medido con llama.cpp
b12445 en CPU (docs/perf/ESPECULATIVA_2026-11-28.md): 7B + 0.5B ×1,13 (×2,28
al contar, ×0,93–×1,14 en prosa), mismo texto; 1.5B + 0.5B ×0,83, así que esa
pareja no se ofrece.

## Fotos (0.1.126)

Preguntar sobre una foto usa un proyector de visión (mmproj) encima de un
modelo de lenguaje, con `initMultimodal` de llama.rn (CPU, como mucho 256 tokens
por imagen). Dos opciones firmadas, ambas opcionales:

- `lfm2-vl-450m-q4_0` (tipo `vision`, ~219 MB) + `lfm2-vl-450m-mmproj-q8_0`
  (~104 MB): cabe en un teléfono de 4 GB; responde en español e inglés (el
  portugués no figura en su ficha). Nunca se ofrece como modelo de chat: se carga
  solo para la pregunta sobre la foto, con su proyector contado en el mismo plan
  de memoria (`extraResidentBytes`), y se descarga al acabar.
- `gemma-4-e4b-it-mmproj` (~990 MB, mismo repositorio y commit de Google que la
  entrada de Gemma 4 E4B): con Gemma 4 como modelo de chat activo, su proyector se
  adjunta para la pregunta y se suelta al acabar; los tres idiomas.

La imagen elegida (selector del sistema, sin permiso nuevo) es una copia en la
caché de la app que se borra al tener la respuesta, salga bien o mal
(`src/vision/photoQuestion.ts`); el chat guarda la pregunta con la marca [Foto],
nunca la imagen.
