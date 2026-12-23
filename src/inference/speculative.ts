/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.127 (etapa 3) — decodificación especulativa, solo en aparatos grandes
 * y apagada por defecto.
 *
 * Decisión del dueño: «solo en aparatos grandes» y medir antes de prometer
 * nada. Un modelo pequeño (el borrador) propone varios tokens y el grande
 * los comprueba de una vez; con muestreo voraz el texto final es el mismo
 * que sin borrador, solo cambia la velocidad. llama.rn lo hace con
 * `speculative: { type: "draft-simple" }` (los dos modelos deben compartir
 * vocabulario; los híbridos/recurrentes no están soportados todavía).
 *
 * Reglas de NIDO:
 *  - Solo parejas de la MISMA familia con el mismo vocabulario y modelos ya
 *    firmados del catálogo: Qwen2.5-0.5B como borrador de Qwen2.5-7B.
 *    Medido (docs/perf/ESPECULATIVA_2026-11-28.md, llama.cpp b12445 en
 *    CPU): con el 7B ×1,13 (×2,28 en listas de números, ×0,93–×1,14 en
 *    prosa); con el 1.5B ×0,83, más lenta, así que esa pareja NO entra
 *    (decisión del dueño: «Solo 7B + 0.5B»). Ni Phi (otro vocabulario) ni LFM (híbrido) ni Gemma 4 (sin
 *    borrador compatible en el catálogo).
 *  - Solo en aparatos con 8 GiB o más de RAM total, con el ajuste
 *    encendido y el borrador descargado.
 *  - El borrador y su KV entran en el MISMO plan de memoria de la carga
 *    (extraResidentBytes): si con él no cabe, se carga sin él.
 *  - Si la carga con borrador falla, se carga sin borrador.
 */

import { estimateKvCacheBytes } from "./ramBudget";
import type { CatalogModel } from "../models/manifest";

/** Modelo objetivo → su borrador (ids del catálogo firmado). */
export const SPECULATIVE_DRAFTS: Readonly<Record<string, string>> = {
  "qwen2.5-7b-instruct-q4km": "qwen2.5-0.5b-instruct-q4km",
};

/** RAM total mínima del aparato para ofrecerla («aparatos grandes»). */
export const SPECULATIVE_MIN_TOTAL_RAM = 8 * 1024 * 1024 * 1024;

/** Tokens que el borrador propone como mucho por paso. */
export const SPECULATIVE_N_MAX = 4;

/** Confianza mínima del borrador para seguir proponiendo. */
export const SPECULATIVE_P_MIN = 0.6;

export type SpeculativeDecision =
  | { use: true; draft: CatalogModel }
  | { use: false; reason: "off" | "no-pair" | "small-device" | "no-draft" | "unknown-ram" };

/** ¿Se carga este modelo con borrador? (puro) */
export function speculativeDecision(input: {
  enabled: boolean;
  targetId: string | undefined;
  totalRamBytes: number | null | undefined;
  catalog: CatalogModel[];
  draftPresent: (draft: CatalogModel) => boolean;
}): SpeculativeDecision {
  if (!input.enabled) return { use: false, reason: "off" };
  const draftId = input.targetId ? SPECULATIVE_DRAFTS[input.targetId] : undefined;
  const draft = draftId ? input.catalog.find((m) => m.id === draftId) : undefined;
  if (!draft) return { use: false, reason: "no-pair" };
  if (!input.totalRamBytes || !Number.isFinite(input.totalRamBytes)) return { use: false, reason: "unknown-ram" };
  if (input.totalRamBytes < SPECULATIVE_MIN_TOTAL_RAM) return { use: false, reason: "small-device" };
  if (!input.draftPresent(draft)) return { use: false, reason: "no-draft" };
  return { use: true, draft };
}

/**
 * Lo que el borrador añade a la carga: sus pesos y su KV para el mismo
 * contexto (con su arch firmada, en f16: cota alta).
 */
export function draftResidentBytes(draft: CatalogModel, nCtx: number): number {
  const a = draft.arch;
  const kv = a ? estimateKvCacheBytes(a.nLayer, nCtx, a.nKvHeads, a.headDim) : 0;
  return draft.sizeBytes + kv;
}

/** Los parámetros de initLlama para la pareja (ruta nativa sin «file://»). */
export function speculativeInitParams(draftPath: string): Record<string, unknown> {
  return {
    speculative: {
      type: "draft-simple",
      n_max: SPECULATIVE_N_MAX,
      p_min: SPECULATIVE_P_MIN,
      draft: { model: draftPath.replace(/^file:\/\//, ""), n_gpu_layers: 0 },
    },
  };
}

/** Aceptación del borrador en una respuesta (null si no hubo borrador). */
export function draftAcceptance(raw: unknown): { proposed: number; accepted: number } | null {
  const r = raw as { draft_tokens?: unknown; draft_tokens_accepted?: unknown } | null;
  const p = Number(r?.draft_tokens);
  const a = Number(r?.draft_tokens_accepted);
  if (!Number.isFinite(p) || !Number.isFinite(a) || p <= 0 || a < 0 || a > p) return null;
  return { proposed: Math.floor(p), accepted: Math.floor(a) };
}
