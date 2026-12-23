/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Los textos fijos con los que se mide la búsqueda (eval/corpus): los 858
 * artículos que la app trajo hasta la 0.1.156 y los dos conjuntos
 * descargables. La app ya no los siembra (la sustituye la enciclopedia de
 * essentials.ts), pero las mediciones de src/eval y las pruebas de
 * recuperación se comparan entre versiones, y solo valen si no cambian.
 * assets/packs/ guarda otra copia de los descargables: son los bytes que las
 * versiones publicadas siguen bajando.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const BUNDLED_CORPUS_SHA256 =
  "0a4581b414c83e23ff750705c137461ad14f8ee96fd378971bba632952bd9468";
const BUNDLED_CORPUS_DOCS = 858;

function sha256OfCorpusFile(file: string): string {
  const [here, published] = ["eval/corpus", "assets/packs"].map((dir) =>
    createHash("sha256").update(readFileSync(new URL(`../../${dir}/${file}`, import.meta.url))).digest("hex"),
  );
  expect(published, file).toBe(here);
  return here;
}

describe("los textos fijos de las mediciones", () => {
  it("su huella y su conteo son los declarados", () => {
    const raw = readFileSync(
      new URL("../../eval/corpus/corpus.json", import.meta.url),
    );
    expect(createHash("sha256").update(raw).digest("hex")).toBe(BUNDLED_CORPUS_SHA256);
    const docs = JSON.parse(raw.toString("utf8")) as unknown[];
    expect(Array.isArray(docs)).toBe(true);
    expect(docs.length).toBe(BUNDLED_CORPUS_DOCS);
  });

  it("los conjuntos descargables no se tocan, ni aquí ni donde los bajan las versiones publicadas", () => {
    expect(sha256OfCorpusFile("corpus-standard.json")).toBe(
      "2aeff76db48098851e1304fb37dc8013d9facf9214395897e7e05f276f85d2ff",
    );
    expect(sha256OfCorpusFile("corpus-full.json")).toBe(
      "6d602003bb9da59200e3e55b75b9e15bb073a4b9b1357da2c2d47b2803c570be",
    );
  });
});
