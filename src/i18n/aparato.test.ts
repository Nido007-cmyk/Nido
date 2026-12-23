/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NIDO corre en teléfonos y en tablets, y la app habla de «tu teléfono» en
 * todas partes. Catorce textos por idioma decían «tablet», así que en un
 * teléfono hablaban de un aparato que la persona no tiene (2026-12-22).
 */
import { describe, expect, it } from "vitest";
import en from "./locales/en.json";
import es from "./locales/es.json";
import pt from "./locales/pt.json";

function texts(node: unknown, path = ""): Array<[string, string]> {
  if (typeof node === "string") return [[path, node]];
  if (!node || typeof node !== "object") return [];
  return Object.entries(node).flatMap(([k, v]) => texts(v, path ? `${path}.${k}` : k));
}

describe("la app habla de «tu teléfono»", () => {
  it.each([["es", es], ["en", en], ["pt", pt]] as const)("%s: ningún texto lo llama tablet", (_lang, dict) => {
    expect(texts(dict).filter(([, v]) => /\btablets?\b/i.test(v))).toEqual([]);
  });

  it("y ninguna etiqueta de botón acaba en una flecha escrita", () => {
    for (const dict of [es, en, pt]) {
      expect(texts(dict).filter(([, v]) => /→\s*$/.test(v)).map(([k]) => k)).toEqual([]);
    }
  });
});
