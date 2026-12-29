/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { nextCut, nextSliceChars, PRIME_FIRST_CHARS, PRIME_MAX_CHARS, PRIME_MIN_CHARS, sharedChars } from "./primePlan";

describe("leer por adelantado: los trozos", () => {
  it("cuenta lo que dos textos comparten desde el principio", () => {
    expect(sharedChars("", "abc")).toBe(0);
    expect(sharedChars("Eres NIDO. Hoy", "Eres NIDO. Ayer")).toBe(11);
    expect(sharedChars("abc", "abcdef")).toBe(3);
  });

  it("corta antes de un espacio, avanza siempre y acaba en el final", () => {
    const text = "Responde en español, corto y claro. No inventes datos que no estén en las fuentes.\n\nUna\ttabla  con   huecos y supercalifragilisticoespialidoso.";
    for (const size of [1, 7, 20, 60, 500]) {
      let at = 0;
      let steps = 0;
      while (at < text.length) {
        const next = nextCut(text, at, size);
        expect(next).toBeGreaterThan(at);
        if (next < text.length) {
          expect(text[next]).toBe(" ");
          expect(text[next - 1]).toMatch(/[\p{L}\p{N}]/u);
        }
        at = next;
        expect(++steps).toBeLessThan(text.length);
      }
      expect(at).toBe(text.length);
    }
  });

  it("ajusta el trozo a lo que tarda el aparato, sin pasarse de golpe", () => {
    expect(nextSliceChars(160, 1400)).toBe(80); // el doble de lento: la mitad
    expect(nextSliceChars(400, 100)).toBe(800); // muy rápido: como mucho el doble
    expect(nextSliceChars(100, 60_000)).toBe(PRIME_MIN_CHARS);
    expect(nextSliceChars(5000, 1)).toBe(PRIME_MAX_CHARS);
    expect(nextSliceChars(0, 10)).toBe(PRIME_FIRST_CHARS);
    expect(nextSliceChars(10, 0)).toBe(PRIME_FIRST_CHARS);
  });
});
