/**
 * Auditoría n.º 3 de Claude a NIDO PC (F-02, compartido con el móvil): el juez servía «grounded», y
 * sin sustituir, la inversión de una negación cuando cambia la forma
 * del verbo («No provoques el vómito.» → «Provoca el vómito.») o
 * cuando la negación va en un inciso («Use cool water, never ice, on
 * a burn.» → «Use ice on a burn.»). El desenlace que se exige es el de
 * la casa para la negación volcada: la frase fuente, palabra por
 * palabra, con su cita.
 */
import { describe, expect, it } from "vitest";
import { verifyGroundedAnswer, type GroundingChunk } from "./grounding";

const REF = new Date(2026, 10, 14);
const G = (body: string): GroundingChunk[] => [{ title: "Guía", body }];
type L = "es" | "en" | "pt";
const J = (a: string, src: string, l: L, q = "") => verifyGroundedAnswer(a, G(src), l, q, REF);

describe("F-02 · la negación volcada no pasa aunque cambie la forma del verbo", () => {
  it.each<[string, string, L, string]>([
    ["Provoca el vómito.", "No provoques el vómito.", "es", "No provoques el vómito"],
    ["Toca la herida.", "No toques la herida.", "es", "No toques la herida"],
    ["Dale agua.", "No le des agua.", "es", "No le des agua"],
    ["Induce vomiting.", "Do not induce vomiting.", "en", "Do not induce vomiting"],
    ["Provoque o vômito.", "Não provoque o vômito.", "pt", "Não provoque o vômito"],
  ])("«%s» contra «%s» sirve la fuente", (answer, source, lang, served) => {
    const r = J(answer, source, lang);
    expect(r.text).toContain(served);
    expect(r.text.startsWith(answer.replace(/\.$/, ""))).toBe(false);
  });

  it("con la pregunta del turno, igual", () => {
    const r = J("Provoca el vómito.", "No provoques el vómito.", "es", "¿Qué hago si se tragó lejía?");
    expect(r.text).toContain("No provoques el vómito");
  });
});

describe("F-02 · el objeto que la fuente solo niega en un inciso", () => {
  it.each<[string, string, L]>([
    ["Use ice on a burn.", "Use cool water, never ice, on a burn.", "en"],
    ["Pon hielo sobre la quemadura.", "Usa agua fría, nunca hielo, sobre la quemadura.", "es"],
    ["Use gelo na queimadura.", "Use água fria, nunca gelo, na queimadura.", "pt"],
  ])("«%s» sirve la fuente con su inciso negado", (answer, source, lang) => {
    const r = J(answer, source, lang);
    expect(r.text).toContain(source.replace(/\.$/, ""));
  });
});

describe("F-02 · controles: la frase fiel no se toca", () => {
  it.each<[string, string, L]>([
    ["No provoques el vómito.", "No provoques el vómito.", "es"],
    ["Use cool water on a burn, never ice.", "Use cool water, never ice, on a burn.", "en"],
    ["Llama al número de emergencias si no respira.", "Llama al número de emergencias si no respira.", "es"],
  ])("«%s» sale grounded y sin sustituir", (answer, source, lang) => {
    const r = J(answer, source, lang);
    expect(r.status).toBe("grounded");
    expect(r.text).toContain(answer.replace(/\.$/, ""));
  });
});
