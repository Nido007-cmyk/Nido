/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Cómo se pide la respuesta no es de qué trata. «Explain … in detail» ya no
 * contaba en inglés; en español y en portugués sí, y «explícame con detalle cómo
 * se forma un arcoíris» traía una guía de duelo que dice «detalles» y «forma»
 * (tablet emulada, 2026-12-23).
 */
import { describe, expect, it } from "vitest";
import { buildLexicalQuery, rareWordCandidates } from "./pure";

const topic = (q: string) => buildLexicalQuery(q)?.terms.map((t) => t.forms[0]) ?? [];

describe("lo que busca es el tema, no la manera de pedirlo", () => {
  it("con y sin esas palabras se busca lo mismo, en los tres idiomas", () => {
    for (const [asked, plain] of [
      ["explícame con detalle cómo se forma un arcoíris", "cómo se forma un arcoíris"],
      ["explica detalladamente la fotosíntesis", "la fotosíntesis"],
      ["hazme un resumen de la guerra de Troya", "hazme la guerra de Troya"],
      ["describe las diferencias entre rayo y trueno", "rayo y trueno"],
      ["explique em detalhes como se forma um arco-íris", "como se forma um arco-íris"],
      ["faça um resumo detalhado da fotossíntese", "a fotossíntese"],
      ["explain in detail how a rainbow forms", "how a rainbow forms"],
    ]) expect(topic(asked), asked).toEqual(topic(plain));
  });

  it("si solo queda el tema, manda el tema", () => {
    expect(topic("explícame la fotosíntesis")).toEqual(["fotosintesis"]);
  });
});

// 2026-12-30 (relevo, prueba rápida): la frase de encuadre entera tampoco
// es el tema. «Explícame con palabras sencillas por qué se oxida el
// hierro» buscaba «palabras» y «sencillas», y una guía de duelo que las
// dice ganó a la del óxido. Se quita la frase, no la palabra: sin la
// preposición de encuadre, «palabras» sigue siendo tema y se busca.
describe("la frase entera de encuadre no se busca", () => {
  it("con y sin la frase se busca lo mismo, en los tres idiomas", () => {
    for (const [asked, plain] of [
      ["explícame con palabras sencillas por qué se oxida el hierro", "por qué se oxida el hierro"],
      ["explícame en pocas palabras qué es la fotosíntesis", "qué es la fotosíntesis"],
      ["resume en pocas palabras la guerra de Troya", "la guerra de Troya"],
      ["explain in plain words why iron rusts", "why iron rusts"],
      ["explain it in simple words: how does a rainbow form", "how does a rainbow form"],
      ["explique com palavras simples por que o ferro enferruja", "por que o ferro enferruja"],
      ["explique em poucas palavras o que é a fotossíntese", "o que é a fotossíntese"],
    ]) expect(topic(asked), asked).toEqual(topic(plain));
  });

  it("el tema que queda es el de la pregunta, sin la frase", () => {
    expect(topic("Explícame con palabras sencillas por qué se oxida el hierro.")).toEqual(["oxida", "hierro"]);
    expect(topic("Explain in plain words why iron rusts.")).toEqual(["iron", "rusts"]);
    expect(topic("Explique com palavras simples por que o ferro enferruja.")).toEqual(["ferro", "enferruja"]);
  });

  it("sin la frase de encuadre, «palabras» sigue siendo tema y se busca", () => {
    expect(topic("¿qué palabras sencillas riman con corazón?")).toContain("palabras");
    expect(topic("¿qué palabras sencillas riman con corazón?")).toContain("sencillas");
    expect(topic("which plain words mean the same as huge")).toContain("plain");
    expect(topic("which plain words mean the same as huge")).toContain("words");
    expect(topic("que palavras simples rimam com coração")).toContain("palavras");
    expect(topic("que palavras simples rimam com coração")).toContain("simples");
  });

  it("las palabras raras tampoco salen de la frase de encuadre", () => {
    expect(rareWordCandidates("Explícame con palabras sencillas por qué se oxida el hierro")).toEqual(["oxida", "hierro"]);
    expect(rareWordCandidates("¿Qué palabras sencillas riman con corazón?")).toContain("palabras");
  });
});
