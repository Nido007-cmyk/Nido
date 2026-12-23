/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import es from "../../i18n/locales/es.json";
import en from "../../i18n/locales/en.json";
import pt from "../../i18n/locales/pt.json";
import { longestWord, roughWidth } from "../textFit";
import { QUICK_GUIDES } from "./quickGuides";
import { roomForWord, roomUnderIcon, tileLayout } from "./tileFit";

const labels = (l: typeof es) => QUICK_GUIDES.map((g) => (l.emergency.guides as Record<string, string>)[g.key]);

describe("las fichas de Emergencia no parten una palabra", () => {
  it("«Atragantamiento» es la que manda en español, y mide lo que midió en la tablet", () => {
    expect(longestWord(labels(es))).toBe("Atragantamiento");
    // 110 dp a tamaño 14, en negrita: la cuenta tiene que quedar igual o por encima.
    expect(roughWidth("Atragantamiento", 14, 1, "bold")).toBeGreaterThanOrEqual(110);
  });

  it("al lado del icono si cabe; si no, debajo de él", () => {
    const at = (width: number, fontScale = 1, fontSize = 14) => tileLayout({ width, gutter: 0, fontSize, fontScale, labels: labels(es) });
    expect(at(800)).toEqual({ snug: false, stacked: false, alone: false });
    expect(at(412)).toEqual({ snug: true, stacked: false, alone: false });
    expect(at(411)).toEqual({ snug: true, stacked: false, alone: false });
    expect(at(393)).toEqual({ snug: true, stacked: true, alone: false });
    expect(at(360)).toEqual({ snug: true, stacked: true, alone: false });
    expect(at(412, 1.3).stacked).toBe(true);
    expect(at(412, 1, 17).stacked).toBe(true);
    // Con la letra al doble salía «Atragantami / ento»: una ficha por fila.
    expect(at(412, 2)).toEqual({ snug: false, stacked: false, alone: true });
    expect(at(800, 2).alone).toBe(false);
    // En inglés y en portugués las palabras son más cortas: caben en más teléfonos.
    for (const l of [en, pt]) expect(tileLayout({ width: 360, gutter: 0, fontSize: 14, fontScale: 1, labels: labels(l) }).stacked).toBe(false);
  });

  it("en cualquier ancho y con cualquier letra, lo que queda a su lado cabe", () => {
    for (const l of [es, en, pt])
      for (let width = 320; width <= 900; width += 7)
        for (const fontSize of [12.5, 14, 17])
          for (const fontScale of [0.85, 1, 1.15, 1.3, 2]) {
            const { snug, stacked, alone } = tileLayout({ width, gutter: 0, fontSize, fontScale, labels: labels(l) });
            if (alone) continue;
            if (stacked) expect(roughWidth(longestWord(labels(l)), fontSize, fontScale, "bold")).toBeLessThanOrEqual(roomUnderIcon(width, 0));
            else expect(roughWidth(longestWord(labels(l)), fontSize, fontScale, "bold")).toBeLessThanOrEqual(roomForWord(width, 0, snug));
          }
  });
});
