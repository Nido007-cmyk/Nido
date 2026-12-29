/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// 0.1.108 (pedido del dueño, 2026-11-16): «algo para irte en los chats
// hasta el final sin tener que hacer scroll». El botón de ir al final
// se muestra con la misma cuenta que ya decidía si la lista sigue al
// último mensaje (followBottom): a menos de 120 px del final estás
// «al final»; a 120 o más, el botón aparece. Un solo umbral, una sola
// fuente de verdad para las dos cosas.
import { describe, expect, it } from "vitest";
import { AWAY_FROM_BOTTOM_PX, NIDO_COLUMN, READING_MAX_DP, TO_BOTTOM_SIZE, distanceToBottomPx, isAwayFromBottom, lastQuestionIndex, readingGutter, showIdeasOnStart, toBottomLeft } from "./ChatScreen.pure";

describe("ChatScreen.pure: el botón de ir al final (0.1.108)", () => {
  it("la distancia al final es contenido menos vista menos desplazamiento", () => {
    expect(distanceToBottomPx({ contentOffsetY: 0, contentHeight: 2000, layoutHeight: 800 })).toBe(1200);
    expect(distanceToBottomPx({ contentOffsetY: 1200, contentHeight: 2000, layoutHeight: 800 })).toBe(0);
    // Contenido más corto que la vista: ya estás al final (distancia 0, nunca negativa).
    expect(distanceToBottomPx({ contentOffsetY: 0, contentHeight: 500, layoutHeight: 800 })).toBe(0);
  });

  // En la tablet emulada la flecha tapaba la palabra «not» de «Do not hit their back
  // or give water», en la guía de atragantamiento (2026-12-23).
  it("no tapa ninguna palabra: cabe entera en la columna de NIDO, a la izquierda del texto", () => {
    for (const width of [320, 360, 411, 480, 600, 800, 1280]) {
      const gutter = readingGutter(width, 12);
      const left = toBottomLeft(gutter);
      expect(left, `${width} dp`).toBeGreaterThanOrEqual(0);
      expect(left + TO_BOTTOM_SIZE, `${width} dp`).toBeLessThan(gutter + NIDO_COLUMN.inset + NIDO_COLUMN.avatar + NIDO_COLUMN.gap);
      // Ni la burbuja de la persona, que va a la derecha y no pasa del 78 %.
      expect(left + TO_BOTTOM_SIZE, `${width} dp`).toBeLessThan(width - gutter - (width - 2 * gutter) * 0.78);
    }
  });

  it("el umbral es el de followBottom: menos de 120 px es «al final», 120 o más es «lejos»", () => {
    expect(AWAY_FROM_BOTTOM_PX).toBe(120);
    expect(isAwayFromBottom(0)).toBe(false);
    expect(isAwayFromBottom(119)).toBe(false);
    expect(isAwayFromBottom(120)).toBe(true);
    expect(isAwayFromBottom(5000)).toBe(true);
  });

  it("predicado y distancia juntos: pegado al final no hay botón; arriba, sí", () => {
    const atEnd = distanceToBottomPx({ contentOffsetY: 1150, contentHeight: 2000, layoutHeight: 800 });
    expect(isAwayFromBottom(atEnd)).toBe(false);
    const upTop = distanceToBottomPx({ contentOffsetY: 0, contentHeight: 2000, layoutHeight: 800 });
    expect(isAwayFromBottom(upTop)).toBe(true);
  });
});

describe("readingGutter · columna de lectura en pantallas grandes", () => {
  it("en un teléfono queda el margen de siempre", () => {
    expect(readingGutter(360, 12)).toBe(12);
    expect(readingGutter(412, 12)).toBe(12);
    expect(readingGutter(READING_MAX_DP + 24, 12)).toBe(12);
  });
  it("en una tablet apaisada el contenido no pasa de la columna", () => {
    const w = 1280;
    const g = readingGutter(w, 12);
    expect(w - 2 * g).toBeLessThanOrEqual(READING_MAX_DP + 1);
    expect(g).toBe(260);
  });
  it("un ancho inválido no rompe el diseño", () => {
    expect(readingGutter(0, 12)).toBe(12);
    expect(readingGutter(Number.NaN, 12)).toBe(12);
  });
});

describe("showIdeasOnStart · las ideas al abrir (0.1.157)", () => {
  const start = { onboarding: false, restoredMessages: 0, hidden: false, cameWithSomething: false };
  it("salen sobre un chat vacío", () => expect(showIdeasOnStart(start)).toBe(true));
  it("nunca encima de la conversación que se reabre", () => expect(showIdeasOnStart({ ...start, restoredMessages: 1 })).toBe(false));
  it("ni encima de lo que se vino a hacer", () => expect(showIdeasOnStart({ ...start, cameWithSomething: true })).toBe(false));
  it("ni en la bienvenida, ni si la persona las quitó", () => {
    expect(showIdeasOnStart({ ...start, onboarding: true })).toBe(false);
    expect(showIdeasOnStart({ ...start, hidden: true })).toBe(false);
  });
});

describe("lastQuestionIndex · la respuesta se lee desde su pregunta", () => {
  it("la última pregunta, aunque ya tenga respuesta detrás", () => {
    expect(lastQuestionIndex([{ role: "user" }, { role: "assistant" }, { role: "user" }, { role: "assistant" }])).toBe(2);
    expect(lastQuestionIndex([{ role: "assistant" }])).toBe(-1);
    expect(lastQuestionIndex([])).toBe(-1);
  });
});
