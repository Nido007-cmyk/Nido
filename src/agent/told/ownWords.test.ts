/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { assembleChatMessages, turnLanguage } from "../../rag/pure";
import { MODEL_CATALOG } from "../../models/manifest";
import { inOwnWords, OWN_WORDS_NOTE, takesOwnWordsNote } from "./ownWords";

describe("lo que hace falta ya está en su mensaje", () => {
  it.each([
    ["Dejé a mis hijos con mi suegra. ¿Dónde están mis hijos?", "es"],
    ["Tenía una docena de huevos y usé cinco. ¿Cuántos quedan?", "es"],
    ["My aunt gave me her car. Whose car is it now?", "en"],
    ["Minha tia me deu o carro dela. De quem é o carro agora?", "pt"],
  ])("%s", (q, lang) => expect(inOwnWords(q, "es")).toBe(lang));

  // Aquí las instrucciones de siempre hacen falta: un dato del mundo, un consejo, una orden.
  it.each([
    "¿Cuál es la capital de Francia?",
    "¿Quién fue Simón Bolívar?",
    "Me duele la cabeza. ¿Qué puedo tomar?",
    "Mi hijo tiene fiebre. ¿Es grave?",
    "Mi planta se seca. ¿Cómo la salvo?",
    "Tengo un esguince. ¿Cuánto tarda en curar?",
    "Compré un pollo ayer. ¿Debo tirarlo?",
    "Pon una alarma a las 7",
    "Resume la historia de Cuba",
    "Escribe un mensaje de cumpleaños para mi papá, que cumple 70.",
    "Corrige esta frase: «Haiga lo que haiga, nosotros vinistes temprano».",
    "My dog ate chocolate. What should I do?",
  ])("no: %s", (q) => expect(inOwnWords(q, "es")).toBeNull());

  it("solo va con los modelos a los que les sirvió", () => {
    const takes = MODEL_CATALOG.filter((m) => takesOwnWordsNote(m.id)).map((m) => m.id);
    expect(takes.length).toBeGreaterThan(0);
    expect(takes.every((id) => id.startsWith("qwen2.5-"))).toBe(true);
    expect(takesOwnWordsNote("gemma-4-e2b-it-q4_0")).toBe(false);
    expect(takesOwnWordsNote(undefined)).toBe(false);
  });

  it("quita las reglas de las fuentes y deja la orden de idioma", () => {
    const m = assembleChatMessages("Mi tía me dio su carro. ¿De quién es?", [], "Eres NIDO.", {}, OWN_WORDS_NOTE, false);
    expect(m[0]!.content).not.toMatch(/sources were found/i);
    expect(m[m.length - 1]!.content).toContain(OWN_WORDS_NOTE);
    expect(m[m.length - 1]!.content).toContain("Answer in Spanish");
  });
});

it("la lengua se ve en las letras que solo tiene una", () => {
  expect(turnLanguage("¿Qué significa «me da igual»?")).toBe("es");
  expect(turnLanguage("Escríbele a mi hermana que no llegaré a cenar.")).toBe("es");
  expect(turnLanguage("Escreva para a minha irmã que não vou chegar para o jantar.")).toBe("pt");
});
