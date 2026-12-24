/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** IN-10: cortar un texto largo sin partir un par sustituto ni una letra. */
import { describe, expect, it } from "vitest";
import { cutText, safeCutIndex } from "./textCut";

const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

describe("cutText", () => {
  it("no deja un sustituto suelto", () => {
    expect(cutText("ab😀", 3)).toBe("ab");
    expect(cutText("ab😀", 4)).toBe("ab😀");
  });

  it.each([
    ["tilde combinada", "cafe\u0301", 4, "caf"],
    ["bandera", "x🇲🇽🇪🇸", 5, "x🇲🇽"],
    ["bandera a medias", "x🇲🇽🇪🇸", 3, "x"],
    ["ZWJ", "x👩\u200D👧", 4, "x"],
    ["tono de piel", "x👍🏽", 4, "x"],
    ["selector de variante", "x❤\uFE0F", 2, "x"],
    ["CR LF", "a\r\nb", 2, "a"],
    ["hangul descompuesto", "a\u1100\u1161", 2, "a"],
  ])("%s", (_name, text, max, expected) => {
    expect(cutText(text, max)).toBe(expected);
  });

  it("si todo es una sola letra gigante, corta al menos entre puntos de código", () => {
    const text = "e" + "\u0301".repeat(1000) + "😀";
    const cut = cutText(text, 500);
    expect(cut.length).toBe(500);
    expect(cut).not.toMatch(lone);
  });

  it("los bordes", () => {
    expect(safeCutIndex("hola", 10)).toBe(4);
    expect(safeCutIndex("hola", 0)).toBe(0);
    expect(cutText("", 5)).toBe("");
  });

  it("lineal con 100.000 marcas o banderas seguidas", () => {
    for (const text of ["a" + "\u0301".repeat(100_000), "🇲🇽".repeat(50_000)]) {
      const t0 = performance.now();
      const cut = cutText(text, 99_999);
      expect(cut).not.toMatch(lone);
      expect(performance.now() - t0).toBeLessThan(200);
    }
  });
});
