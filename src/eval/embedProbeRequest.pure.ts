/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Captura de las sondas de embeddings EN EL TELÉFONO, con el motor real
 * (llama.rn), para la puerta de compatibilidad de embeddings
 * (src/rag/embeddingCompat.ts, scripts/check-embedding-compat.mjs).
 *
 * Auditoría de la 0.1.143: la puerta se alimentaba solo de
 * scripts/embed-probes.mjs, que incrusta con node-llama-cpp (la vía de
 * escritorio que construye los paquetes). Al subir el pin de llama.rn,
 * esa captura no cambiaba —node-llama-cpp no se toca— y la puerta pasaba
 * siempre con coseno 1, sin haber medido nunca el motor que se subía.
 * La captura del teléfono la pide scripts/embed-probes-device.mjs por adb
 * (como scripts/eval-device.mjs) a una build de desarrollo; la app la
 * atiende en embedProbeRequest.ts. Aquí, el formato, sin módulos nativos.
 */

export interface EmbedProbeRequest {
  requestId: string;
  /** Prefijo que se antepone a cada sonda ("" para bge-small, "passage: " para e5). */
  prefix: string;
}

export type EmbedProbeState = "running" | "done" | "failed";

export interface EmbedProbeStatus {
  requestId: string;
  state: EmbedProbeState;
  updatedAt: number;
  completed?: number;
  total?: number;
  /** Ruta del resultado relativa al directorio de datos de la app, para `run-as <pkg> cat`. */
  resultPath?: string;
  error?: string;
}

/** El fichero que deja el CLI en files/eval/requests/. Distinto del de la evaluación. */
export const EMBED_PROBE_PENDING_FILE = "embed-probes.pending.json";

/** Motor que produjo los vectores: la puerta no compara capturas de motores distintos. */
export const DEVICE_PROBE_ENGINE = "llama.rn";

const REQUEST_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_PREFIX = 32;

export function parseEmbedProbeRequest(json: string): EmbedProbeRequest {
  const raw = JSON.parse(json);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("request must be a JSON object");
  if (typeof raw.requestId !== "string" || !REQUEST_ID_RE.test(raw.requestId)) {
    throw new Error("requestId must be 1-64 lowercase letters, digits or dashes");
  }
  const prefix = raw.prefix ?? "";
  if (typeof prefix !== "string" || prefix.length > MAX_PREFIX || /[\r\n]/.test(prefix)) {
    throw new Error(`prefix must be a single-line string of at most ${MAX_PREFIX} characters`);
  }
  return { requestId: raw.requestId, prefix };
}

export function embedProbeResultName(requestId: string): string {
  if (!REQUEST_ID_RE.test(requestId)) throw new Error("invalid requestId");
  return `embed-probes-${requestId}.json`;
}

/** Lista de sondas válida: textos no vacíos, al menos uno. */
export function validProbes(probes: unknown): probes is string[] {
  return Array.isArray(probes) && probes.length > 0 && probes.every((p) => typeof p === "string" && p.length > 0);
}

/**
 * El fichero de salida, en el formato que lee check-embedding-compat.mjs
 * ({ model, prefix, engine, vectors }). El modelo se identifica por su
 * SHA-256 (el del fichero que el motor cargó de verdad): dos capturas
 * solo son comparables con el mismo modelo y el mismo prefijo.
 */
export function embedProbeOutput(
  modelSha256: string | null,
  prefix: string,
  vectors: ArrayLike<number>[]
): { model: string; prefix: string; engine: string; vectors: number[][] } {
  if (!modelSha256) throw new Error("no embedding model loaded (unknown SHA-256)");
  return {
    model: `sha256:${modelSha256}`,
    prefix,
    engine: DEVICE_PROBE_ENGINE,
    vectors: vectors.map((v) => Array.from(v)),
  };
}
