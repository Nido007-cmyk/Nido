/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Importar sin escribir un nombre: la colección toma el del primer archivo. */
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/", documentDirectory: "file:///docs/" }));
vi.mock("../rag/db", () => ({}));
vi.mock("../rag/embed", () => ({ embeddingEngine: {} }));

import { defaultCollectionName } from "./documentImporter";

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
