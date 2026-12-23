/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { titleFromQuestion } from "./sessionTitle";
import { readChatScreenSource } from "../ui/chatScreenSource.testkit";

describe("título de chat sin modelo", () => {
  it.each([
    ["¿Qué es la fotosíntesis?", "Qué es la fotosíntesis"],
    ["how do vaccines work?", "How do vaccines work"],
    ["hola, ¿cómo hago RCP a un adulto?", "Cómo hago RCP a un adulto"],
    ["  o que é um buraco negro  ", "O que é um buraco negro"],
  ])("%s → %s", (q, t) => expect(titleFromQuestion(q)).toBe(t));

  it("corta en una palabra entera y marca el corte", () => {
    const t = titleFromQuestion("Compare the French Revolution and the Industrial Revolution in terms of causes");
    expect(t.length).toBeLessThanOrEqual(49);
    expect(t.endsWith("…")).toBe(true);
    expect(t).toMatch(/^Compare the French Revolution and the/);
  });

  it("vacío si no hay texto", () => expect(titleFromQuestion("  ¿?  ")).toBe(""));

  it("I-13: el corte nunca deja un sustituto suelto (cuenta puntos de código)", () => {
    const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
    // 47 letras + emoji + palabra larga: el corte UTF-16 dejaba
    // la mitad alta del emoji como último carácter del título.
    const t1 = titleFromQuestion(`${"a".repeat(47)}😀${"b".repeat(20)}`);
    expect(t1).not.toMatch(LONE);
    expect(t1.endsWith("…")).toBe(true);
    expect(Array.from(t1).length).toBeLessThanOrEqual(49);
    // El emoji que cabe entero, entra entero.
    const t2 = titleFromQuestion(`¿qué significa ${"x ".repeat(10)}😀 en un mensaje de texto largo?`);
    expect(t2).not.toMatch(LONE);
  });
});

describe("el chat ya no pide el título al modelo", () => {
  it("ChatScreen no llama a generateSessionTitle", () => {
    const src = readChatScreenSource();
    expect(src).not.toMatch(/generateSessionTitle\(/);
  });
});
