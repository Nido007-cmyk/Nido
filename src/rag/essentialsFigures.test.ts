/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
// Observación de la casa sobre la #779: la enciclopedia se anunciaba con
// cuatro cifras distintas. La verdadera es la de los textos que viajan en la
// app, y cada sitio que la dice se compara con ella.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const LANGS = ["es", "en", "pt"] as const;
const count = Object.fromEntries(LANGS.map((l) => [l, (JSON.parse(read(`assets/essentials/${l}.json`)) as unknown[]).length]));
const index = JSON.parse(read("assets/essentials/vectors/index.json")) as { counts: Record<string, number>; files: Record<string, string>; dims: number };

it("hay un vector por texto, en cada idioma", () => {
  expect(index.counts).toEqual(count);
  for (const file of Object.keys(index.files)) {
    expect(readFileSync(new URL(`../../assets/essentials/vectors/${file}`, import.meta.url)).length, file).toBe(count[file.slice(0, 2)] * index.dims);
  }
});

it("la app, los documentos y la atribución dicen esa cifra, idioma por idioma", () => {
  const licenses = (l: string) => JSON.parse(read(`src/i18n/locales/${l}.json`)) as { licenses: { knowledgeBody: string }; catalogDescriptions: { standard: string } };
  const places: Array<[string, string, "." | ","]> = [
    ...LANGS.flatMap((l): Array<[string, string, "." | ","]> => {
      const t = licenses(l);
      const sep = l === "en" ? "," : ".";
      return [[`${l} licencias`, t.licenses.knowledgeBody, sep], [`${l} asistente`, t.catalogDescriptions.standard, sep]];
    }),
    ...(["ATTRIBUTION.md", "ARCHITECTURE.md", "docs/MODELS.md", "docs/KNOWLEDGE_PACKS.md", "assets/essentials/ATTRIBUTION.txt", "src/models/manifest.ts"] as const).map((p): [string, string, ","] => [p, read(p), ","]),
    ...(["ATTRIBUTION.es.md", "ARCHITECTURE.es.md", "docs/es/MODELS.md", "docs/es/KNOWLEDGE_PACKS.md", "src/rag/essentials.ts"] as const).map((p): [string, string, "."] => [p, read(p), "."]),
  ];
  for (const [where, text, sep] of places) {
    for (const l of LANGS) expect(text, `${where} (${l})`).toContain(`${Math.floor(count[l] / 1000)}${sep}${String(count[l] % 1000).padStart(3, "0")}`);
    expect(text, where).not.toMatch(/2[.,]9\d\d (temas|textos|topics)|3[.,][08]00 (temas|encyclopedia|topics)|\b858 (temas|topics|article|introduc)/);
  }
});

it("la atribución completa va con los textos, dentro del APK", () => {
  const notice = read("assets/essentials/ATTRIBUTION.txt");
  for (const part of ["Wikipedia contributors", "https://creativecommons.org/licenses/by-sa/4.0/", "Changes made by NIDO", "shared under the same license"]) expect(notice).toContain(part);
  expect(read("plugins/withBundledPacks.js")).toContain('"ATTRIBUTION.txt"');
});
