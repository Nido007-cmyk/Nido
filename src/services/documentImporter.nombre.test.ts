/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Importar: qué archivos se pueden elegir, y qué nombre toma la colección si no se escribe uno. */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/", documentDirectory: "file:///docs/" }));
vi.mock("../rag/db", () => ({}));
vi.mock("../rag/embed", () => ({ embeddingEngine: {} }));

import { defaultCollectionName, SUPPORTED_MIME_TYPES } from "./documentImporter";

describe("defaultCollectionName", () => {
  it.each([
    [["notas.txt"], "notas"],
    [["Contrato de renta 2026.pdf"], "Contrato de renta 2026"],
    [["informe.final.md", "b.pdf", "c.pdf"], "informe.final (+2)"],
    [["  doble   espacio .csv"], "doble espacio"],
    [["sin extensión"], "sin extensión"],
    [[".pdf"], "NIDO"],
    [[], "NIDO"],
  ])("%j → %s", (files, name) => {
    expect(defaultCollectionName(files)).toBe(name);
  });

  it("cabe en el tope de 60 del campo, sin partir una letra compuesta, y conserva cuántos van", () => {
    const name = defaultCollectionName([`${"😀".repeat(80)}.txt`, "b.txt"]);
    expect(Array.from(name).length).toBeLessThanOrEqual(60);
    expect(name.endsWith(" (+1)")).toBe(true);
    expect(name).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });
});

describe("lo que el selector de archivos deja elegir", () => {
  it("todo lo que la pantalla promete, con el nombre que Android le da a cada tipo", () => {
    // En Android, un .csv es «text/comma-separated-values» (tablet emulada, 2026-12-22).
    const android: Record<string, string> = {
      ".txt": "text/plain", ".md": "text/markdown", ".csv": "text/comma-separated-values", ".json": "application/json", ".pdf": "application/pdf",
    };
    const texts = Object.values(JSON.parse(readFileSync("src/i18n/locales/es.json", "utf8")) as Record<string, { hint?: unknown }>);
    const promised = texts.map((v) => v?.hint).find((h) => typeof h === "string" && h.includes(".csv"));
    for (const [ext, mime] of Object.entries(android)) {
      expect(promised).toContain(ext);
      expect(SUPPORTED_MIME_TYPES).toContain(mime);
    }
  });
});
