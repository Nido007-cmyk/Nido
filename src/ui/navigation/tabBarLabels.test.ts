/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría de UI 2026-12-15: en un teléfono de 360 dp cada pestaña de la
// barra inferior deja 68 px para su etiqueta. «Emergencia» en negrita a
// 12 px (la letra mínima de la app) mide 66 px con Atkinson Hyperlegible
// Next. La etiqueta se reduce para caber (BottomTabBar, minimumFontScale),
// así que mientras ninguna pase de 10 caracteres nunca baja de 12 px.
// Una etiqueta más larga necesita otro diseño, no letra más pequeña.
import { describe, it, expect } from "vitest";
import en from "../../i18n/locales/en.json";
import es from "../../i18n/locales/es.json";
import pt from "../../i18n/locales/pt.json";

const MAX_CHARS = 10;

describe("etiquetas de la barra inferior", () => {
  for (const [lang, loc] of [["en", en], ["es", es], ["pt", pt]] as const) {
    it(`${lang}: todas caben en su pestaña a 12 px (≤ ${MAX_CHARS} caracteres)`, () => {
      const tabs = (loc as { tabs: Record<string, string> }).tabs;
      expect(Object.keys(tabs).sort()).toEqual(["chat", "emergency", "library", "nido", "settings"]);
      for (const [key, label] of Object.entries(tabs)) {
        expect({ key, length: [...label].length }).toEqual({ key, length: Math.min([...label].length, MAX_CHARS) });
      }
    });
  }
});
