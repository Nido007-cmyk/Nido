/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { getAvailableMemory, getDeviceTotalRamBytes, getMemoryInfo, getProcessorCount } from "ram-monitor";

/**
 * NIDO's RAM pre-flight for native model loads — pure and unit-testable.
 *
 * Idea adopted from BOAR's `estimateFit` (fail with a clear message instead
 * of an OOM crash), but the estimate itself is ours, derived from the
 * transformer/llama.cpp memory model rather than the upstream project's flat 1.15x factor:
 *
 *   working set = weights (mmap'd, hot) + KV cache (computed) + compute buffers
 *
 * - Weights: with `use_mlock: false` llama.cpp mmaps the GGUF and pages
 *   weights in on demand — but generation touches every layer on every
 *   token, so the resident hot set converges to the full file size for a
 *   dense model. Counting the full file is the conservative, correct term.
 * - KV cache: exact formula — 2 (K and V) x nLayer x nCtx x nKvHeads x
 *   headDim x 2 bytes (llama.cpp keeps the KV cache in fp16 by default).
 *   For the bundled default (Qwen2.5-1.5B, n_ctx 4096): 112 MiB.
 * - Compute buffers: llama.cpp's per-context graph/compute allocation,
 *   roughly proportional to context length. 256 MiB at n_ctx 4096 is a
 *   deliberately conservative allowance (over- rather than under-estimates).
 *
 * Sanity check against the old 1.15x heuristic for the default model
 * (0.92 GiB file, n_ctx 4096): 0.92 + 0.11 + 0.26 = 1.28 GiB ~= 1.40x file
 * size. The old factor *under*-estimated by ~20% — the dangerous direction
 * for a pre-flight, which is why it was replaced.
 *
 * Validation against our own device benchmark (internal device benchmark, 2026-09):
 * Qwen2.5-1.5B measured ~1.6 GB steady-state process RSS on a physical
 * phone. This module estimates ~1.28 GiB for the model's own working set;
 * the gap is the app's baseline RSS, which the pre-flight subtracts live
 * from the ram-monitor reading rather than estimating. Same order of
 * magnitude, erring to the conservative side.
 *
 * What this deliberately does NOT do:
 * - It is a pre-flight, not a guarantee: the OS may still kill under
 *   sudden pressure. It turns "cryptic native crash" into "clear message".
 * - Joint reservation of several engines. Since 2026-11-08 ChatScreen no
 *   longer loads the LLM and the embedding engine together (it loads the
 *   embedding at startup and the LLM on the first message), and
 *   withNativeLoadGate runs one initLlama at a time in the whole process,
 *   so each pre-flight reads an RSS that already includes the engine
 *   loaded before it. Nothing reserves memory
 *   ahead for a load that has not started yet.
 */

export interface RamSnapshot {
  totalRamBytes: number;
  rssBytes: number;
  /**
   * 2026-11-06: lo que el sistema tiene libre AHORA (availMem) y el nivel en
   * que Android empieza a cerrar apps (threshold). Opcional: builds nativos
   * anteriores no lo leen y entonces manda solo la cuenta por la RAM total.
   */
  availBytes?: number;
  lowMemThresholdBytes?: number;
  /** Memoria que se libera antes de cargar (el modelo que se va a sustituir). */
  releasableBytes?: number;
  /**
   * 0.1.85 (defecto 2026-11-08, tercera vuelta): la lectura en vivo NO
   * llegó — el build nativo no la trae o falló al leerla — y la foto
   * decide solo por la RAM total. Lo marca readRamSnapshot, el único
   * que sabe que la lectura faltó; los veredictos no cambian (la
   * cuenta sin término en vivo es la histórica), pero un rechazo con
   * esta marca queda registrado con su causa distinguible en el
   * instrumento en vez de pasar por «memoria insuficiente» a secas.
   */
  liveReadMissing?: boolean;
}

/**
 * Margen sobre el nivel en que Android cierra apps: cargar un modelo no
 * llega de golpe y el resto del teléfono sigue pidiendo memoria mientras.
 */
export const LIVE_MARGIN_BYTES = 256 * 1024 * 1024;

/**
 * 0.1.120 (foto del dueño, Tab A9+, 16/11): el modelo de búsqueda de
 * 173 MB se rechazaba con 624 MB libres (624 − 216 umbral − 256 margen =
 * 152). Un margen fijo de 256 MiB es mayor que la propia carga cuando la
 * carga es pequeña, y además el modelo de búsqueda no tiene el peldaño
 * de emergencia que sí tienen los de chat. El margen pasa a ser la mitad
 * de la carga, entre 64 y 256 MiB: una carga de 512 MiB o más sigue con
 * los 256 de siempre; una pequeña lleva un
 * margen a su medida. El umbral de Android se sigue restando entero.
 *
 * Solo lo pide quien carga algo pequeño y sin peldaño de emergencia (el
 * modelo de búsqueda, opts.proportionalMargin en checkRamBudget): los
 * modelos de chat siguen byte a byte con los 256 MiB y su escalera.
 */
export const LIVE_MARGIN_MIN_BYTES = 64 * 1024 * 1024;

export function liveMarginFor(neededBytes: number): number {
  const half = Math.max(neededBytes, 0) / 2;
  return Math.min(LIVE_MARGIN_BYTES, Math.max(LIVE_MARGIN_MIN_BYTES, half));
}

export interface ContextSpec {
  /** On-disk GGUF size in bytes (0 when unknown — estimate degrades gracefully). */
  fileSizeBytes: number;
  /** Context length the engine will be initialized with. */
  nCtx: number;
  /** Transformer architecture, for the KV-cache term. Defaults to the
   *  bundled default model's profile (Qwen2.5-1.5B: 28 layers, GQA 2 KV
   *  heads, head dim 128). Override when the manifest knows better. */
  nLayer?: number;
  nKvHeads?: number;
  headDim?: number;
  /** Output rows the engine materializes logits for per decode call.
   *  Defaults to 1: the standard completion path requests logits only on
   *  the last position (see estimateLogitsBytes). */
  nLogitRows?: number;
  nVocab?: number;
  /**
   * Bytes per KV-cache element for the profile being evaluated.
   * Defaults to 2 (fp16, llama.cpp's default). The kv-q8 profile loads
   * with cache_type_k/v = q8_0: ONE byte per element, half the KV term.
   * The pre-flight must charge the profile it is actually about to try
   * (defect 2026-11-08 calibration): charging fp16 while loading q8_0
   * over-charges every rung of the ladder on small devices.
   */
  kvBytesPerElement?: number;

  /**
   * Micro-batch the load will run with (batchForRam's pick for this
   * device class). The compute term's dominant piece is proportional
   * to n_ubatch (see estimateComputeBytes); when the caller knows the
   * batch, the term charges it instead of the flat 4096/256 allowance.
   * Unknown (undefined) keeps the historic flat allowance untouched.
   */
  nUbatch?: number;
}

export interface RamEstimate {
  weightsBytes: number;
  kvCacheBytes: number;
  computeBytes: number;
  /** Logits output buffer (output rows × n_vocab × 4B; 1 row by default). */
  logitsBytes: number;
  totalBytes: number;
}

export interface BudgetVerdict extends RamEstimate {
  /** False when loading would likely OOM — the caller should refuse with a clear message. */
  fits: boolean;
  availableBytes: number;
  totalRamBytes: number;
}

const MiB = 1024 * 1024;
const GiB = 1024 * 1024 * 1024;

/** llama.cpp's default KV-cache element type is fp16. */
const KV_BYTES_PER_ELEMENT = 2;

/** Architecture used when the caller does not declare one (Qwen2.5-1.5B). */
const DEFAULT_ARCH = { nLayer: 28, nKvHeads: 2, headDim: 128 };

/** q8_0 KV cache (the kv-q8 load profile): one byte per element. */
export const KV_Q8_BYTES_PER_ELEMENT = 1;

/**
 * VEL-5 (0.1.110): la KV del perfil acelerado — K en q8_0 (1 byte) y
 * V en f16 (2 bytes). La fórmula del estimador multiplica por 2 (K y
 * V) el coste por elemento, así que el valor que la representa es la
 * media de los dos tipos: 1,5 bytes. Cobrarla a f16 entera (2)
 * sobre-cargaría el perfil; cobrarla a q8_0 (1) lo infra-cargaría —
 * la dirección peligrosa para un pre-flight.
 */
export const KV_ACCEL_BYTES_PER_ELEMENT = 1.5;

/**
 * Conservative allowance for llama.cpp's per-context compute/graph buffers
 * at n_ctx 4096, scaled linearly with context length. Deliberately an
 * over-estimate: for a pre-flight, firing early is annoying, firing late is
 * a crash.
 *
 * What the flat allowance is made of (llmInitParamsForProfile's own
 * comment in LlamaEngine.ts): the decode logits buffer is
 * n_ubatch × n_vocab × 4 B — ~149 MiB at n_ubatch 256 with Qwen2.5's
 * 152064 vocabulary — and the rest (~107 MiB) is the graph/KV compute
 * workspace. When the caller declares the n_ubatch the load will
 * actually use (batchForRam already picks 128 on ≤3.5 GiB devices and
 * 192 on ≤4.5 GiB), the term charges that buffer at its real size
 * instead of the 256 default (calibration 2026-11-08): charging the
 * 256-class buffer on a device that will run 128 double-counts memory
 * the load will never allocate.
 *
 * Anchor choice, settled against Grok's patch set the same day: his
 * version scaled the ~149 MiB alone (149 × nUbatch/256), i.e. only
 * the decode-logits buffer. But this estimator already charges the
 * output-row logits as a SEPARATE term, so anchoring on 149 MiB
 * would drop the ~107 MiB of graph workspace from the cost entirely
 * and under-estimate — the dangerous direction for a pre-flight.
 * This formula anchors on the full 256 MiB constant and moves only
 * its batch-proportional component; at n_ubatch 256 it reproduces
 * the historic constant exactly.
 */
const COMPUTE_BUFFER_BYTES_AT_4K_CTX = 256 * MiB;
const COMPUTE_UBATCH_REF = 256;
const COMPUTE_VOCAB_REF = 152064;
const COMPUTE_FIXED_BYTES =
  COMPUTE_BUFFER_BYTES_AT_4K_CTX - COMPUTE_UBATCH_REF * COMPUTE_VOCAB_REF * 4;

function estimateComputeBytes(nCtx: number, nUbatch?: number, nVocab?: number): number {
  const ctx = Math.max(nCtx, 0);
  if (nUbatch === undefined || !Number.isFinite(nUbatch) || nUbatch <= 0) {
    return Math.ceil((COMPUTE_BUFFER_BYTES_AT_4K_CTX * ctx) / 4096);
  }
  const perCtx = COMPUTE_FIXED_BYTES + nUbatch * (nVocab ?? COMPUTE_VOCAB_REF) * 4;
  return Math.ceil((perCtx * ctx) / 4096);
}

/**
 * Logits term. The 2026-10-09 fix charged n_batch × n_vocab × 4B (~297 MiB
 * at n_batch 512, vocab 152064) on the premise that llama.cpp allocates
 * full-vocab logits for every position in the batch. That premise is false
 * for the path NIDO runs: llama.rn's standard completion decodes through
 * llama_batch_get_one, which — in the vendored source's own words
 * (cpp/rn-completion.cpp) — "only requests logits/embeddings on the LAST
 * position"; the all-positions variant exists only for continuous-latent
 * TTS, which NIDO does not use. Device evidence agrees: on the owner's
 * 3.3 GB tablet, Qwen3-0.6B sessions peaked at 743-760 MB for the WHOLE
 * process while this estimator charged 1.003 GiB for the model alone at
 * the ladder floor — the phantom term (0.290 GiB) exceeds the entire gap,
 * and stacked with the 0.1.78 live-availMem term it made every model
 * un-loadable on that tablet (defect 2026-11-08). Charge the rows the
 * engine actually produces: one output row per decode by default.
 */
function estimateLogitsBytes(nRows: number, nVocab: number): number {
  return Math.max(nRows, 0) * Math.max(nVocab, 0) * 4;
}

/**
 * Headroom reserved for the Android system and background apps — a policy
 * constant, not a measurement. Intentionally strict on small devices: an
 * OOM kill loses the user's session with no recovery path, so the check
 * errs toward refusing a load that would leave the system gasping.
 *
 * Exported so the RAM-based default-model selection (src/models/defaultModel.ts)
 * uses the same policy number as the load-time pre-flight instead of
 * hardcoding its own copy.
 */
export const SYSTEM_HEADROOM_BYTES = 2 * GiB;

/** Exact KV-cache footprint for one llama.cpp context. */
export function estimateKvCacheBytes(
  nLayer: number,
  nCtx: number,
  nKvHeads: number,
  headDim: number,
  bytesPerElement: number = KV_BYTES_PER_ELEMENT
): number {
  return 2 * nLayer * nCtx * nKvHeads * headDim * bytesPerElement;
}

/**
 * 0.1.121 (etapa 1): llama.rn guarda instantáneas del estado entre turnos
 * en los modelos híbridos/recurrentes y de ventana deslizante (en el
 * catálogo: LFM2.5 y los dos Gemma 4), hasta `state_cache_budget_mb` (160 MiB por
 * defecto; nada en los de atención pura). NIDO no lo fijaba: quedaba el
 * valor de fábrica. En aparatos de 6 GiB o menos se fija en 64 MiB (96 MiB
 * menos de memoria); por encima, los 160 de fábrica.
 *
 * Por qué no se suma aparte en la estimación: el `arch` de esos
 * modelos (firmado en el catálogo) ya es una cota alta de su KV — el
 * LFM2.5 cuenta sus 24 capas cuando solo 6 tienen KV (~144 MiB de holgura
 * a 4096) y el Gemma 4 E4B cuenta sus 42 capas a contexto completo cuando la
 * mayoría usan ventana de 512. El Gemma 4 E2B (2026-12-16) igual: cuenta
 * sus 35 capas a contexto completo y head dim 320, y a 4096 deja más de
 * 64 MiB de holgura aun sin contar su KV compartida (prueba en
 * ramBudget.test.ts); por debajo de 4096 esa holgura depende, como en el
 * E4B, de que llama.cpp comparta la KV de sus últimas capas. En aparatos
 * de 6 GiB o menos esa holgura cubre los 64 MiB; en los grandes, el
 * LFM2.5 queda unos 16 MiB corto frente a los 160 (144 de holgura a 4096)
 * y el E2B, en la cuenta sin KV compartida, unos 69 (91 de holgura), los
 * dos dentro de los 256 MiB del margen en vivo.
 * Cambiar el `arch` exige volver a firmar el catálogo con la clave del
 * dueño.
 *
 * 0.1.123 (auditoría, BAJA): esa holgura crece con el contexto (la del
 * LFM2.5 son ~36 MiB por cada 1024 tokens) y la justificación de arriba
 * solo cuadraba a 4096: a 1024, el peldaño de emergencia de los aparatos
 * de ≤4 GiB, la holgura era ~36 MiB frente a un tope fijo de 64. Ahora el
 * tope escala con el contexto cargado por debajo de 4096 (64 × n/4096 en
 * aparatos de ≤6 GiB: 16 MiB a 1024, 32 a 2048), con un suelo de 8 MiB, y
 * queda dentro de la holgura en cada peldaño. Por encima de 4096 no sube.
 */
const GIB_BYTES = 1024 * 1024 * 1024;
export const STATE_CACHE_SMALL_MB = 64;
export const STATE_CACHE_DEFAULT_MB = 160;

export const STATE_CACHE_FLOOR_MB = 8;
export const STATE_CACHE_REFERENCE_CTX = 4096;

export function stateCacheBudgetMb(totalRamBytes: number | null | undefined, nCtx?: number | null): number {
  const policy =
    !totalRamBytes || !Number.isFinite(totalRamBytes) || totalRamBytes <= 0
      ? STATE_CACHE_DEFAULT_MB
      : totalRamBytes <= 6 * GIB_BYTES
        ? STATE_CACHE_SMALL_MB
        : STATE_CACHE_DEFAULT_MB;
  if (nCtx === undefined || nCtx === null || !Number.isFinite(nCtx) || nCtx <= 0 || nCtx >= STATE_CACHE_REFERENCE_CTX) {
    return policy;
  }
  return Math.max(STATE_CACHE_FLOOR_MB, Math.round((policy * nCtx) / STATE_CACHE_REFERENCE_CTX));
}

export function estimateContextBytes(spec: ContextSpec): RamEstimate {
  const nLayer = spec.nLayer ?? DEFAULT_ARCH.nLayer;
  const nKvHeads = spec.nKvHeads ?? DEFAULT_ARCH.nKvHeads;
  const headDim = spec.headDim ?? DEFAULT_ARCH.headDim;
  const weightsBytes = Math.max(spec.fileSizeBytes, 0);
  const kvCacheBytes = estimateKvCacheBytes(
    nLayer,
    spec.nCtx,
    nKvHeads,
    headDim,
    spec.kvBytesPerElement ?? KV_BYTES_PER_ELEMENT
  );
  const computeBytes = estimateComputeBytes(spec.nCtx, spec.nUbatch, spec.nVocab);
  // Logits: one output row by default (last position only — see
  // estimateLogitsBytes). Vocab default: Qwen2.5 152064.
  const logitsBytes = estimateLogitsBytes(spec.nLogitRows ?? 1, spec.nVocab ?? 152064);
  return {
    weightsBytes,
    kvCacheBytes,
    computeBytes,
    logitsBytes,
    totalBytes: weightsBytes + kvCacheBytes + computeBytes + logitsBytes,
  };
}

/**
 * Pure budget check against a RAM snapshot. Returns null when the snapshot
 * carries no usable readout (totalRamBytes <= 0) — the caller must then skip
 * the check (fail open when blind) rather than block loading on missing data.
 *
 * `opts.emergencyLive` (0.1.85, vía del peldaño de emergencia — ver
 * planContext en memoryLadder.ts): SOLO para juzgar el peldaño de
 * emergencia, el término en vivo usa el availMem CRUDO (más el crédito
 * liberable), sin restar el threshold del sistema ni LIVE_MARGIN_BYTES.
 * Motivo (foto del dueño, 2026-11-08 19:54): en el último peldaño las
 * dos restas apiladas — 472 MiB sobre 842 libres — rechazaban un modelo
 * cuyo proceso entero medido ronda 600 MB con 842 MiB libres reales;
 * el threshold es una marca de agua sobre el propio availMem, no un
 * consumo, y el margen es conservadurismo sin calibrar. En el suelo,
 * la red que queda es la de siempre: la descarga por presión del
 * sistema (fase 5) y el CrashGuard si la carga muere. Sin esta opción
 * la fórmula es byte a byte la de la 0.1.84.
 */
export function checkRamBudget(
  spec: ContextSpec,
  snapshot: RamSnapshot,
  opts?: { emergencyLive?: boolean; proportionalMargin?: boolean },
): BudgetVerdict | null {
  if (snapshot.totalRamBytes <= 0) return null;
  const estimate = estimateContextBytes(spec);
  // Crédito simétrico (defecto 2026-11-08, segunda vuelta): lo que el
  // modelo saliente libera ANTES de cargar el entrante cuenta en los
  // DOS términos. Hasta aquí releasableBytes solo entraba en el término
  // en vivo, y byTotal — el que manda en aparatos justos — seguía
  // restando el RSS completo con el saliente residente, contra lo que
  // el comentario F2-2026-10-06 de LlamaEngine.loadNow ya anunciaba
  // («se resta la huella estimada del modelo actual del RSS»). El
  // crédito solo lo construye ese camino (carga con un residente
  // distinto); una carga en frío no lo trae y no cambia nada.
  const releasable = Math.max(snapshot.releasableBytes ?? 0, 0);
  const byTotal =
    snapshot.totalRamBytes - Math.max(snapshot.rssBytes - releasable, 0) - SYSTEM_HEADROOM_BYTES;
  // 2026-11-06 (prueba física, tableta de 3,3 GB): la cuenta por la RAM
  // total dejó cargar un modelo que agotó la memoria con otras apps
  // abiertas. Con la lectura en vivo, manda la menor de las dos.
  // F-PC62 (paquete de arreglos del móvil, §2): la guarda es el
  // predicado de existencia, no el de positividad. Una lectura en
  // vivo de 0 (o negativa) EXISTE y manda ella: tratarla como
  // ausente presupuestaba por la RAM total y daba por cabido un
  // modelo que no cabe justo en el aparato más justo. El suelo
  // de availableBytes (Math.max(…, 0)) cobra las negativas.
  const live =
    snapshot.availBytes !== undefined
      ? opts?.emergencyLive
        ? snapshot.availBytes + releasable
        : snapshot.availBytes +
          releasable -
          (snapshot.lowMemThresholdBytes ?? 0) -
          (opts?.proportionalMargin ? liveMarginFor(estimate.totalBytes) : LIVE_MARGIN_BYTES)
      : Number.POSITIVE_INFINITY;
  const availableBytes = Math.max(Math.min(byTotal, live), 0);
  return {
    ...estimate,
    fits: estimate.totalBytes <= availableBytes,
    availableBytes,
    totalRamBytes: snapshot.totalRamBytes,
  };
}

/**
 * Reads the live RAM snapshot from the native ram-monitor module.
 * Best-effort: returns null when the native readouts are unavailable.
 */
export function readRamSnapshot(): RamSnapshot | null {
  try {
    const totalRamBytes = getDeviceTotalRamBytes();
    if (totalRamBytes <= 0) return null;
    let live: ReturnType<typeof getAvailableMemory> = null;
    try {
      // Aparte: un build o un doble de pruebas sin la lectura en vivo no
      // debe dejar el pre-flight ciego.
      live = getAvailableMemory();
    } catch {
      live = null;
    }
    return {
      totalRamBytes,
      rssBytes: getMemoryInfo().rssBytes,
      ...(live
        ? { availBytes: live.availBytes, lowMemThresholdBytes: live.thresholdBytes }
        : { liveReadMissing: true }),
    };
  } catch {
    return null;
  }
}

/**
 * P-03 (auditoría de rendimiento 2026-11-01): hilos de generación
 * según los núcleos reales del aparato. Hasta aquí el default era la
 * constante 4 sin mirar el aparato: en uno de 4 núcleos, 4 hilos
 * nativos se disputan el procesador con Hermes, la UI y el sistema;
 * en uno ancho, sus núcleos sobraban. La política es pura y de
 * suelo/techo duros (2 y 6), porque `availableProcessors()` puede
 * sobrecontar en aparatos virtualizados o muy viejos y porque en
 * big.LITTLE más hilos que núcleos útiles solo añade contención.
 *
 * Sin sonda (null, o una lectura rota) manda el 4 de siempre: cero
 * cambio de conducta en builds sin la función nativa. La clase 7–8
 * nace con 4 — la de la Tab A9+ (SD 695: 2×A78 + 6×A55) — y solo la
 * curva de tok/s medida en el aparato podrá subirla a 5–6 después;
 * esta función no la promete.
 */
export function defaultThreadsForCores(cores: number | null): number {
  if (cores === null || !Number.isFinite(cores) || cores <= 0) return 4;
  if (cores <= 4) return 2;
  if (cores <= 6) return 3;
  if (cores <= 8) return 4;
  return 6;
}

/**
 * Escalera de lote por RAM (optimización 2026-11-08, fase 2 del
 * paquete): el búfer de cómputo de llama.cpp se dimensiona con
 * n_ubatch (ver el comentario de llmInitParamsForProfile en
 * LlamaEngine.ts: a 256 son ~149 MiB con el vocabulario de Qwen2.5;
 * a 128, la mitad). En aparatos de poca RAM ese búfer compite con
 * los pesos y la KV por el mismo disponible del pre-flight, así que
 * la clase pequeña nace con el lote reducido y la mediana con uno
 * intermedio; la clase ancha conserva el de siempre. Bajo presión
 * del aparato (batería o temperatura, fase 3) el techo puede bajar
 * más, hasta 128: presión manda sobre la clase.
 *
 * Pura y con los bordes exactos testeados: ≤3,5 GiB → 128/128;
 * ≤4,5 GiB → 192/192; resto → 256/256. Sin lectura (null o basura),
 * el lote de siempre: cero cambio de conducta a ciegas.
 *
 * 2026-12-23: n_batch es siempre igual a n_ubatch. llama.rn solo mira si
 * se pidió parar entre trozos de n_batch, y un trozo del doble hacía
 * esperar el doble a Parar sin leer más rápido (medida en
 * LlamaEngine.ts, junto a LLM_N_BATCH).
 */
export function batchForRam(
  totalRamBytes: number | null,
  pressureUbatchCap?: number | null,
): { nBatch: number; nUbatch: number } {
  let nUbatch = 256;
  if (totalRamBytes !== null && Number.isFinite(totalRamBytes) && totalRamBytes > 0) {
    if (totalRamBytes <= 3.5 * GiB) nUbatch = 128;
    else if (totalRamBytes <= 4.5 * GiB) nUbatch = 192;
  }
  if (pressureUbatchCap !== null && pressureUbatchCap !== undefined && pressureUbatchCap > 0) {
    nUbatch = Math.min(nUbatch, pressureUbatchCap);
  }
  return { nBatch: nUbatch, nUbatch };
}

/** Lee los núcleos vía ram-monitor; null si la sonda no está o falla. */
export function readProcessorCount(): number | null {
  try {
    return getProcessorCount();
  } catch {
    return null;
  }
}

/** "1.3" style GiB formatting for user-facing diagnostics. */
/**
 * El pre-flight rechazó cargar un modelo por memoria. El mensaje en inglés
 * queda para los registros; la pantalla lo cuenta en el idioma de la app
 * con estas cifras (formatRamBudgetError en src/ui/ramBudgetMessage.ts).
 */
export class RamBudgetError extends Error {
  readonly code = "ram_budget";
  readonly needBytes: number;
  readonly freeBytes: number;
  readonly totalBytes: number;
  /** Contexto: de cuánto a cuánto se bajó para intentar que cupiera (o null). */
  readonly steppedFrom: number | null;
  readonly steppedTo: number | null;
  /** Presupuesto reducido tras un cierre por memoria (0–1), o null. */
  readonly crashSafety: number | null;
  // Campos escritos uno a uno: Node lee este fichero sin compilar (scripts/usb-setup.mjs)
  // y desde la versión 26 no acepta «constructor(readonly x)».
  constructor(message: string, needBytes: number, freeBytes: number, totalBytes: number, steppedFrom: number | null, steppedTo: number | null, crashSafety: number | null) {
    super(message);
    this.needBytes = needBytes;
    this.freeBytes = freeBytes;
    this.totalBytes = totalBytes;
    this.steppedFrom = steppedFrom;
    this.steppedTo = steppedTo;
    this.crashSafety = crashSafety;
    this.name = "RamBudgetError";
  }
}

export function isRamBudgetError(e: unknown): e is RamBudgetError {
  return !!e && typeof e === "object" && (e as { code?: unknown }).code === "ram_budget";
}

export function toGb(bytes: number): string {
  return (bytes / GiB).toFixed(1);
}
