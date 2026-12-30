/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { pickThreads, threadCandidates, tuningKey, turnSeconds } from "./threadTuning";

describe("con cuántos hilos se trabaja: se mide, no se adivina", () => {
  it("prueba de menos a más, sin ocupar todos los núcleos", () => {
    expect(threadCandidates(8)).toEqual([2, 4, 6]);
    expect(threadCandidates(6)).toEqual([2, 4]);
    expect(threadCandidates(4)).toEqual([2]);
    expect(threadCandidates(null)).toEqual([2, 4]);
  });

  it("gana el que acaba antes un turno corriente, no el que solo escribe o solo lee más deprisa", () => {
    // Tab A9+ con cuatro: 15,7 leyendo y 6,2 escribiendo.
    const four = { threads: 4, read: 15.7, write: 6.2 };
    expect(turnSeconds(four)).toBeCloseTo(38.5, 1);
    expect(pickThreads([{ threads: 2, read: 7, write: 6.4 }, four])).toBe(4); // dos escribe un poco más, pero lee la mitad
    expect(pickThreads([{ threads: 2, read: 14, write: 9 }, four])).toBe(2);
  });

  it("a igualdad se queda con menos: gasta menos batería", () => {
    expect(pickThreads([{ threads: 2, read: 15, write: 6 }, { threads: 4, read: 15.5, write: 6.1 }])).toBe(2);
    expect(pickThreads([{ threads: 2, read: 10, write: 5 }, { threads: 4, read: 20, write: 6 }, { threads: 6, read: 20.2, write: 6 }])).toBe(4);
  });

  it("una medida rota no gana, y sin medidas no se elige nada", () => {
    expect(pickThreads([{ threads: 2, read: 0, write: 0 }, { threads: 4, read: 10, write: 5 }])).toBe(4);
    expect(pickThreads([{ threads: 2, read: 10, write: 0 }])).toBeNull();
    expect(pickThreads([])).toBeNull();
  });

  it("la medida es de ese modelo en ese procesador", () => {
    expect(tuningKey("a.gguf", 8)).not.toBe(tuningKey("b.gguf", 8));
    expect(tuningKey("a.gguf", 8)).not.toBe(tuningKey("a.gguf", 6));
  });
});
