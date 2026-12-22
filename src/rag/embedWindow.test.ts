/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Un texto que no cabe en la ventana del modelo de búsqueda. Medido con el
 * código de llama.rn 0.13.0-rc.12 compilado en un ordenador (2026-12-22): el
 * vector de «México» (679 fichas) salía idéntico, coseno 1,0000, al del texto
 * calculado justo antes, fuera cual fuera.
 */
import { describe, expect, it, vi } from "vitest";
import { EMBED_MAX_TOKENS, EMBED_WINDOW, fitToWindow } from "./embedWindow";

/** Fichas de mentira: palabras de hasta cuatro letras. */
const count = (t: string) => t.split(/\s+/).filter(Boolean).reduce((n, w) => n + Math.ceil(w.length / 4), 0);
const counter = () => vi.fn(async (t: string) => count(t));

describe("fitToWindow", () => {
  it("lo que cabe se queda igual, y si es corto ni se cuenta", async () => {
    const c = counter();
    expect(await fitToWindow("una pregunta corta", c)).toBe("una pregunta corta");
    expect(c).not.toHaveBeenCalled();
    const text = "abcd ".repeat(EMBED_MAX_TOKENS);
    expect(await fitToWindow(text, c)).toBe(text);
    expect(c).toHaveBeenCalledTimes(1);
  });

  it("de lo que no cabe queda el principio, casi toda la ventana llena", async () => {
    const text = `passage: México\n${"palabra larga ".repeat(600)}`;
    const fit = await fitToWindow(text, counter());
    expect(text.startsWith(fit)).toBe(true);
    expect(count(fit)).toBeLessThanOrEqual(EMBED_MAX_TOKENS);
    expect(count(fit)).toBeGreaterThan(EMBED_MAX_TOKENS * 0.95);
  });

  it("con el inicio y el fin que añade el modelo sobra una ficha, como pide llama.rn", () => {
    expect(EMBED_MAX_TOKENS + 2).toBeLessThan(EMBED_WINDOW);
  });

  it("no parte un emoji ni se queda dando vueltas con fichas de una letra", async () => {
    const fit = await fitToWindow("🔥".repeat(2000), async (t) => t.length);
    expect(fit.length).toBeLessThanOrEqual(EMBED_MAX_TOKENS);
    expect(fit.length % 2).toBe(0);
    expect(fit.isWellFormed()).toBe(true);
    // Un contador que siempre dice que no cabe: acaba igual.
    expect((await fitToWindow("a".repeat(5000), async () => 1e6)).length).toBeLessThanOrEqual(EMBED_MAX_TOKENS);
  });
});
