/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote 0.1.133 · auditoría de Claude a la 0.1.132,
 * hallazgo 7: la preposición vecina de cada lengua
 * quedaba fuera de las formas del temporizador y la
 * orden caía a la charla — «set the timer to 3
 * minutes», «pon el temporizador en 3 minutos»,
 * «coloca o temporizador em 3 minutos» daban null,
 * mientras las formas del CHANGELOG («a», «on for»,
 * «para») daban los 180.000 ms. La misma clase que el
 * barrido de la 0.1.132 cazó con «a/on/para», un paso
 * más allá: cada lengua pide el temporizador con su
 * preposición de destino propia y todas tienen que
 * llegar.
 */
import { describe, expect, it } from "vitest";
import { extractTimerAction } from "./actionRouter";

describe("0.1.133 hallazgo 7 · el temporizador con to / en / em", () => {
  it("en: set the timer to 3 minutes", () => {
    expect(extractTimerAction("set the timer to 3 minutes")?.durationMs).toBe(3 * 60_000);
  });
  it("es: pon el temporizador en 3 minutos", () => {
    expect(extractTimerAction("pon el temporizador en 3 minutos")?.durationMs).toBe(3 * 60_000);
  });
  it("pt: coloca o temporizador em 3 minutos", () => {
    expect(extractTimerAction("coloca o temporizador em 3 minutos")?.durationMs).toBe(3 * 60_000);
  });
  it("las variantes naturales de la misma clase llegan en los tres idiomas", () => {
    expect(extractTimerAction("set a timer to 5 minutes")?.durationMs).toBe(5 * 60_000);
    expect(extractTimerAction("start the timer to 1 minute")?.durationMs).toBe(60_000);
    expect(extractTimerAction("timer to 3 minutes")?.durationMs).toBe(3 * 60_000);
    expect(extractTimerAction("pon un temporizador en 5 minutos")?.durationMs).toBe(5 * 60_000);
    expect(extractTimerAction("coloca un temporizador en 2 minutos")?.durationMs).toBe(2 * 60_000);
    expect(extractTimerAction("temporizador en 3 minutos")?.durationMs).toBe(3 * 60_000);
    expect(extractTimerAction("põe o temporizador em 5 minutos")?.durationMs).toBe(5 * 60_000);
    expect(extractTimerAction("temporizador em 3 minutos")?.durationMs).toBe(3 * 60_000);
  });
  it("con etiqueta: la duración manda y la etiqueta se queda", () => {
    const en = extractTimerAction("set the timer to 3 minutes for the pasta");
    expect(en?.durationMs).toBe(3 * 60_000);
    expect(en?.label).toBe("the pasta");
    const es = extractTimerAction("pon el temporizador en 3 minutos para la pasta");
    expect(es?.durationMs).toBe(3 * 60_000);
    expect(es?.label).toBe("la pasta");
  });
  it("controles: las formas del CHANGELOG siguen llegando", () => {
    expect(extractTimerAction("pon el temporizador a 3 minutos")?.durationMs).toBe(3 * 60_000);
    expect(extractTimerAction("put the timer on for 3 minutes")?.durationMs).toBe(3 * 60_000);
    expect(extractTimerAction("põe o temporizador para 3 minutos")?.durationMs).toBe(3 * 60_000);
  });
  it("control: sin duración válida no hay temporizador aunque la preposición case", () => {
    expect(extractTimerAction("set the timer to check the oven")).toBeNull();
    expect(extractTimerAction("pon el temporizador en el horno")).toBeNull();
    expect(extractTimerAction("coloca o temporizador em cima da mesa")).toBeNull();
  });
});
