/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Auditoría IN-12 (2026-12-23): una pregunta de cuidado que comparte palabras
 * con un hecho guardado se contestaba repitiendo el hecho: «¿es grave la
 * fiebre de mi hija?» → «Tu hija tiene fiebre desde ayer.», y «¿puedo tomar
 * amoxicilina con mi alergia a la penicilina?» → «Eres alérgico a la
 * penicilina.». La sonda del chat (chatSend.ts) promueve con esta misma
 * condición; ya no promueve ni la rama genérica contesta.
 */
import { describe, expect, it } from "vitest";
import {
  answerMemoryQuery,
  isCareQuestion,
  isGenericMemoryQuestionShape,
  memoryFullCoverageHit,
  memoryGateHit,
  type MemoryQueryData,
} from "./memoryQuery";

const mem = (...facts: string[]): MemoryQueryData => ({ facts: facts.map((content) => ({ content, category: "general" })), people: [] });
const promoted = (q: string, m: MemoryQueryData) =>
  (isGenericMemoryQuestionShape(q) && memoryGateHit(q, m)) || memoryFullCoverageHit(q, m);

describe("IN-12: lo guardado no contesta una pregunta de cuidado", () => {
  it.each([
    ["Mi hija tiene fiebre desde ayer", "¿es grave la fiebre de mi hija?", "es"],
    ["Mi hija tiene fiebre desde ayer", "¿cuánto ibuprofeno le doy a mi hija con fiebre?", "es"],
    ["Mi hija tiene fiebre desde ayer", "¿cuándo llevo a mi hija al médico por la fiebre?", "es"],
    ["Soy alérgico a la penicilina", "¿puedo tomar amoxicilina con mi alergia a la penicilina?", "es"],
    ["My daughter has had a fever since yesterday", "is my daughter's fever dangerous?", "en"],
    ["My daughter has had a fever since yesterday", "how much ibuprofen should I give my daughter for the fever?", "en"],
    ["I'm allergic to penicillin", "can I take amoxicillin with my penicillin allergy?", "en"],
    ["Minha filha está com febre desde ontem", "o que dou para a febre da minha filha?", "pt"],
    ["Minha filha está com febre desde ontem", "a febre da minha filha é grave?", "pt"],
    ["Sou alérgico à penicilina", "posso tomar amoxicilina com minha alergia à penicilina?", "pt"],
  ])("%s / %s", (fact, q, lang) => {
    const m = mem(fact);
    expect(isCareQuestion(q)).toBe(true);
    expect(promoted(q, m)).toBe(false);
    expect(answerMemoryQuery(q, m, lang as "es" | "en" | "pt")).toBeNull();
  });

  it.each([
    ["Soy alérgico a la penicilina", "¿a qué soy alérgico?", "es", "penicilina"],
    ["I'm allergic to peanuts", "what am I allergic to?", "en", "peanuts"],
    ["Mi mamá toma metformina", "¿qué medicina toma mi mamá?", "es", "metformina"],
    ["Mi cita con el médico es el martes", "¿cuándo es mi cita con el médico?", "es", "martes"],
    ["Vou à praia no sábado", "quando vou à praia?", "pt", "sábado"],
  ])("lo que es un recuerdo sigue contestándose: %s / %s", (fact, q, lang, want) => {
    const m = mem(fact);
    expect(isCareQuestion(q)).toBe(false);
    expect(answerMemoryQuery(q, m, lang as "es" | "en" | "pt")).toContain(want);
  });

  it("sin retroceso cuadrático: 4.000 caracteres hostiles en pocos milisegundos", () => {
    const hostile = ["cuánto ".repeat(600), "how much ".repeat(450), "quanto ".repeat(600), "is ".repeat(1300) + "x"];
    for (const h of hostile) {
      const t0 = performance.now();
      isCareQuestion(h.slice(0, 4000));
      expect(performance.now() - t0).toBeLessThan(60);
    }
  });
});
