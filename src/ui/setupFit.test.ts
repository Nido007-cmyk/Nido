/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { ENTRY, languagesFit, setupEntriesFit, stepLabelsFit, stepRoom } from "./setupFit";
import { longestWord, roughWidth } from "./textFit";
import { nidoTokens } from "./theme/tokens.generated";

const caption = nidoTokens.type.caption.size;
const body = nidoTokens.type.body.size;
const texts = { es, en, pt };
const steps = (l: keyof typeof texts): string[] => Object.values(texts[l].setupWizard.steps);
const entries = (l: keyof typeof texts): string[] => [texts[l].emergency.title, texts[l].guideLibrary.open];

describe("el primer arranque, con cualquier letra", () => {
  it("en un teléfono con la letra normal, todo sigue como estaba", () => {
    for (const l of ["es", "en", "pt"] as const) for (const width of [393, 411, 800]) {
      expect(stepLabelsFit({ width, fontSize: caption, fontScale: 1, labels: steps(l) }), `${l} ${width}`).toBe(true);
      expect(setupEntriesFit({ width, fontSize: body, fontScale: 1, labels: entries(l) }), `${l} ${width}`).toBe(true);
    }
  });
  it("con la letra al doble, ni pasos partidos ni un acceso contra el borde", () => {
    for (const l of ["es", "en", "pt"] as const) {
      expect(stepLabelsFit({ width: 411, fontSize: caption, fontScale: 2, labels: steps(l) }), l).toBe(false);
      expect(setupEntriesFit({ width: 411, fontSize: body, fontScale: 2, labels: entries(l) }), l).toBe(false);
    }
  });
  it("los idiomas van en tercios con la letra normal y uno por fila con la doble", () => {
    const o = { gap: 8, flagSize: 15, fontSize: 13, labels: ["English", "Español", "Português"] };
    for (const width of [311, 329, 700]) expect(languagesFit({ ...o, width, fontScale: 1 }), String(width)).toBe(true);
    for (const width of [278, 311, 329]) expect(languagesFit({ ...o, width, fontScale: 2 }), String(width)).toBe(false);
    expect(languagesFit({ ...o, width: 700, fontScale: 2 })).toBe(true);
  });
  it("cuando dice que caben, caben; y si no, el paso en curso y cada acceso caben enteros en su fila", () => {
    for (const l of ["es", "en", "pt"] as const) for (const width of [320, 360, 393, 411, 600, 800]) for (const fontScale of [0.85, 1, 1.15, 1.3, 1.5, 1.8, 2]) {
      const word = roughWidth(longestWord(steps(l)), caption, fontScale, "bold");
      const fits = stepLabelsFit({ width, fontSize: caption, fontScale, labels: steps(l) });
      expect(word).toBeLessThanOrEqual(fits ? stepRoom(width, 4) : stepRoom(width, 1));
      if (!setupEntriesFit({ width, fontSize: body, fontScale, labels: entries(l) })) {
        for (const w of entries(l)) expect(roughWidth(longestWord([w]), body, fontScale, "bold")).toBeLessThanOrEqual(width - 2 * ENTRY.pad - ENTRY.icon - ENTRY.gap);
      }
    }
  });
});
