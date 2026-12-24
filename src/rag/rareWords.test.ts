/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 2026-12-24 (idea de BOAR, «palabras raras que conservan su pasaje»): un
 * nombre poco común de la pregunta que la búsqueda por vectores confunde
 * con uno común no pierde sus propios pasajes. Sin palabras raras, la
 * fusión queda igual que antes.
 */
import { describe, expect, it } from "vitest";
import { fuseRetrievalResults, isRareCount, rareWordCandidates } from "./pure";
import type { RetrievedChunk } from "./retrieve.types";

const chunk = (id: string, title: string, body: string, score: number, extra: Partial<RetrievedChunk> = {}): RetrievedChunk => ({
  chunkId: id,
  docId: `doc:${id}`,
  title,
  body,
  score,
  matchType: "semantic",
  sourceKind: "builtin",
  ...extra,
});

describe("rareWordCandidates e isRareCount", () => {
  it("toma las palabras de 4 letras o más, sin vacías, acentos ni números sueltos", () => {
    expect(rareWordCandidates("What is Glamsterdam and what are its headline features?")).toEqual(["glamsterdam", "headline", "features"]);
    expect(rareWordCandidates("¿Qué es la Hipófisis en 2026?")).toEqual(["hipofisis"]);
  });

  it("rara es la que sale en algún pasaje y en pocos", () => {
    expect(isRareCount(0, 100_000)).toBe(false);
    expect(isRareCount(3, 100_000)).toBe(true);
    expect(isRareCount(100, 100_000)).toBe(true);
    expect(isRareCount(101, 100_000)).toBe(false);
    expect(isRareCount(20, 2_000)).toBe(true);
    expect(isRareCount(501, 10_000_000)).toBe(false);
  });
});

describe("fuseRetrievalResults con palabras raras", () => {
  // Tres pasajes de Ámsterdam ganan por vectores; el de Glamsterdam solo lo trae la búsqueda léxica, flojo.
  const semantic = [
    chunk("a1", "Amsterdam", "Amsterdam is the capital of the Netherlands.", 0.88, { rawScore: 0.88 }),
    chunk("a2", "Dam Square", "Dam Square is in Amsterdam.", 0.87, { rawScore: 0.87 }),
    chunk("a3", "Amstelveen", "Amstelveen is near Amsterdam.", 0.86, { rawScore: 0.86 }),
  ];
  const lexical = [chunk("g1", "Glamsterdam", "Glamsterdam is a planned network upgrade with several headline features.", 2, { matchType: "lexical", termCoverage: 1 / 3 })];

  it("sin la palabra rara, el pasaje de Glamsterdam se queda fuera", () => {
    const out = fuseRetrievalResults([], semantic, 3, undefined, 0.5);
    expect(out.map((c) => c.chunkId)).toEqual(["a1", "a2", "a3"]);
  });

  it("con la palabra rara, su pasaje entra en lugar del más flojo, aunque su cobertura sea baja", () => {
    const out = fuseRetrievalResults(lexical, semantic, 3, { lexical: 0.1, semantic: 0.9 }, 0.5, ["glamsterdam"]);
    expect(out.map((c) => c.chunkId)).toContain("g1");
    expect(out).toHaveLength(3);
    expect(out.map((c) => c.chunkId)).not.toContain("a3");
  });

  it("sin palabras raras la fusión es la misma de siempre", () => {
    const a = fuseRetrievalResults(lexical, semantic, 3, { lexical: 0.1, semantic: 0.9 }, 0.5);
    const b = fuseRetrievalResults(lexical, semantic, 3, { lexical: 0.1, semantic: 0.9 }, 0.5, []);
    expect(b).toEqual(a);
  });

  it("una palabra rara sube como mucho sus dos mejores pasajes", () => {
    const many = [1, 2, 3, 4].map((i) => chunk(`k${i}`, `Khalifa ${i}`, "Burj Khalifa", 1 - i * 0.01, { matchType: "lexical", termCoverage: 1, docId: `doc:k${i}` }));
    const others = [1, 2, 3, 4].map((i) => chunk(`b${i}`, `Baikal ${i}`, "Lake Baikal", 0.9 - i * 0.01, { rawScore: 0.9, docId: `doc:b${i}` }));
    const out = fuseRetrievalResults(many, others, 4, { lexical: 0.01, semantic: 0.99 }, 0.5, ["khalifa"]);
    expect(out.filter((c) => c.title.startsWith("Khalifa"))).toHaveLength(2);
  });

  it("no echa un pasaje del usuario para hacer sitio", () => {
    const user = chunk("u1", "Mis notas", "Notas sobre el viaje.", 0.95, { rawScore: 0.95, sourceKind: "user" });
    const out = fuseRetrievalResults(lexical, [user, ...semantic.slice(0, 1)], 2, { lexical: 0.1, semantic: 0.9 }, 0.5, ["glamsterdam"]);
    expect(out.map((c) => c.chunkId)).toEqual(expect.arrayContaining(["u1", "g1"]));
  });
});
