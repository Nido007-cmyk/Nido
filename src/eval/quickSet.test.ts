/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** La medida rápida: las mismas cinco preguntas en los tres idiomas, y medianas que no engañan. */
import { describe, expect, it } from "vitest";
import type { EvalResultRow } from "./evalHarness.pure";
import { quickEvalSet, summarizeEval } from "./quickSet";

const row = (configId: string, over: Partial<EvalResultRow>): EvalResultRow =>
  ({ configId, configLabel: configId.toUpperCase(), outcome: "success", totalLatencyMs: 10_000, ttftMs: 1000, tokPerSec: 5, ...over }) as EvalResultRow;

describe("las preguntas", () => {
  it("son las mismas cinco en cada idioma, sin repetir ninguna", () => {
    const sets = (["es", "en", "pt"] as const).map(quickEvalSet);
    for (const s of sets) {
      expect(s.map((q) => q.id)).toEqual(sets[0]!.map((q) => q.id));
      expect(new Set(s.map((q) => q.query)).size).toBe(5);
    }
    expect(new Set(sets.flat().map((q) => q.query)).size).toBe(15);
  });
});

describe("el resumen", () => {
  it("un resumen por modelo, en su orden, con la mediana de cada cifra", () => {
    const s = summarizeEval([row("b", { ttftMs: 3000 }), row("b", { ttftMs: 1000 }), row("b", { ttftMs: 9000 }), row("a", {})]);
    expect(s.map((x) => x.configId)).toEqual(["b", "a"]);
    expect(s[0]!.ttftMs).toBe(3000);
  });
  it("la carga se cuenta aparte, no en lo que tarda en contestar", () => {
    const [s] = summarizeEval([row("a", { totalLatencyMs: 30_000, modelLoadMs: 20_000 }), row("a", { totalLatencyMs: 10_000 })]);
    expect(s).toMatchObject({ totalMs: 10_000, loadMs: 20_000 });
  });
  it("lo que falló cuenta como no contestado y no mejora las medias", () => {
    const [s] = summarizeEval([row("a", {}), row("a", { outcome: "failure", ttftMs: 1, totalLatencyMs: 2 })]);
    expect(s).toMatchObject({ answered: 1, asked: 2, ttftMs: 1000, totalMs: 10_000 });
    expect(summarizeEval([row("a", { outcome: "failure" })])[0]).toMatchObject({ answered: 0, ttftMs: undefined, tokPerSec: undefined });
  });
});
