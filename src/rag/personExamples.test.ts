/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { CHAT_CASES } from "../eval/lang/chatCases";
import { MODEL_CATALOG } from "../models/manifest";
import { personExamples } from "./personExamples";
import { replyLanguageSection, turnLanguage } from "./pure";

const SMALL = "qwen2.5-1.5b-instruct-q4km";
const kind = (q: string, model: string | undefined = SMALL): string => {
  const e = personExamples(q, model);
  return e.length === 0 ? "nada" : /^(?:Escr[ei][bv]|Write)/.test(e[0]!.text) ? "escribir" : "personas";
};

describe("los ejemplos de las personas", () => {
  it.each(CHAT_CASES.filter((c) => c.group === "draft").map((c) => c.ask))("escribir por ti: %s", (q) => expect(kind(q)).toBe("escribir"));
  it.each(CHAT_CASES.filter((c) => c.group === "person").map((c) => c.ask))("quién a quién: %s", (q) => expect(kind(q)).toBe("personas"));
  it.each([
    "Me siento triste. ¿Qué hago?",
    "Tengo fiebre. ¿Qué tomo?",
    "I feel tired today. What should I do?",
    "Compré cinco manzanas y le regalé dos a mi hermana. ¿Cuántas me quedan?",
    "¿Cuál es la capital de Francia?",
    "Escribe un cuento sobre un dragón",
    "Conjuga el verbo tener en presente",
    "hola",
  ])("no hacen falta: %s", (q) => expect(kind(q)).toBe("nada"));
  it("solo con los modelos en que se midió, y están en el catálogo", () => {
    const q = "Mi suegra me invitó a comer. ¿Quién invitó a quién?";
    expect(kind(q, "gemma-4-e2b-it-q4_0")).toBe("nada");
    expect(kind(q, "lfm3-1.7b-br-q4km")).toBe("personas");
    expect(personExamples(q, undefined)).toEqual([]);
    expect(MODEL_CATALOG.map((m) => m.id)).toEqual(expect.arrayContaining([SMALL, "qwen2.5-0.5b-instruct-q4km", "lfm3-1.7b-br-q4km"]));
  });
});

describe("la lengua del turno", () => {
  it.each(CHAT_CASES.map((c) => [c.lang, c.ask] as const))("%s · %s", (lang, q) => expect(turnLanguage(q)).toBe(lang));
  it.each([
    ["es", "¿Quién eres?"], ["es", "Cuéntame un chiste"], ["es", "hola"], ["es", "mi mamá está enferma"],
    ["pt", "Quem é você?"], ["pt", "Me conte uma piada"], ["pt", "minha mãe está doente"],
    ["en", "who are you"], ["en", "tell me a joke"],
  ] as const)("frases cortas · %s · %s", (lang, q) => expect(turnLanguage(q)).toBe(lang));
  it("sin nada que lo diga, no se inventa", () => {
    expect(turnLanguage("Toby")).toBeNull();
    expect(replyLanguageSection("ok")).toBe("");
  });
});
