/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Auditoría del móvil, 2026-12-29 (VO-1 a VO-4): décadas, códigos de moneda,
 * potencias y versiones que la voz leía como otra cosa.
 */
import { describe, expect, it } from "vitest";
import { normalizeForKokoro } from "./normalize";

describe("lo que la voz decía mal", () => {
  it.each([
    ["en", "In the 1980s", "In the nineteen eighties"],
    ["en", "the 80s and the 2000s", "the eighties and the two thousands"],
    ["en", "Wait 80s", "Wait eighty seconds"],
    ["es", "la música de los 80s", "la música de los ochenta"],
    ["es", "Cuesta $350 USD", "Cuesta trescientos cincuenta dólares"],
    ["es", "Son USD 20.50", "Son veinte dólares con cincuenta centavos"],
    ["es", "$350 dólares", "trescientos cincuenta dólares"],
    ["es", "$1,500 MXN", "mil quinientos pesos mexicanos"],
    ["es", "Cuesta $350", "Cuesta trescientos cincuenta pesos"],
    ["pt", "Custa US$ 350", "Custa trezentos e cinquenta dólares"],
    ["es", "10^6", "diez elevado a seis"],
    ["en", "10⁶", "ten to the power of six"],
    ["es", "2^-3", "dos elevado a menos tres"],
    ["es", "5 m² de tela", "cinco metros cuadrados de tela"],
    ["es", "la v0.1.160", "la versión cero punto uno punto ciento sesenta"],
    ["es", "la versión v0.1.160", "la versión cero punto uno punto ciento sesenta"],
    ["en", "v1.2", "version one point two"],
    ["es", "vitamina B12", "vitamina be doce"],
  ] as const)("%s: %s", (lang, text, said) => expect(normalizeForKokoro(text, lang)).toBe(said));

  it("cuesta poco con un texto raro", () => {
    for (const t of ["$".repeat(4000), "1".repeat(4000), "v1.".repeat(1300), "1^".repeat(2000), "USD ".repeat(1000), "$1 ".repeat(1300)]) {
      const t0 = performance.now();
      normalizeForKokoro(t, "es");
      expect(performance.now() - t0).toBeLessThan(400);
    }
  });
});
