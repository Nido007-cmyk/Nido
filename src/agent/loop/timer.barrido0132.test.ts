/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Barrido pre-versión 0.1.132 · clase «paridad trilingüe de
 * formas», hallazgo del barrido (uno por idioma, la misma
 * forma): el temporizador con artículo definido y
 * preposición de destino no llegaba en ningún idioma —
 * «pon el temporizador a 3 minutos», «put the timer on for
 * 3 minutes», «põe o temporizador para 3 minutos» daban
 * null, mientras las formas con «un/a/um» y «de/for» sí
 * llegaban. Las tres son la manera natural de pedirlo con
 * el temporizador ya nombrado («el/the/o»).
 */
import { describe, expect, it } from "vitest";
import { extractTimerAction } from "./actionRouter";

describe("barrido 0.1.132 · temporizador con artículo definido en los tres idiomas", () => {
  it("es: pon el temporizador a 3 minutos", () => {
    expect(extractTimerAction("pon el temporizador a 3 minutos")?.durationMs).toBe(3 * 60_000);
  });
  it("en: put the timer on for 3 minutes", () => {
    expect(extractTimerAction("put the timer on for 3 minutes")?.durationMs).toBe(3 * 60_000);
  });
  it("pt: põe o temporizador para 3 minutos", () => {
    expect(extractTimerAction("põe o temporizador para 3 minutos")?.durationMs).toBe(3 * 60_000);
  });
  it("controles: las formas de siempre siguen llegando en los tres idiomas", () => {
    expect(extractTimerAction("pon un temporizador de 5 minutos")?.durationMs).toBe(5 * 60_000);
    expect(extractTimerAction("set a timer for 5 minutes")?.durationMs).toBe(5 * 60_000);
    expect(extractTimerAction("coloca um temporizador de 5 minutos")?.durationMs).toBe(5 * 60_000);
    expect(extractTimerAction("temporizador de 90 segundos")?.durationMs).toBe(90_000);
  });
  it("control: sin duración válida no hay temporizador aunque la forma case", () => {
    expect(extractTimerAction("pon el temporizador a calentar el horno")).toBeNull();
    expect(extractTimerAction("put the timer on for the pasta")).toBeNull();
  });
});
