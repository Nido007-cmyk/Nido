/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import { scaledFont } from "./scaledFont";

/** Mismo cálculo del cuerpo que getTypography (sin cargar react-native). */
const getTypography = (s: "compact" | "standard" | "large") =>
  ({ ui: { body: { fontSize: Math.max(13, 15 + (s === "compact" ? -1.5 : s === "large" ? 3 : 0)) } } }) as never;

describe("scaledFont (auditoría 2026-12-15, letra)", () => {
  it("con la letra normal deja el tamaño igual", () => {
    expect(scaledFont(getTypography("standard"), 13)).toBe(13);
  });
  it("con la letra grande crece en la misma proporción que el cuerpo", () => {
    expect(scaledFont(getTypography("large"), 15)).toBe(18);
    expect(scaledFont(getTypography("large"), 13)).toBeGreaterThan(13);
  });
  it("con la letra compacta baja", () => {
    expect(scaledFont(getTypography("compact"), 15)).toBeLessThan(15);
  });
  it("sin tipografía real devuelve el tamaño tal cual", () => {
    expect(scaledFont(undefined, 13)).toBe(13);
    expect(scaledFont({ ui: {} } as never, 13)).toBe(13);
  });
});
