/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * recommendedModel.ts: el modelo que NIDO aconseja, que no es el de serie.
 *
 * Decisión del dueño (2026-12-29): desde 8 GB de memoria se recomienda Gemma 4
 * E2B, que entiende mejor el español (scripts/idiomas/README.md). Solo cuando
 * NIDO está en español (2026-12-30): en inglés y portugués no acierta más que
 * el de serie. Pesa 2,8 GB y escribe más despacio, así que se dice, y no se
 * baja ni se marca solo: el de serie lo sigue eligiendo defaultModel.ts, y
 * quien ya tiene un modelo se queda con él.
 */
import { contextSpecForModel } from "./defaultModel";
import { MODEL_CATALOG, type CatalogModel } from "./manifest";
import { estimateContextBytes, SYSTEM_HEADROOM_BYTES } from "../inference/ramBudget";

export const RECOMMENDED_LLM_ID = "gemma-4-e2b-it-q4_0";
const GiB = 1024 ** 3;

/**
 * «8 GB» es lo que dice la caja. Android 14 lo da tal cual (`advertisedBytes`).
 * Antes solo está lo que el sistema deja usar, que en uno de 8 va de unos 7,0
 * a 7,7 y en uno de 6 no pasa de 6: el corte va en medio.
 */
export function hasEightGb(ram: { totalBytes: number; advertisedBytes?: number }): boolean {
  const said = ram.advertisedBytes ?? 0;
  if (Number.isFinite(said) && said > 0) return said >= 7.9e9;
  return Number.isFinite(ram.totalBytes) && ram.totalBytes >= 6.75 * GiB;
}

/** El que se recomienda en este aparato y este idioma, o null si ninguno más que el de serie. */
export function recommendedLlm(ram: { totalBytes: number; advertisedBytes?: number }, lang: "es" | "en" | "pt"): CatalogModel | null {
  if (lang !== "es") return null;
  const m = MODEL_CATALOG.find((x) => x.id === RECOMMENDED_LLM_ID);
  if (!m || !hasEightGb(ram)) return null;
  const need = estimateContextBytes(contextSpecForModel(m, ram.totalBytes)).totalBytes;
  return need <= ram.totalBytes - SYSTEM_HEADROOM_BYTES ? m : null;
}
