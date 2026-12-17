/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * 0.1.150 (foto del dueño): «~237MB» en la descripción y «226 MiB» en el
 * botón para el mismo archivo. Las descripciones se muestran sin su nota de
 * tamaño y en el idioma de la app.
 */
import { describe, it, expect } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { catalogDescription, withoutSizeNote } from "./catalogDescription";

const SIZE = /~\s?\d+(?:[.,]\d+)?\s?(?:KB|MB|GB|KiB|MiB|GiB)/;

describe("withoutSizeNote", () => {
  it("quita la nota final y la de paréntesis, y deja lo demás", () => {
    expect(withoutSizeNote("Offline map of Tucson, zooms 10 to 16. ~237MB.")).toBe("Offline map of Tucson, zooms 10 to 16.");
    expect(withoutSizeNote("Mapa de Tucson. ~237 MB.")).toBe("Mapa de Tucson.");
    expect(withoutSizeNote("For phones with less RAM (~0.4GB). Best for quick questions.")).toBe(
      "For phones with less RAM. Best for quick questions."
    );
    expect(withoutSizeNote("Powerful. Needs more resources (~4.7GB).")).toBe("Powerful. Needs more resources.");
    expect(withoutSizeNote("Para teléfonos (~1,2 GB).")).toBe("Para teléfonos.");
    expect(withoutSizeNote("+ 1,000 more topics and guides (~1.87MB extra download).")).toBe("+ 1,000 more topics and guides.");
    expect(withoutSizeNote("Completo y más (~169 MB de descarga extra).")).toBe("Completo y más.");
  });

  it("no toca cifras que no son tamaños", () => {
    const s = "Introductions of Wikipedia's ~50,000 Vital Articles, for phones with 6 GB of RAM or more.";
    expect(withoutSizeNote(s)).toBe(s);
  });

  it.each([
    ["en", en],
    ["es", es],
    ["pt", pt],
  ] as const)("ninguna descripción del catálogo en %s conserva un tamaño", (_lang, dict) => {
    const all = (dict as { catalogDescriptions: Record<string, string> }).catalogDescriptions;
    expect(Object.keys(all).length).toBeGreaterThan(10);
    for (const [id, text] of Object.entries(all)) {
      const out = withoutSizeNote(text);
      expect(out, id).not.toMatch(SIZE);
      expect(out.length, id).toBeGreaterThan(10);
      expect(out, id).not.toMatch(/\s[.,]|\(\s*\)|\s{2}/);
    }
  });
});

describe("catalogDescription", () => {
  const dicts = { en, es } as Record<string, { catalogDescriptions: Record<string, string> }>;
  const tFor = (lang: string) => (key: string, o?: { defaultValue?: string }) =>
    dicts[lang].catalogDescriptions[key.replace("catalogDescriptions.", "")] ?? o?.defaultValue ?? key;

  it("usa la traducción del idioma de la app, sin la nota de tamaño", () => {
    const out = catalogDescription(tFor("es"), { id: "map-tucson", description: "Offline map of Tucson. ~237MB." });
    expect(out.startsWith("Mapa sin conexión de Tucson")).toBe(true);
    expect(out).not.toMatch(SIZE);
  });

  it("sin traducción cae al texto del manifiesto, también limpio", () => {
    expect(catalogDescription(tFor("en"), { id: "no-such-id", description: "Something new. ~12MB." })).toBe("Something new.");
  });
});
