/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
// Auditoría profesional 0.1.149: norm() tiene una ruta rápida para
// texto latino (paso 8, Hermes). Debe dar EXACTAMENTE lo mismo que el
// camino completo, para cualquier texto.
import { describe, expect, it } from "vitest";
import { normForTests, normFull } from "./toolRouter";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const POOL =
  "abcxyzABCXYZ ÁÉÍÓÚáéíóúÑñÇçÃãÕõÜüÀàÂâÊêÔôÄÖäößØøÆæŁłŒœĞğŞşİıǄǅǆ" +
  "  \t\n\r\f\u000b  　﻿́̃" +
  "0123456789.,;:¿?¡!«»“”—–-_/\\" +
  "ДЖжΣσ漢字🙂";

describe("norm(): la ruta rápida latina da lo mismo que la completa", () => {
  it("frases típicas", () => {
    for (const s of [
      "Cumpleaños de Ana",
      "  Receta   de PAN\tcon flores\n",
      "Nota: São João, coração",
      "Crème brûlée à la française",
      "İstanbul ı",
      "Straße Øre Æble",
      "",
      "   ",
      "café con leche",
    ]) {
      expect(normForTests(s)).toBe(normFull(s));
    }
  });

  it("20.000 cadenas al azar", () => {
    const r = rng(149);
    for (let n = 0; n < 20000; n++) {
      const len = Math.floor(r() * 40);
      let s = "";
      for (let i = 0; i < len; i++) s += [...POOL][Math.floor(r() * [...POOL].length)];
      expect(normForTests(s)).toBe(normFull(s));
    }
  });

  it("todo el rango U+0000 a U+024F, carácter a carácter y en pares", () => {
    for (let c = 0; c <= 0x24f; c++) {
      const ch = String.fromCharCode(c);
      expect(normForTests(ch)).toBe(normFull(ch));
      expect(normForTests(`a${ch}${ch}b`)).toBe(normFull(`a${ch}${ch}b`));
    }
  });
});
