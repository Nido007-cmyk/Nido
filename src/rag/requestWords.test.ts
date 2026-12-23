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
import { buildLexicalQuery } from "./pure";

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
