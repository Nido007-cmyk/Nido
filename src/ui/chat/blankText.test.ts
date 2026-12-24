/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { isBlankMessageText } from "./blankText";

describe("I-14 · isBlankMessageText: la decisión de vacío del chat", () => {
  it("vacío de verdad: espacios y cada invisible de la familia", () => {
    expect(isBlankMessageText("")).toBe(true);
    expect(isBlankMessageText("   \n\t ")).toBe(true);
    for (const ch of ["​", "⁠", "ᅟ", "ᅠ", "⠀", "­", "͏", "؜", "᠎", "‌", "‍", "﻿"]) {
      expect(isBlankMessageText(ch)).toBe(true);
      expect(isBlankMessageText(` ${ch} `)).toBe(true);
    }
    expect(isBlankMessageText("​⁠⠀")).toBe(true);
  });

  it("con una sola letra ya no es vacío, aunque la rodeen invisibles", () => {
    expect(isBlankMessageText("a")).toBe(false);
    expect(isBlankMessageText("​a⁠")).toBe(false);
    expect(isBlankMessageText("¿qué tal?")).toBe(false);
    expect(isBlankMessageText("😀")).toBe(false);
  });

  it("resto de I-14: marcas de dirección, controles bidi, operadores invisibles, selectores, objeto y etiquetas", () => {
    for (const ch of ["\u200E", "\u200F", "\u202A", "\u202E", "\u2066", "\u2069", "\u2061", "\u2064", "\uFFA0", "\uFE0F", "\uFFFC", "\u{E0020}", "\u{E007F}", "\u{E0101}", "\u180B"]) {
      expect(isBlankMessageText(ch), ch.codePointAt(0)!.toString(16)).toBe(true);
      expect(isBlankMessageText(` ${ch}${ch} `)).toBe(true);
    }
  });

  it("junto a lo que sí se ve, cuenta como texto: emoji con selector, bandera con etiquetas, texto árabe con marca", () => {
    expect(isBlankMessageText("❤\uFE0F")).toBe(false);
    expect(isBlankMessageText("🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}")).toBe(false);
    expect(isBlankMessageText("\u200Fمرحبا")).toBe(false);
  });
});
