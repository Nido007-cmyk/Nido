> **Idioma:** [English](ATTRIBUTION.md) · Español

# ATTRIBUTION.md — NIDO

NIDO es un fork de **BOAR** (https://github.com/rferrari/boar-app),
licencia MIT, Copyright (c) 2026 aoair contributors.
El aviso de copyright y el texto de la licencia MIT se conservan en `LICENSE`.

## Qué se reutiliza de BOAR
- Motor de inferencia local (`src/inference/LlamaEngine.ts`, `src/rag/embed.ts`)
- RAG híbrido local (`src/rag/retrieve.ts`, `pure.ts`, `db.ts` — migrado a cifrado)
- Gestión de modelos y descarga reanudable (`src/models/ModelManager.ts`)
- Importador de documentos locales (`src/services/documentImporter.ts`)
- UI base: chat, drawer, temas, componentes (`src/ui/`)
- Módulos nativos: `ram-monitor`, `download-wake-lock`
- Nombres con erratas (`src/agent/instant/spelling.ts`, de su `NothingRelevant.kt`, con los sonidos del español y del portugués)

## Qué cambió en NIDO (privacidad total + agente)
- Capa de agente nueva: `src/agent/` (memoria persistente cifrada,
  herramientas locales, bucle pensar→actuar→observar)
- `src/privacy/networkAudit.ts`: auditoría de red (registro inmutable)
- Base de datos cifrada (SQLCipher + Keystore de Android); los ajustes viven en un fichero privado en el dispositivo
- `allowBackup=false`: fuera del backup de Google
- Eliminado: buscador de modelos en Hugging Face (filtraba intereses por red)
  y pantallas de desarrollo. La telemetría es solo local: tiempos y
  cuentas en la base cifrada, que nunca se envían a ningún sitio
- La entrada de voz usa Whisper base (whisper.cpp mediante `whisper.rn`) en el
  teléfono si la persona descargó su modelo (0.1.125); si no, el
  SpeechRecognizer integrado de Android con la opción de preferir offline, cuya
  disponibilidad y comportamiento sin conexión dependen del servicio del
  dispositivo
- Idiomas español y portugués además del inglés (`src/i18n/locales/`)

## Licencias de modelos y datos

La app no lleva ningún modelo de IA dentro del APK: los modelos se descargan
de quien los publica cuando los eliges, y cada uno conserva su licencia. Las
licencias de abajo se verificaron en su origen el 2026-10-14 (ver
[`docs/release/MODEL_LICENSE_AUDIT.md`](docs/release/MODEL_LICENSE_AUDIT.md)).

| Qué | Licencia | Notas |
|---|---|---|
| Qwen2.5 0.5B / 1.5B / 7B Instruct (Alibaba Qwen) | Apache-2.0 | GGUF de bartowski |
| Qwen3-0.6B (Alibaba Qwen) | Apache-2.0 | GGUF de unsloth |
| Gemma 4 E4B (Google) | Apache-2.0 | GGUF QAT oficial |
| Gemma 4 E2B (Google) | Apache-2.0 | GGUF de ggml-org, convertido desde el checkpoint QAT de Google (licencia comprobada en la fuente el 2026-12-16) |
| Kokoro-82M v1.0 (hexgrad), voz de lectura | Apache-2.0 | modelo ONNX fp16 de la release del proyecto kokoro-onnx (su código es MIT); las voces es, en y pt de onnx-community/Kokoro-82M-v1.0-ONNX (licencias comprobadas en la fuente el 2026-12-16) |
| Phi-3.5-mini-instruct (Microsoft) | MIT | GGUF de bartowski |
| Whisper base (OpenAI), dictado | MIT | GGML de ggerganov (whisper.cpp) |
| bge-small-en-v1.5 (BAAI) | MIT | GGUF de CompendiumLabs |
| multilingual-e5-small (intfloat; Wang et al., arXiv:2402.05672) | MIT, Copyright (c) Microsoft Corporation | el GGUF del release `knowledge-packs-v2` es la conversión de NIDO; el aviso MIT va en `LICENSE-ATTRIBUTION.txt` junto a él |
| LFM2.5-8B-A1B (Liquid AI) | LFM Open License v1.0 | no es Apache/MIT: el uso comercial solo se licencia a entidades con menos de 10 millones de USD de ingresos anuales (§5); redistribuirlo exige entregar copia de la licencia (§4). NIDO no lo redistribuye: la app lo descarga del repositorio de Liquid AI |

**Texto de Wikipedia (CC BY-SA 4.0).** La app *sí* lleva texto de Wikipedia:
el principio de **3.806 artículos en español, 3.855 en inglés y 3.717 en
portugués**, dentro del APK (`assets/essentials/`, leídos el 2026-12-22),
además de los paquetes opcionales que se descargan (`wiki-vital5`,
`wiki-vital5-e5`). NIDO dejó solo las introducciones, quitó pronunciaciones,
notas y restos de formato, unió las listas en frases y acortó algunas
entradas. Las versiones anteriores también podían descargar `corpus-standard`
y `corpus-full`. Texto de los colaboradores
de Wikipedia, https://www.wikipedia.org, con licencia Creative Commons
Atribución-CompartirIgual 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).
Cada entrada conserva la URL de su artículo. Los paquetes compilados por NIDO
se comparten con la misma licencia CC BY-SA 4.0 (por el «compartir igual» no
pueden ser MIT): si los compartes o adaptas, da crédito a **NIDO** (como
compilador) y a **Wikipedia**, enlaza la licencia, indica qué cambiaste y
mantén CC BY-SA 4.0. El aviso va también dentro de cada paquete (tabla
`meta`), junto a los textos integrados (`assets/essentials/ATTRIBUTION.txt`),
en `assets/packs/ATTRIBUTION.txt` y en los archivos
`LICENSE-ATTRIBUTION.txt` / `ATTRIBUTION.txt` de los releases. NIDO no está
afiliado a la Fundación Wikimedia ni cuenta con su respaldo.


**Paquetes de guías propios de NIDO (CC BY 4.0).** El APK lleva también los
nueve paquetes de conocimiento escritos por NIDO: Esencial (primeros auxilios,
salud, desastres, supervivencia), Local (números de emergencia y alertas por
país, cada dato con su fuente oficial y su fecha), Niños y Bebés, Crisis, Sin
Servicios, Hogar Seguro, Desastres, Campo y Animales, y Viaje, en
`assets/bundled-packs/` (los dos primeros desde la 0.1.95). Tienen licencia CC BY 4.0: si los
compartes o adaptas, cita a **NIDO**. Son los mismos archivos publicados en
los releases `knowledge-packs`, y la app
comprueba cada uno contra el catálogo firmado antes de usarlo.
**Datos de mapa de OpenStreetMap (ODbL 1.0).** Los mapas sin red (Mapa y
brújula) se dibujan con datos de OpenStreetMap: © colaboradores de
OpenStreetMap, disponibles con la Open Database License 1.0
(https://www.openstreetmap.org/copyright). Las imágenes de cada pack son una
obra producida («Produced Work») por NIDO con `scripts/build-map-pack.py`; el
aviso viaja dentro de cada pack (tabla `metadata`, `attribution` y
`license`), en el archivo `map-<id>-LICENSE-ATTRIBUTION.txt` que va junto a él
en el release y en pantalla: la app enseña siempre «© colaboradores de
OpenStreetMap» sobre el mapa y abre los créditos completos al tocarlo. NIDO
no está afiliado a la OpenStreetMap Foundation ni cuenta con su respaldo. Ver
[`docs/es/MAPS.md`](docs/es/MAPS.md).

**Frases de prueba del dictado (CC BY 4.0).** `eval/dictation/results.json` cita
120 frases de FLEURS (Google, https://huggingface.co/datasets/google/fleurs,
CC BY 4.0) junto a lo que el dictado escribió con cada una. Están solo en el
repositorio, no en la app, y no se incluye ninguna grabación.

**Software de terceros.** Los paquetes npm que se compilan dentro de la app y
los textos de sus licencias están en
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md), y la misma lista se puede
leer dentro de la app (Acerca de → Licencias).

## Adaptado de las entradas de la bounty poidh #31 (2026-10-31)

Ideas y algoritmos adaptados — reimplementados en el TypeScript propio
de NIDO, sin código copiado literal — de la entrada ganadora y las
finalistas de la bounty poidh #31 («Build the Best Offline AI Research
App for Android»), reunidos con sus licencias verificadas en la fuente:

| Qué | Origen | Licencia | Dónde vive en NIDO |
|---|---|---|---|
| Post-chequeo de citas: las cifras de una respuesta tienen que salir de la evidencia, con su redondeo y escala honestos («16,4 millones» por 16.431.599) | Commonplace de 0xPD33 (`citations.rs`, `evidence.rs`) | Apache-2.0 | `src/rag/evidenceNumbers.ts`, usado por `src/rag/grounding.ts` |
| Evidencia primero: la tarjeta de la fuente principal, con su frase que mejor responde, encima de la respuesta; un color por fuente compartido por sus marcadores de cita | Commonplace de 0xPD33 (`AnswerViews.kt`, `evidence.rs`) | Apache-2.0 | `src/rag/evidenceCard.ts`, `src/ui/components/EvidenceFirstCard.tsx`, `src/ui/components/sourceColors.ts` |
| Emergencia primero + puerta léxica de salud: una emergencia tecleada a mitad de generación la interrumpe y la responden las rutas fijas al instante; una pregunta de salud sin pasaje de un pack de salud cae a un texto seguro fijo, nunca a la memoria del modelo | Field Atlas de 0x94t3z (`docs/emergency.md`) y el fork LabRat de r4topunk (patrón descrito en su README) | Apache-2.0 / MIT | `src/routing/emergencyGate.ts`, cableado en `src/ui/ChatScreen.tsx` |
| Escalera de memoria + CrashGuard: la carga planifica el contexto mayor que cabe en el dispositivo en vez de rechazar, y una carga que nunca se confirmó reduce el siguiente presupuesto (factores 1 → 0,8 → 0,65 → 0,5) | Bivouac de Wolverr (`MemoryPlanner.kt` y su nota del CrashGuard) | MIT | `src/inference/memoryLadder.ts`, cableado en `src/inference/LlamaEngine.ts` |
| Evaluación ciega contra la frontera como práctica instalada: un conjunto sellado, respuestas de referencia de la frontera con búsqueda web, un juez ciego y ratios por tipo de pregunta con los límites declarados | Commonplace de 0xPD33 (`EVAL.md`, `baseline.py`) y Field Atlas de 0x94t3z (`evaluation.md`); práctica de comparación por parejas con intervalos de Bivouac de Wolverr (`EVAL.md`) | Apache-2.0 / MIT | `docs/BLIND_EVAL.md`, `src/eval/blindSet.ts`, `src/eval/blindReferences.ts`, `src/eval/blindRun.run.test.ts` |
| Ficha de edición de packs junto a la firma: cada construcción registra la edición de la fuente y su bloqueo, derechos, idiomas, recuentos, huellas del paquete y normalizada de los registros, limitaciones conocidas y los casos de recuperación versionados de la edición; las fichas incompletas se marcan borrador, nunca listas | Blobs de nonomnonom (el estándar de catálogo de corpus en `corpus/README.md`) | Apache-2.0 | `scripts/lib/pack-edition-lib.mjs`, cableado en `scripts/build-knowledge-pack.mjs`; descriptores en `knowledge-packs/*/edition.json`; `docs/KNOWLEDGE_PACKS.md` |
| Política de adjuntos y diseño de OCR: el tipo de un fichero se decide por sus propios bytes, y el reconocimiento de texto en el aparato (Tesseract) queda con su costura puesta para que un PDF escaneado nombre su causa en vez de importarse vacío; el módulo nativo está diseñado, aún no construido (el bloqueo, en el documento de diseño) | Field Atlas de 0x94t3z (`AttachmentPolicy.kt`, `docs/attachments.md`) | Apache-2.0 | `src/services/attachmentPolicy.ts`, `src/services/ocr.ts`, `docs/OCR_DESIGN.md` |
| Caja de comprobación de fuentes: en la ruta cuyas cifras llegan al usuario sin juzgar, las cifras que contradicen a una fuente (mismo tema, misma unidad, otro valor, aproximaciones declaradas permitidas) se señalan bajo la respuesta citando la frase de la propia fuente | AndroidLM de sandraschi (la ruta `source-check` de su README) y Field Atlas de 0x94t3z (la comprobación de cifras medida en su evaluación) | Apache-2.0 | `src/rag/sourceCheck.ts`, notas en `src/ui/components/SourceFootnotes.tsx` |
| Publicación atómica en el constructor de packs: el pack y sus JSON laterales se construyen sobre un hermano `.tmp` y se renombran sobre el destino solo cuando están completos, así que una construcción fallida nunca destruye la edición buena de esa ruta | Blobs de nonomnonom (la regla de construcción del corpus en `corpus/README.md`) | Apache-2.0 | `scripts/lib/knowledge-pack-lib.mjs` (ayudantes de publicación), cableado en `scripts/build-knowledge-pack.mjs` |
| Minería de acrónimos de las guías: los pares acrónimo↔definición que las propias guías declaran se minan en un informe de variantes de búsqueda candidatas para el carril de packs (minar no es registrar; la puerta de recuperación juzga antes de que ninguna variante se publique) | Bivouac de Wolverr (su método de minería de alias) | MIT | `scripts/lib/acronym-lib.mjs`, `scripts/mine-guide-acronyms.mjs`, informe en `docs/ACRONYM_MINING.md` |

## ¿Usas código de NIDO? Conserva el aviso

NIDO tiene licencia MIT. Puedes usarlo, copiarlo, modificarlo y distribuirlo.
La única condición de la licencia MIT es incluir el aviso de copyright y el
aviso de permiso en todas las copias o partes sustanciales:

> Copyright (c) 2026 NIDO contributors

En la práctica: conserva el archivo `LICENSE` (que también lleva el aviso de
BOAR, "Copyright (c) 2026 aoair contributors") y los encabezados de cada
archivo.

Trabajo original de NIDO (no heredado de BOAR):
- Capa P2P: `src/p2p/` — emparejamiento Bluetooth, handshake cifrado,
  protocolo de negociación, transporte nativo (`modules/nido-p2p`)
- Capa de agente: `src/agent/` — memoria persistente, herramientas locales,
  bucle del agente
- Endurecimiento de privacidad: cifrado SQLCipher, `allowBackup=false`,
  auditoría de red (`src/privacy/networkAudit.ts`)
- Auto-conocimiento (grounding): `src/rag/selfKnowledge.ts`
- Backup/restore: `src/security/backup.ts`
- i18n con español primero y la identidad visual/marca NIDO

Si haces fork de NIDO o reutilizas porciones sustanciales, un crédito visible
como "Basado en [NIDO](https://github.com/Nido007-cmyk/Nido)" no lo exige la
licencia, pero lo agradecen quienes lo construyeron.
