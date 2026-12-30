/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { instantAnswer } from "./index";
import { firstSentences, splitLengthAsk, withoutSentenceCount } from "./lengthAsk";
import { phone } from "./testkit";
import type { Lang } from "./text";

const count = (t: string) => t.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/u).length;

describe("respuestas al momento: una petición de largo al final no tapa la respuesta escrita", () => {
  it.each<[Lang, string, number]>([
    ["en", "Why is the sky blue? Answer in two sentences.", 2],
    ["en", "Why is the sky blue? In one sentence.", 1],
    ["en", "why is the sky blue? keep it short", 2],
    ["es", "¿Por qué el cielo es azul? Responde en dos frases.", 2],
    ["es", "¿Por qué el cielo es azul? En una frase.", 1],
    ["es", "¿Por qué el cielo es azul? Sé breve.", 2],
    ["pt", "Por que o céu é azul? Responda em duas frases.", 2],
    ["pt", "Por que o céu é azul? Seja breve.", 2],
    ["en", "Explain in two sentences why the sky is blue", 2],
    ["es", "explica en dos frases por que el cielo es azul", 2],
    ["es", "Explícame por qué el cielo es azul en dos frases", 2],
    ["es", "dime en una frase por qué el cielo es azul", 1],
    ["pt", "explique em duas frases por que o ceu e azul", 2],
  ])("%s: %s", (l, q, n) => {
    const hit = instantAnswer(q, phone(l));
    expect(hit?.kind).toBe("known:why:skyBlue");
    expect(count(hit!.text)).toBeLessThanOrEqual(n);
    expect(hit!.text.length).toBeGreaterThan(20);
  });

  it("sin coletilla, la respuesta sale entera como antes", () => {
    const full = instantAnswer("Why is the sky blue?", phone("en"))!.text;
    expect(count(full)).toBeGreaterThan(2);
    expect(instantAnswer("Why is the sky blue? Answer in two sentences.", phone("en"))!.text).toBe(firstSentences(full, 2));
  });

  it("lo que no es de aquí sigue sin respuesta al momento", () => {
    expect(instantAnswer("How do rainbows form? Keep it short.", phone("en"))).toBeNull();
    expect(instantAnswer("Explain quantum computing in two sentences.", phone("en"))).toBeNull();
  });

  it("la coletilla sola no es una pregunta", () => {
    expect(splitLengthAsk("Answer in two sentences.")).toBeNull();
    expect(splitLengthAsk("Sé breve.")).toBeNull();
    expect(splitLengthAsk("Write a poem in four lines")).toEqual({ rest: "Write a poem", sentences: 4 });
  });

  it("«explícame por qué…» sin pedir largo da la respuesta entera", () => {
    const full = instantAnswer("¿Por qué el cielo es azul?", phone("es"))!.text;
    expect(instantAnswer("explícame por qué el cielo es azul", phone("es"))!.text).toBe(full);
    expect(instantAnswer("tell me why the sky is blue", phone("en"))?.kind).toBe("known:why:skyBlue");
  });

  it("para buscar, la petición de largo no es parte del tema", () => {
    expect(withoutSentenceCount("explica en dos frases cómo se forman los volcanes")).toBe("cómo se forman los volcanes");
    expect(withoutSentenceCount("How do volcanoes form? Answer in two sentences.")).toBe("How do volcanoes form");
    expect(withoutSentenceCount("explique em uma frase o que é um vulcão")).toBe("o que é um vulcão");
    for (const same of ["resúmeme la guía de RCP en pocas palabras", "no puede hablar frases enteras", "¿qué hago con una quemadura?", "Responde en dos frases"]) expect(withoutSentenceCount(same)).toBe(same);
  });
});
