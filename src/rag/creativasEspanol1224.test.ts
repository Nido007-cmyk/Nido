/**
 * 2026-12-24 (grabación del video, 0.1.159): peticiones creativas en español.
 * 1. «Dame tres ideas para un dia de lluvia con ninos» se contestaba en inglés: sin fuentes,
 *    nada en el prompt decía en qué idioma responder.
 * 2. «Sugiéreme tres juegos para un día de lluvia con niños» no contaba como creativa y
 *    buscaba en las guías (salía la de fiebre infantil).
 */
import { describe, it, expect } from "vitest";
import { assemblePrompt, assembleChatMessages, replyLanguageSection } from "./pure";
import { isCreativeRequest } from "../routing/classify";

describe("el idioma de la respuesta va pegado a la pregunta", () => {
  it("español y portugués, con o sin tildes", () => {
    expect(replyLanguageSection("Dame tres ideas para un dia de lluvia con ninos.")).toContain("Answer in Spanish.");
    expect(replyLanguageSection("Dame tres ideas para un día de lluvia con niños.")).toContain("Answer in Spanish.");
    expect(replyLanguageSection("Me dá três ideias para um dia de chuva com as crianças")).toContain("Answer in Portuguese.");
  });
  it("en inglés no se añade nada", () => {
    expect(replyLanguageSection("Give me three ideas for a rainy day with kids.")).toBe("");
  });
  it("el prompt sin fuentes lo lleva, en las dos formas de montarlo", () => {
    const q = "Dame tres ideas para un dia de lluvia con ninos.";
    expect(assemblePrompt(q, [], "SYS")).toContain("(Answer in Spanish.)");
    const msgs = assembleChatMessages(q, [], "SYS");
    expect(msgs[msgs.length - 1].content).toContain("(Answer in Spanish.)");
  });
});

describe("juegos y actividades son una petición creativa", () => {
  it.each([
    "Sugiéreme tres juegos para un día de lluvia con niños.",
    "Sugiereme tres juegos para un dia de lluvia con ninos",
    "Dame actividades para hacer con niños en casa",
    "Suggest three games for a rainy day",
    "Sugira três jogos para um dia de chuva",
  ])("«%s»", (t) => expect(isCreativeRequest(t)).toBe(true));
  it("una pregunta de datos sobre juegos sigue siendo de datos", () => {
    expect(isCreativeRequest("dame los juegos olímpicos de 2024")).toBe(false);
  });
});
