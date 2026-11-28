/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.128 (auditoría profunda M-1/M-2): la cortesía al cerrar. Batería de
 * frases en los tres idiomas: lo que antes daba null o guardaba la
 * cortesía como contenido, y lo que NO debe pelarse (la cortesía es lo
 * dicho, lo nombrado o el cuerpo de un mensaje).
 */
import { describe, expect, it } from "vitest";
import { extractToolAction } from "./toolRouter";
import { extractReminderAction, extractTimerAction } from "./actionRouter";
import { extractRememberFact } from "./rememberRouter";
import { classifyPeelingCourtesy, hasTrailingCourtesy, peelTrailingCourtesy } from "./courtesy";

const now = new Date("2026-11-28T10:00:00");

describe("M-1: un arranque con cortesía al cerrar ya no da null (es/en/pt)", () => {
  const cases: Array<[string, Record<string, unknown>]> = [
    ["crea una nota, por favor", { kind: "noteStarter", lang: "es" }],
    ["crea una nota por favor", { kind: "noteStarter", lang: "es" }],
    ["recuérdame, por favor", { kind: "reminderStarter", lang: "es" }],
    ["qué hora es, por favor", { kind: "time", lang: "es" }],
    ["¿qué hora es, por favor?", { kind: "time", lang: "es" }],
    ["lista mis notas por favor", { kind: "noteList", lang: "es" }],
    ["lista mis notas, gracias", { kind: "noteList", lang: "es" }],
    ["lista mis notas, gracias 🙏", { kind: "noteList", lang: "es" }],
    ["remind me, please", { kind: "reminderStarter", lang: "en" }],
    ["what time is it please", { kind: "time", lang: "en" }],
    ["list my notes, thanks", { kind: "noteList", lang: "en" }],
    ["list my notes, thank you", { kind: "noteList", lang: "en" }],
    ["salva uma nota, por favor", { kind: "noteStarter", lang: "pt" }],
    ["que horas são, por gentileza", { kind: "time", lang: "pt" }],
    ["lista as minhas notas pfv", { kind: "noteList", lang: "pt" }],
    ["lista as minhas notas, obrigado", { kind: "noteList", lang: "pt" }],
    ["que horas são, se faz favor", { kind: "time", lang: "pt" }],
    ["qué hora es porfa", { kind: "time", lang: "es" }],
    ["what time is it pls", { kind: "time", lang: "en" }],
    ["qué hora es 😊", { kind: "time", lang: "es" }],
  ];
  it.each(cases)("%s", (text, expected) => {
    expect(extractToolAction(text, now)).toMatchObject(expected);
  });

  it("el temporizador también: «…, por favor» / «… please»", () => {
    expect(extractTimerAction("pon un temporizador de 5 minutos, por favor")).toMatchObject({ durationMs: 300_000 });
    expect(extractTimerAction("set a timer for 5 minutes please")).toMatchObject({ durationMs: 300_000 });
  });
});

describe("M-2: la cortesía no se guarda como contenido", () => {
  it("notas", () => {
    expect(extractToolAction("anota comprar pan, por favor", now)).toMatchObject({ kind: "noteSave", body: "comprar pan" });
    expect(extractToolAction("anota comprar pan porfa", now)).toMatchObject({ kind: "noteSave", body: "comprar pan" });
    expect(extractToolAction("anota comprar pan 🙏", now)).toMatchObject({ kind: "noteSave", body: "comprar pan" });
    expect(extractToolAction("take a note: call mom pls", now)).toMatchObject({ kind: "noteSave", body: "call mom" });
    expect(extractToolAction("anote comprar pão, se faz favor", now)).toMatchObject({ kind: "noteSave", body: "comprar pão" });
    // «crea una nota por favor» ya no crea una nota basura con cuerpo «por favor».
    expect(extractToolAction("crea una nota por favor", now)).toEqual({ kind: "noteStarter", lang: "es" });
  });

  it("recordatorios (los tres idiomas)", () => {
    expect(extractReminderAction("recuérdame comprar leche, por favor", now)).toMatchObject({ text: "comprar leche" });
    expect(extractReminderAction("recuérdame comprar leche mañana a las 9 porfa", now)).toMatchObject({ text: "comprar leche" });
    expect(extractReminderAction("remind me to buy milk, please", now)).toMatchObject({ text: "buy milk" });
    expect(extractReminderAction("remind me to call mom 🙏", now)).toMatchObject({ text: "call mom" });
    expect(extractReminderAction("lembra-me de comprar leite, por favor", now)).toMatchObject({ text: "comprar leite" });
  });

  it("hechos de la memoria larga", () => {
    expect(extractRememberFact("recuerda que mi color favorito es el azul, por favor")).toMatchObject({ content: "mi color favorito es el azul" });
    expect(extractRememberFact("remember that my favorite color is blue, please")).toMatchObject({ content: "my favorite color is blue" });
    expect(extractRememberFact("lembre que minha cor favorita é azul, obrigado")).toMatchObject({ content: "minha cor favorita é azul" });
  });
});

describe("sin sobre-pela: cuando la cortesía ES el contenido, queda íntegra", () => {
  it("mensajes: el cuerpo dictado para otra persona conserva su cortesía", () => {
    expect(extractToolAction("manda un mensaje a Ana: gracias", now)).toMatchObject({ kind: "nidoSend", text: "gracias" });
    expect(extractToolAction("send a message to John: thanks", now)).toMatchObject({ kind: "nidoSend", text: "thanks" });
    expect(extractToolAction("envia uma mensagem para Ana: obrigado", now)).toMatchObject({ kind: "nidoSend", text: "obrigado" });
    expect(extractToolAction("send John a message saying thank you", now)).toMatchObject({ kind: "nidoSend", text: "thank you" });
    expect(extractToolAction("manda un mensaje a Ana: ven a cenar, por favor", now)).toMatchObject({ kind: "nidoSend", text: "ven a cenar, por favor" });
    expect(extractToolAction("send a message to John: call me, please", now)).toMatchObject({ kind: "nidoSend", text: "call me, please" });
  });

  it("lo dicho o lo nombrado", () => {
    expect(extractReminderAction("recuérdame decir gracias", now)).toMatchObject({ text: "decir gracias" });
    expect(extractReminderAction("remind me to say thank you", now)).toMatchObject({ text: "say thank you" });
    expect(extractReminderAction("lembra-me de dizer obrigado", now)).toMatchObject({ text: "dizer obrigado" });
    expect(extractRememberFact("recuerda que mi palabra favorita es gracias")).toMatchObject({ content: "mi palabra favorita es gracias" });
    expect(extractRememberFact("remember that my favorite word is please")).toMatchObject({ content: "my favorite word is please" });
    expect(extractToolAction("anota que tengo que decir gracias", now)).toMatchObject({ body: "tengo que decir gracias" });
    expect(extractToolAction("guarda una nota que diga por favor", now)).toMatchObject({ body: "por favor" });
    expect(extractToolAction("search my notes for please", now)).toMatchObject({ kind: "noteSearch", query: "please" });
    expect(extractToolAction("olvida que digo gracias", now)).toMatchObject({ kind: "memoryForget", query: "digo gracias" });
  });

  it("tras dos puntos, la cortesía es todo lo dictado", () => {
    expect(extractToolAction("anota: gracias", now)).toMatchObject({ kind: "noteSave", body: "gracias" });
    expect(extractToolAction("note: thanks", now)).toMatchObject({ kind: "noteSave", body: "thanks" });
  });

  it("títulos y repeticiones", () => {
    expect(extractToolAction("anota que la canción se llama Por favor", now)).toMatchObject({ body: "la canción se llama Por favor" });
    expect(extractToolAction("add a note: the song is called Please Please Please", now)).toMatchObject({
      body: "the song is called Please Please Please",
    });
  });
});

describe("C-1 (re-auditoría del PR #426): la clase «es/é + forma de petición» no trunca el contenido", () => {
  it("notas: tras la cópula, la cortesía ES el contenido atribuido", () => {
    expect(extractToolAction("anota que la contraseña es por favor", now)).toMatchObject({
      kind: "noteSave",
      body: "la contraseña es por favor",
    });
    expect(extractToolAction("anota que la clave es please", now)).toMatchObject({
      kind: "noteSave",
      body: "la clave es please",
    });
  });

  it("hechos (es/pt): la misma clase en la memoria larga", () => {
    expect(extractRememberFact("recuerda que mi contraseña es por favor")).toMatchObject({
      content: "mi contraseña es por favor",
    });
    expect(extractRememberFact("lembre que minha senha é por favor")).toMatchObject({
      content: "minha senha é por favor",
    });
  });

  it("guardas: la cortesía de mando se sigue pelando", () => {
    expect(extractToolAction("anota que el tren sale a las seis, por favor", now)).toMatchObject({
      kind: "noteSave",
      body: "el tren sale a las seis",
    });
    expect(extractToolAction("qué hora es, porfa", now)).toMatchObject({ kind: "time", lang: "es" });
    expect(extractToolAction("qué hora es porfa", now)).toMatchObject({ kind: "time", lang: "es" });
  });
});

describe("C-2 (re-auditoría del PR #426): la cortesía que abre frase tras un punto se pela", () => {
  const cases: Array<[string, Record<string, unknown>]> = [
    ["crea una nota. Por favor", { kind: "noteStarter", lang: "es" }],
    ["remind me. Please", { kind: "reminderStarter", lang: "en" }],
    ["salva uma nota. Por favor", { kind: "noteStarter", lang: "pt" }],
    ["lista mis notas. Gracias", { kind: "noteList", lang: "es" }],
  ];
  it.each(cases)("%s", (text, expected) => {
    expect(extractToolAction(text, now)).toMatchObject(expected);
  });

  it("el título dentro de la misma frase sigue íntegro", () => {
    expect(extractToolAction("anota que la canción se llama Por favor", now)).toMatchObject({
      body: "la canción se llama Por favor",
    });
    expect(peelTrailingCourtesy("la canción se llama Por favor")).toBe("la canción se llama Por favor");
  });
});

describe("las piezas", () => {
  it("peelTrailingCourtesy: formas medidas, como mucho dos encadenadas, nunca deja vacío", () => {
    expect(peelTrailingCourtesy("lista mis notas, gracias 🙏")).toBe("lista mis notas");
    expect(peelTrailingCourtesy("por favor")).toBe("por favor");
    expect(peelTrailingCourtesy("gracias")).toBe("gracias");
    // Formas sin medir: no se tocan.
    expect(peelTrailingCourtesy("qué hora es plz")).toBe("qué hora es plz");
    expect(peelTrailingCourtesy("qué hora es pf")).toBe("qué hora es pf");
    // Agradecimiento sin coma: no (a menudo es contenido).
    expect(peelTrailingCourtesy("lista mis notas gracias")).toBe("lista mis notas gracias");
    expect(hasTrailingCourtesy("remind me, please")).toBe(true);
    expect(hasTrailingCourtesy("remind me")).toBe(false);
  });

  it("classifyPeelingCourtesy: el pelado manda; si no clasifica, el original; keepRaw protege lo dictado", () => {
    const cls = (t: string) => (t.startsWith("x") ? t : null);
    expect(classifyPeelingCourtesy("x uno, por favor", cls)).toBe("x uno");
    expect(classifyPeelingCourtesy("y uno, por favor", cls)).toBeNull();
    expect(classifyPeelingCourtesy("x uno, por favor", cls, (raw) => raw.includes("por favor"))).toBe("x uno, por favor");
  });
});
