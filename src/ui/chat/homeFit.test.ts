/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import en from "../../i18n/locales/en.json";
import es from "../../i18n/locales/es.json";
import pt from "../../i18n/locales/pt.json";
import { longestWord, roughWidth } from "../textFit";
import { oneButtonPerRow, roomForLabel } from "./homeFit";

const labels = (l: typeof es) => (["reminder", "note", "documents", "message"] as const).map((k) => l.chatScreen.suggestions[k].title);

describe("los botones del inicio no parten una palabra", () => {
  const alone = (width: number, fontScale: number, l = es) => oneButtonPerRow({ width, fontSize: 13, fontScale, labels: labels(l) });

  it("de dos en dos en cualquier teléfono, también con la letra grande; al doble, uno por fila", () => {
    for (const l of [es, en, pt]) {
      expect(alone(360, 1, l)).toBe(false);
      expect(alone(412, 1.3, l)).toBe(false);
      expect(alone(412, 2, l)).toBe(true);
      expect(alone(800, 2, l)).toBe(false);
    }
  });

  it("de dos en dos, la palabra más larga cabe siempre", () => {
    for (const l of [es, en, pt])
      for (let width = 300; width <= 900; width += 7)
        for (const fontSize of [12, 13, 16])
          for (const fontScale of [0.85, 1, 1.15, 1.3, 1.5, 2])
            if (!oneButtonPerRow({ width, fontSize, fontScale, labels: labels(l) }))
              expect(roughWidth(longestWord(labels(l)), fontSize, fontScale, "bold")).toBeLessThanOrEqual(roomForLabel(width));
  });
});
