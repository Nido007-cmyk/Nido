/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Embedding-compatibility gate for engine upgrades.
 *
 * Every knowledge pack in the field was embedded with the search model
 * running on the CURRENT inference engine. Upgrading the engine (a new
 * llama.cpp pin under llama.rn) can silently change the numbers the
 * same model produces; if the new engine's embeddings drift from the
 * old one's, every shipped pack's vectors stop meaning what the index
 * thinks they mean, and semantic search degrades without any error.
 *
 * The gate: before an engine upgrade ships, embed a fixed probe set
 * with the old engine and with the new one, and require every probe's
 * cosine similarity across the two runs to clear the floor below
 * (0.99988). Below the floor, the upgrade does not ship — or the packs
 * are re-embedded first. This module is the pure check. The runnable
 * gate is scripts/check-embedding-compat.mjs, fed by two captures of
 * the fixed probe set (src/rag/embeddingProbes.json) made WITH THE
 * ENGINE BEING UPGRADED:
 *
 * - llama.rn (the phone's engine): both captures on the same phone,
 *   with the same embedding model, by scripts/embed-probes-device.mjs
 *   (src/eval/embedProbeRequest.ts in a development build) — one with
 *   the current pin, one with the candidate.
 * - node-llama-cpp (the desktop engine that builds the packs): both
 *   captures by scripts/embed-probes.mjs, old version and new.
 *
 * The script refuses two captures whose model, prefix or engine differ.
 * AGENTS.md (step 10) makes it a required step before any version that
 * changes either pin, and Dependabot proposes neither. (0.1.143 audit,
 * second pass: the first wiring captured only with node-llama-cpp, so
 * a llama.rn bump compared the desktop engine with itself and always
 * passed.) The unit tests pin the math and the fail-closed edges with
 * synthetic vectors whose cosines are known exactly.
 *
 * Fail-closed throughout: an empty probe set, a probe-count or
 * dimension mismatch, or a non-finite value anywhere is a failed gate,
 * never a pass.
 */

export const EMBEDDING_COMPAT_FLOOR = 0.99988;

export interface EmbeddingCompatResult {
  ok: boolean;
  /** How many probe texts were compared. */
  probes: number;
  /** Lowest cosine across the probes (0 when the gate failed closed). */
  minCosine: number;
  /** Mean cosine across the probes (0 when the gate failed closed). */
  meanCosine: number;
  /** Index of the probe with the lowest cosine, or -1 when none ran. */
  worstProbe: number;
}

const FAILED: EmbeddingCompatResult = { ok: false, probes: 0, minCosine: 0, meanCosine: 0, worstProbe: -1 };

/** Cosine similarity of two equal-length vectors; NaN on any bad input. */
export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length || a.length === 0) return NaN;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return NaN;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (normA === 0 || normB === 0) return NaN;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Compares the baseline embeddings (current engine) against the
 * candidate's (upgraded engine) over the same probe set, in the same
 * order. The gate passes only when EVERY probe clears `floor` — the
 * mean is reported for the record, never used to pass a bad probe.
 */
export function embeddingCompatibility(
  baseline: readonly ArrayLike<number>[],
  candidate: readonly ArrayLike<number>[],
  floor: number = EMBEDDING_COMPAT_FLOOR
): EmbeddingCompatResult {
  if (baseline.length === 0 || baseline.length !== candidate.length) return FAILED;
  let min = Infinity;
  let sum = 0;
  let worst = -1;
  for (let i = 0; i < baseline.length; i++) {
    const cos = cosineSimilarity(baseline[i], candidate[i]);
    if (!Number.isFinite(cos)) return FAILED;
    sum += cos;
    if (cos < min) {
      min = cos;
      worst = i;
    }
  }
  return {
    ok: min >= floor,
    probes: baseline.length,
    minCosine: min,
    meanCosine: sum / baseline.length,
    worstProbe: worst,
  };
}
