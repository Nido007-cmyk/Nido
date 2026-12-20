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
});
