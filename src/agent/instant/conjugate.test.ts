/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { chatFaults, CHAT_CASES } from "../../eval/lang/chatCases";
import { instantAnswer } from "./index";
import type { Lang } from "./text";

const ask = (q: string, uiLang: Lang) => instantAnswer(q, { now: new Date(2026, 11, 29), uiLang } as never);

describe("conjugar sin modelo", () => {
  // Todo lo que se mide con el modelo y es solo conjugar, sin cambiar una frase.
  const pure = CHAT_CASES.filter((c) => c.group === "verb" && !/(?:pasado|a-ella|past|to-she|passado|para-ela)$/.test(c.id));
  it.each(pure.map((c) => [c.id, c] as const))("%s", (_id, c) => {
    const hit = ask(c.ask, c.lang);
    expect(hit?.kind).toBe("conjugate");
    expect(chatFaults(c, hit!.text)).toEqual([]);
  });
  it.each([
    ["es", "¿cuál es el participio de escribir?", "El participio de «escribir» es «escrito»."],
    ["es", "¿Cuál es el pasado de buy?", "El pasado de «buy» es «bought»."],
    ["es", "gerundio de leer, dormir y reírse", "Gerundio:\n• leer: leyendo\n• dormir: durmiendo\n• reírse: riéndose"],
    ["es", "conjuga tener en presente para vos", "Tener, en presente:\n• vos: tenés"],
    ["en", "what's the past tense of teach?", "The past tense of “teach” is “taught”."],
    ["pt", "qual é o particípio de abrir?", "O particípio de «abrir» é «aberto»."],
  ] as const)("%s · %s", (l, q, a) => expect(ask(q, l)?.text).toBe(a));
  it("los reflexivos llevan su pronombre", () => {
    expect(ask("conjuga levantarse en imperativo", "es")?.text).toContain("levántate");
    expect(ask("conjuga acostarse en presente", "es")?.text).toContain("yo: me acuesto");
  });
  it.each([
    ["es", "¿cuál es el futuro de Cuba?"],
    ["es", "el futuro del poder"],
    ["es", "conjuga el verbo zarandear en presente"],
    ["es", "conjuga la frase yo voy a tu casa"],
    ["en", "what is the future of work?"],
    ["en", "tell me about the past of Rome"],
    ["pt", "qual é o futuro do trabalho?"],
  ] as const)("no es suyo: %s · %s", (l, q) => expect(ask(q, l)?.kind).not.toBe("conjugate"));
});
