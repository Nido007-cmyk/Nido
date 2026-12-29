/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import {
  MODEL_CATALOG,
  REQUIRED_MODELS,
  CORPUS_CATALOG,
  TIERS,
  STORAGE_BUDGET_BYTES,
  totalManifestBytes,
  htpAcceleratesQuant,
  openClAcceleratesQuant,
  type ModelQuant,
} from "./manifest";

describe("totalManifestBytes", () => {
  it("sums asset sizes", () => {
    expect(totalManifestBytes(MODEL_CATALOG)).toBe(
      MODEL_CATALOG.reduce((sum, a) => sum + a.sizeBytes, 0)
    );
  });

  it("stays within the 50GB storage budget even if every catalog model were installed", () => {
    expect(totalManifestBytes(MODEL_CATALOG)).toBeLessThanOrEqual(STORAGE_BUDGET_BYTES);
  });
});

describe("REQUIRED_MODELS", () => {
  it("is one small llm (Qwen2.5-1.5B) and one embedding model, so first-run setup is ~1GB", () => {
    // One required LLM keeps the first download short; adaptive routing falls
    // back to it for every role until the user adds more models.
    expect(REQUIRED_MODELS.filter((m) => m.kind === "llm").map((m) => m.id)).toEqual(["qwen2.5-1.5b-instruct-q4km"]);
    expect(REQUIRED_MODELS.filter((m) => m.kind === "embedding")).toHaveLength(1);
    expect(REQUIRED_MODELS.reduce((sum, m) => sum + m.sizeBytes, 0)).toBeLessThan(1.1 * 1024 ** 3);
  });

  it("every required model has a non-empty checksum and filename", () => {
    for (const m of REQUIRED_MODELS) {
      expect(m.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(m.filename.length).toBeGreaterThan(0);
    }
  });
});

describe("MODEL_CATALOG", () => {
  it("has unique ids and filenames", () => {
    const ids = MODEL_CATALOG.map((m) => m.id);
    const filenames = MODEL_CATALOG.map((m) => m.filename);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(filenames).size).toBe(filenames.length);
  });

  it("every catalog entry has a non-empty checksum, size, and source URL", () => {
    for (const m of MODEL_CATALOG) {
      expect(m.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(m.sizeBytes).toBeGreaterThan(0);
      expect(m.sourceUrl).toMatch(/^https:\/\//);
    }
  });
});

describe("VEL-5 acto 3: la cuantización declarada por entrada (el dato de la opción de NPU)", () => {
  // Los tokens con los que cada cuantización se reconoce en el
  // nombre del fichero fijado o en su URL de origen: la declaración
  // se cruza contra el artefacto real para que no pueda pudrirse.
  const TOKENS: Record<ModelQuant, string[]> = {
    Q4_K_M: ["q4_k_m", "q4km"],
    Q5_K_M: ["q5_k_m", "q5km"],
    Q4_0: ["q4_0", "q4-0"],
    Q8_0: ["q8_0", "q8"],
  };

  it("toda entrada GGUF (llm y embedding) declara su cuantización; el corpus y la voz no", () => {
    for (const m of MODEL_CATALOG) {
      // 0.1.125: el modelo de voz (whisper.cpp, formato ggml propio, f16)
      // no es GGUF ni pasa por la opción de NPU: no lleva cuantización.
      // 0.1.126: los proyectores de visión (mmproj) tampoco pasan por la
      // opción de NPU ni declaran cuantización de pesos de texto.
      // La voz Kokoro (modelo ONNX y voces) no es GGUF ni pasa por la NPU.
      // 0.1.150: los packs de mapa (MBTiles) tampoco son GGUF.
      // 2026-12-29: los complementos de la mascota (un JSON de imágenes) tampoco.
      if (m.kind === "corpus" || m.kind === "speech" || m.kind === "projector" || m.kind === "tts" || m.kind === "voice" || m.kind === "map" || m.kind === "mascot") {
        expect(m.quant, m.id).toBeUndefined();
      } else {
        expect(m.quant, m.id).toBeDefined();
      }
    }
  });

  it("la declaración casa con el token del fichero fijado o de su URL", () => {
    for (const m of MODEL_CATALOG) {
      if (!m.quant) continue;
      const hay = `${m.filename} ${m.sourceUrl}`.toLowerCase();
      expect(
        TOKENS[m.quant].some((tok) => hay.includes(tok)),
        `${m.id}: declara ${m.quant} pero ni su fichero ni su URL lo nombran`,
      ).toBe(true);
    }
  });

  it("la verdad de la tanda: de los modelos de conversación, solo el Q4_0 se acelera en el HTP", () => {
    const llms = MODEL_CATALOG.filter((m) => m.kind === "llm");
    const accelerated = llms.filter((m) => htpAcceleratesQuant(m.quant)).map((m) => m.id);
    // 2026-12-16: el Gemma 4 E2B también es Q4_0.
    expect(accelerated).toEqual(["gemma-4-e4b-it-q4_0", "gemma-4-e2b-it-q4_0"]);
    // Y la tabla de la política, entera:
    expect(htpAcceleratesQuant("Q4_0")).toBe(true);
    expect(htpAcceleratesQuant("Q8_0")).toBe(true);
    expect(htpAcceleratesQuant("Q4_K_M")).toBe(false);
    expect(htpAcceleratesQuant("Q5_K_M")).toBe(false);
    expect(htpAcceleratesQuant(undefined)).toBe(false);
  });

  it("0.1.111: en OpenCL solo el Q4_0 del catálogo acelera de verdad (la lista de PocketPal es Q4_0/Q6_K y Q6_K no es formato del catálogo)", () => {
    const llms = MODEL_CATALOG.filter((m) => m.kind === "llm");
    const accelerated = llms.filter((m) => openClAcceleratesQuant(m.quant)).map((m) => m.id);
    expect(accelerated).toEqual(["gemma-4-e4b-it-q4_0", "gemma-4-e2b-it-q4_0"]);
    // La tabla de la política, entera:
    expect(openClAcceleratesQuant("Q4_0")).toBe(true);
    expect(openClAcceleratesQuant("Q8_0")).toBe(false);
    expect(openClAcceleratesQuant("Q4_K_M")).toBe(false);
    expect(openClAcceleratesQuant("Q5_K_M")).toBe(false);
    expect(openClAcceleratesQuant(undefined)).toBe(false);
  });
});

describe("TIERS", () => {
  const corpusIds = new Set(CORPUS_CATALOG.map((c) => c.id));

  it("every tier's corpusPackIds reference a real corpus catalog entry", () => {
    for (const tier of TIERS) {
      for (const id of tier.corpusPackIds) {
        expect(corpusIds.has(id)).toBe(true);
      }
    }
  });

  it("higher tiers are supersets of lower tiers' corpus packs (standard -> encyclopedia)", () => {
    const byId = Object.fromEntries(TIERS.map((t) => [t.id, new Set(t.corpusPackIds)]));
    expect(Object.keys(byId)).toEqual(["standard", "encyclopedia"]);
    for (const id of byId.standard) expect(byId.encyclopedia.has(id)).toBe(true);
  });

  it("each tier's written download size approximates its real catalog sum (D-2 ratchet)", () => {
    // D-2 (puertas P-7, 2026-11-01): the three tier descriptions carried
    // the published approximations (~1.3MB / ~3.7MB / ~165MB) while the
    // catalog's own sizeBytes summed higher (1.752.772 / 4.283.497 /
    // 167.930.985 B) — every written figure sat BELOW the real download.
    // This ratchet recomputes each tier's sum from the catalog itself
    // and holds the written «~» figure to what «~» may honestly promise,
    // in decimal MB (the unit the descriptions are written in): never
    // below the real sum, and never more than 5 % above it. A future
    // size change that leaves a stale phrase in place fails here
    // instead of drifting silently.
    const sizeById = new Map(CORPUS_CATALOG.map((c) => [c.id, c.sizeBytes]));
    for (const tier of TIERS) {
      if (tier.corpusPackIds.length === 0) continue;
      const realBytes = tier.corpusPackIds.reduce(
        (sum, id) => sum + (sizeById.get(id) ?? 0),
        0
      );
      const written = tier.description.match(/\(~([\d.]+)MB extra download\)/);
      expect(
        written,
        `tier ${tier.id}: description carries no «(~X MB extra download)» figure`
      ).not.toBeNull();
      const writtenBytes = Number(written![1]) * 1_000_000;
      expect(
        writtenBytes,
        `tier ${tier.id}: written figure is below its real catalog sum`
      ).toBeGreaterThanOrEqual(realBytes);
      expect(
        writtenBytes,
        `tier ${tier.id}: written figure is more than 5% above its real catalog sum`
      ).toBeLessThanOrEqual(realBytes * 1.05);
    }
  });
});
