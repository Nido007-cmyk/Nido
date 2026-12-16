/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { cardinal, digitByDigit, englishYear, ordinal } from "./numbers";

describe("voz Kokoro: números en palabras", () => {
  it("español, con apócope delante de mil y millones", () => {
    expect(cardinal(0, "es")).toBe("cero");
    expect(cardinal(21, "es")).toBe("veintiuno");
    expect(cardinal(21000, "es")).toBe("veintiún mil");
    expect(cardinal(101, "es")).toBe("ciento uno");
    expect(cardinal(100, "es")).toBe("cien");
    expect(cardinal(1999, "es")).toBe("mil novecientos noventa y nueve");
    expect(cardinal(1_000_000, "es")).toBe("un millón");
    expect(cardinal(2_500_000, "es")).toBe("dos millones quinientos mil");
  });

  it("portugués, con «e» antes del último grupo", () => {
    expect(cardinal(16, "pt")).toBe("dezesseis");
    expect(cardinal(101, "pt")).toBe("cento e um");
    expect(cardinal(100, "pt")).toBe("cem");
    expect(cardinal(1234, "pt")).toBe("mil duzentos e trinta e quatro");
    expect(cardinal(2_000_000, "pt")).toBe("dois milhões");
  });

  it("inglés, con guion en las decenas y años por pares", () => {
    expect(cardinal(42, "en")).toBe("forty-two");
    expect(cardinal(1_000_001, "en")).toBe("one million one");
    expect(englishYear(1999)).toBe("nineteen ninety-nine");
    expect(englishYear(2005)).toBeNull();
  });

  it("ordinales y cifra a cifra", () => {
    expect(ordinal(3, "es", true)).toBe("tercera");
    expect(ordinal(2, "pt", false)).toBe("segundo");
    expect(ordinal(21, "en", false)).toBe("twenty-first");
    expect(digitByDigit("911", "es")).toBe("nueve uno uno");
    expect(digitByDigit("192", "pt")).toBe("um nove dois");
  });
});
