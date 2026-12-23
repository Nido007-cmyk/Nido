/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it, vi } from "vitest";

// ramBudget (la fórmula de la KV) importa el módulo nativo de memoria.
vi.mock("ram-monitor", () => ({}));
import { MODEL_CATALOG } from "../models/manifest";
import {
  SPECULATIVE_DRAFTS,
  SPECULATIVE_MIN_TOTAL_RAM,
  draftAcceptance,
  draftResidentBytes,
  speculativeDecision,
  speculativeInitParams,
} from "./speculative";

const GiB = 1024 ** 3;
const all = () => true;

describe("0.1.127 — decodificación especulativa (piezas)", () => {
  it("las parejas son de la misma familia y existen en el catálogo firmado", () => {
    for (const [target, draft] of Object.entries(SPECULATIVE_DRAFTS)) {
      const t = MODEL_CATALOG.find((m) => m.id === target);
      const d = MODEL_CATALOG.find((m) => m.id === draft);
      expect(t?.kind).toBe("llm");
      expect(d?.kind).toBe("llm");
      expect(target.startsWith("qwen2.5-") && draft.startsWith("qwen2.5-")).toBe(true);
      expect(d!.sizeBytes).toBeLessThan(t!.sizeBytes);
    }
    // Solo el 7B: con el 1.5B se midió más lenta (×0,83, docs/perf/ESPECULATIVA_2026-11-28.md).
    expect(Object.keys(SPECULATIVE_DRAFTS)).toEqual(["qwen2.5-7b-instruct-q4km"]);
    // Ni el 1.5B, ni Phi (otro vocabulario), ni LFM (híbrido), ni Gemma 4 (sin borrador compatible).
    for (const id of ["qwen2.5-1.5b-instruct-q4km", "phi-3.5-mini-instruct-q4km", "lfm2.5-8b-a1b-q4km", "gemma-4-e4b-it-q4_0"]) {
      expect(SPECULATIVE_DRAFTS[id]).toBeUndefined();
    }
  });

  it("solo con el ajuste, una pareja, 8 GiB o más y el borrador descargado", () => {
    const base = { enabled: true, targetId: "qwen2.5-7b-instruct-q4km", totalRamBytes: 12 * GiB, catalog: MODEL_CATALOG, draftPresent: all };
    expect(speculativeDecision(base)).toMatchObject({ use: true, draft: { id: "qwen2.5-0.5b-instruct-q4km" } });
    expect(speculativeDecision({ ...base, enabled: false })).toEqual({ use: false, reason: "off" });
    expect(speculativeDecision({ ...base, targetId: "qwen3-0.6b-q4km" })).toEqual({ use: false, reason: "no-pair" });
    expect(speculativeDecision({ ...base, totalRamBytes: SPECULATIVE_MIN_TOTAL_RAM - 1 })).toEqual({ use: false, reason: "small-device" });
    expect(speculativeDecision({ ...base, totalRamBytes: SPECULATIVE_MIN_TOTAL_RAM })).toMatchObject({ use: true });
    expect(speculativeDecision({ ...base, totalRamBytes: null })).toEqual({ use: false, reason: "unknown-ram" });
    expect(speculativeDecision({ ...base, draftPresent: () => false })).toEqual({ use: false, reason: "no-draft" });
  });

  it("el borrador cuesta sus pesos y su KV al mismo contexto", () => {
    const d = MODEL_CATALOG.find((m) => m.id === "qwen2.5-0.5b-instruct-q4km")!;
    const at2k = draftResidentBytes(d, 2048);
    const at4k = draftResidentBytes(d, 4096);
    expect(at2k).toBeGreaterThan(d.sizeBytes);
    expect(at4k - d.sizeBytes).toBeCloseTo(2 * (at2k - d.sizeBytes), 0);
  });

  it("los parámetros de initLlama: draft-simple, ruta sin file://, borrador en CPU", () => {
    expect(speculativeInitParams("file:///docs/models/q.gguf")).toEqual({
      speculative: { type: "draft-simple", n_max: 4, p_min: 0.6, draft: { model: "/docs/models/q.gguf", n_gpu_layers: 0 } },
    });
  });

  it("la aceptación del borrador se lee del resultado nativo y se valida", () => {
    expect(draftAcceptance({ draft_tokens: 40, draft_tokens_accepted: 25 })).toEqual({ proposed: 40, accepted: 25 });
    expect(draftAcceptance({ text: "x" })).toBeNull();
    expect(draftAcceptance({ draft_tokens: 0, draft_tokens_accepted: 0 })).toBeNull();
    expect(draftAcceptance({ draft_tokens: 5, draft_tokens_accepted: 9 })).toBeNull();
    expect(draftAcceptance(null)).toBeNull();
  });
});
