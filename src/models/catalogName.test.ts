/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/// <reference types="node" />
/** Los paquetes, los mapas y las voces, con su nombre en el idioma de la app. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { catalogName } from "./catalogName";
import { CORPUS_CATALOG, MODEL_CATALOG } from "./manifest";

const t = (l: typeof es) => (key: string, o: { defaultValue: string }) =>
  key.split(".").reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], l) ?? o.defaultValue;
const shown = [...MODEL_CATALOG, ...CORPUS_CATALOG].filter((m) => m.kind !== "llm" && !/^gemma|^lfm2/.test(m.id));

describe("catalogName", () => {
  it("todo lo que no es un modelo de chat tiene nombre en los tres idiomas, y ninguno se queda en inglés", () => {
    for (const m of shown) {
      const names = [es, en, pt].map((l) => catalogName(t(l as typeof es), m));
      expect(names[0], m.id).not.toBe(m.label);
      expect(names[0], m.id).not.toMatch(/\((?:offline map|multilingual search)\)|knowledge base|topics/);
      expect(names[2], m.id).not.toMatch(/\((?:offline map|multilingual search)\)|knowledge base|topics/);
      expect(names[1], m.id).not.toMatch(/multilingual search/);
    }
  });

  it("la variante del buscador multilingüe se llama igual, y los modelos de chat conservan su nombre", () => {
    expect(catalogName(t(es), { id: "nido-esencial-e5", label: "NIDO Essentials (multilingual search)" })).toBe(catalogName(t(es), { id: "nido-esencial" }));
    expect(catalogName(t(es), { id: "qwen2.5-1.5b-instruct-q4km", label: "Qwen2.5-1.5B-Instruct (Q4_K_M)" })).toBe("Qwen2.5-1.5B-Instruct (Q4_K_M)");
    // Una `t` de prueba que devuelve la clave: el nombre del manifiesto.
    expect(catalogName((k: string) => k, { id: "map-tucson", label: "Tucson" })).toBe("Tucson");
  });

  it("los tres idiomas nombran lo mismo", () => {
    expect(Object.keys(en.catalogNames)).toEqual(Object.keys(es.catalogNames));
    expect(Object.keys(pt.catalogNames)).toEqual(Object.keys(es.catalogNames));
  });

  it("ninguna pantalla enseña el nombre del manifiesto de un paquete o un mapa", () => {
    for (const f of ["CatalogItemCard", "MapScreen", "PacksTab"]) {
      expect(readFileSync(`src/ui/${f}.tsx`, "utf8"), f).not.toMatch(/\{(?:item|asset|pack|entry)\.label\}|(?:asset|entry|askedPack)\.label \?\?/);
    }
  });
});
