/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Auditoría 2026-12-23 (resto de I-12): lo que la calculadora enseña.
 * «2^-1074» salía «= 5e-324» (es aproximado: 4,94…e-324),
 * «100000000000*100000000000» salía «≈ 1e+22» siendo exacto, en
 * portugués «2 elevado a 1000» salía con punto y «e+301», y un
 * temporizador de «0.0001 segundos» duraba 0,1 ms.
 */
import { describe, expect, it } from "vitest";
import { runAgentLoop } from "./agentLoop";
import { extractTimerAction, timerOutOfRange } from "./actionRouter";
import { exactIntegerValue, showCalcResult } from "../tools/calc";

const answer = async (text: string, lang: "es" | "en" | "pt") =>
  (await runAgentLoop(text, { engine: { generate: async () => "NO DEBERÍA USARSE" } as never, handlers: {}, loadMemory: async () => null, lang })).response;

describe("I-12 (resto): la cuenta enseña lo que es", () => {
  it.each([
    ["cuánto es 2^-1074", "es", "2^-1074 ≈ 4,94066 × 10^-324"],
    ["cuánto es 100000000000*100000000000", "es", "100000000000*100000000000 = 10000000000000000000000"],
    ["quanto é 2 elevado a 1000", "pt", "≈ 1,07150860718627 × 10^301"],
    ["what is 2^1000", "en", "≈ 1.07150860718627 × 10^301"],
    ["cuánto es 10^40", "es", "= 1 × 10^40"],
    ["cuánto es 3^40", "es", "= 12157665459056928801"],
    ["cuánto es 99999999999999999+1", "es", "= 100000000000000000"],
    ["cuánto es 2+2", "es", "2+2 = 4"],
    ["cuánto es 1/3", "es", "1/3 ≈ 0.3333333333"],
    ["cuánto es 2,5*2", "es", "2,5*2 = 5"],
  ])("%s → %s", async (text, lang, want) => {
    expect(await answer(text, lang as "es" | "en" | "pt")).toContain(want);
  });

  it("la herramienta del modelo enseña lo mismo", () => {
    expect(showCalcResult(2 ** 1000, { expr: "2^1000", lang: "pt" })).toEqual({ approximate: true, text: "1,07150860718627 × 10^301" });
    expect(showCalcResult(1e22, { expr: "1e11*1e11" })).toEqual({ approximate: true, text: "1 × 10^22" });
    expect(showCalcResult(1e22, { expr: "100000000000*100000000000" })).toEqual({ approximate: false, text: "10000000000000000000000" });
    expect(showCalcResult(1e-11, { lang: "en" })).toEqual({ approximate: false, text: "1 × 10^-11" });
  });

  it("el entero exacto solo sale de cuentas de enteros, y con tope", () => {
    expect(exactIntegerValue("(2+3)*-4^2")).toBe(BigInt(-80));
    expect(exactIntegerValue("2^-1")).toBeNull();
    expect(exactIntegerValue("10/2")).toBeNull();
    expect(exactIntegerValue("1.5*2")).toBeNull();
    expect(exactIntegerValue("2^100000")).toBeNull();
    expect(exactIntegerValue("(-1)^1001")).toBe(BigInt(-1));
    expect(exactIntegerValue("0^0")).toBe(BigInt(1));
  });

  it("un temporizador de menos de un segundo no se pone: se dice", () => {
    for (const t of ["pon un temporizador de 0.0001 segundos", "set a timer for 0.5 seconds", "coloca um temporizador de 0,2 segundos"]) {
      expect(extractTimerAction(t), t).toBeNull();
      expect(timerOutOfRange(t), t).toBe("zero");
    }
    expect(extractTimerAction("pon un temporizador de 1 segundo")?.durationMs).toBe(1000);
  });
});
