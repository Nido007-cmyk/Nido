/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 2026-12-16 (Gemma 4 E2B en el catálogo): CatalogItemCard pide la
 * descripción de cada entrada por clave dinámica
 * `catalogDescriptions.${id con los puntos cambiados por _}` y, si falta,
 * enseña en silencio la descripción inglesa del manifiesto (defaultValue).
 * Ninguna guarda lo cazaba: una entrada nueva sin traducir salía en inglés
 * en es y pt sin que fallara nada. Esta guarda exige descripción presente
 * y no vacía para CADA entrada del catálogo firmado, en en, es y pt.
 */
import { describe, expect, it } from "vitest";
import en from "./locales/en.json";
import es from "./locales/es.json";
import pt from "./locales/pt.json";
import { MODEL_CATALOG } from "../models/manifest";

type Locale = typeof en;
const LOCALES: Record<string, Locale> = { en, es, pt };

describe("catalogDescriptions: descripción para cada entrada del catálogo", () => {
  it("cada entrada tiene descripción no vacía en en, es y pt", () => {
    for (const [name, locale] of Object.entries(LOCALES)) {
      const map = (locale as { catalogDescriptions?: Record<string, unknown> }).catalogDescriptions ?? {};
      for (const m of MODEL_CATALOG) {
        const key = m.id.replace(/\./g, "_");
        const text = map[key];
        expect(typeof text, `${name}: catalogDescriptions.${key} debe existir`).toBe("string");
        expect((text as string).trim().length, `${name}: catalogDescriptions.${key} no puede ir vacía`).toBeGreaterThan(0);
      }
    }
  });

  it("la del Gemma 4 E2B dice su peso en los tres idiomas, como la del manifiesto", () => {
    for (const locale of Object.values(LOCALES)) {
      const text = (locale as { catalogDescriptions: Record<string, string> }).catalogDescriptions["gemma-4-e2b-it-q4_0"];
      expect(text).toMatch(/2[.,]8 ?GB/);
      expect(text).toContain("Gemma 4 E4B");
    }
  });
});
