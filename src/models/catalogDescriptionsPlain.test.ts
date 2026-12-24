/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 2026-12-24 (idea de BOAR #180, escrita a nuestra manera): la tarjeta de
 * un modelo de respuestas dice para qué sirve, no cómo está hecho. El
 * tamaño ya sale en el botón, y palabras como «RAM», «contexto» o
 * «on-device» no le dicen nada a la mayoría. Esta guarda vigila las
 * descripciones de los modelos de respuestas en los tres idiomas y en el
 * manifiesto.
 */
import { describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { MODEL_CATALOG } from "./manifest";

const JARGON = /\bRAM\b|\bcontext\b|\bcontexto\b|on-device|\bdense\b|\bdenso\b|quantiz|cuantiz|quantiza|\bQ[458]_|instruct|\bA\/B\b|Private Local/i;

describe("catalogDescriptionsPlain: los modelos de respuestas se describen en palabras llanas", () => {
  const llms = MODEL_CATALOG.filter((m) => m.kind === "llm");

  it("hay modelos de respuestas que vigilar", () => {
    expect(llms.length).toBeGreaterThan(5);
  });

  it("ninguna descripción usa jerga técnica, en el manifiesto ni en en, es o pt", () => {
    for (const m of llms) {
      const key = m.id.replace(/\./g, "_");
      const texts: Array<[string, string]> = [
        ["manifiesto", m.description],
        ["en", (en as { catalogDescriptions: Record<string, string> }).catalogDescriptions[key]],
        ["es", (es as { catalogDescriptions: Record<string, string> }).catalogDescriptions[key]],
        ["pt", (pt as { catalogDescriptions: Record<string, string> }).catalogDescriptions[key]],
      ];
      for (const [where, text] of texts) {
        expect(text, `${where}: ${key}`).not.toMatch(JARGON);
      }
    }
  });

  it("el manifiesto y el inglés dicen lo mismo", () => {
    for (const m of llms) {
      const key = m.id.replace(/\./g, "_");
      expect((en as { catalogDescriptions: Record<string, string> }).catalogDescriptions[key]).toBe(m.description);
    }
  });
});
