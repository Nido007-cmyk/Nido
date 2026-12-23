// «What do I do if…» no es portugués, ni «my son» español.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { detectTextLang } from "./grounding";
import { detectLexicalLang } from "./pure";

const DETECTORS = [["el del juez y la voz", detectTextLang], ["el de la búsqueda", detectLexicalLang]] as const;

describe.each(DETECTORS)("el idioma de una pregunta en inglés: %s", (_name, langOf) => {
  it("las 493 preguntas en inglés de la prueba de primeros auxilios nunca se leen como portuguesas ni españolas", () => {
    const rows = JSON.parse(readFileSync("src/rag/__fixtures__/auxilioEnIngles.json", "utf8")) as string[][];
    expect(rows.length).toBe(493);
    expect(rows.map((r) => r[1]).filter((q) => !["en", null].includes(langOf(q)))).toEqual([]);
  });

  it.each([
    "what do i do if i burn my hand", "how do i cook rice", "what can you do", "my son ate a battery", "my son swallowed a coin",
    "do you know how to stop a nosebleed", "how do i put my son to sleep",
  ])("«%s»", (q) => {
    expect(["en", null]).toContain(langOf(q));
  });

  it("el español y el portugués se siguen reconociendo, también con alguna palabra inglesa", () => {
    for (const q of [
      "qué hago si mi hijo se quema con agua hirviendo", "quién es el cantante de The Beatles y qué canciones son las mejores",
      "cómo son los niños con síndrome de Down", "he tomado dos pastillas con el desayuno y no sé si es mucho",
    ]) expect(langOf(q), q).toBe("es");
    for (const q of ["o que fazer se meu filho engoliu uma moeda", "qual é a capital do Brasil e a do Peru", "como faço para tirar uma mancha do sofá"]) {
      expect(langOf(q), q).toBe("pt");
    }
  });
});
