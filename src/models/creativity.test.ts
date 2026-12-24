/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { answerSampling, CREATIVITY_TEMPERATURE, DEFAULT_CREATIVITY, isCreativity } from "./creativity";

describe("creatividad de las respuestas (idea de BOAR #169)", () => {
  it("la de fábrica es la de siempre: Equilibrada da el 0,7 del preset de charla", () => {
    expect(DEFAULT_CREATIVITY).toBe("balanced");
    // El 0,7 del preset «chat» de LlamaEngine (SAMPLING_PRESETS); el motor no se importa aquí.
    expect(CREATIVITY_TEMPERATURE.balanced).toBe(0.7);
  });

  it("solo cambia la charla sin fuentes", () => {
    expect(answerSampling("chat", "precise")).toEqual({ samplingPreset: "chat", temperature: 0.3 });
    expect(answerSampling("chat", "creative")).toEqual({ samplingPreset: "chat", temperature: 0.9 });
  });

  it("con fuentes sigue siempre precisa, elija lo que elija", () => {
    for (const c of ["precise", "balanced", "creative"] as const) {
      expect(answerSampling("factual", c)).toEqual({ samplingPreset: "factual" });
      expect(answerSampling("structured", c)).toEqual({ samplingPreset: "structured" });
    }
  });

  it("solo acepta los tres valores", () => {
    expect(isCreativity("creative")).toBe(true);
    expect(isCreativity("wild")).toBe(false);
    expect(isCreativity(0.9)).toBe(false);
  });
});
