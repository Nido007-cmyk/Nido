/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Fuga de gas y descarga eléctrica: texto fijo, sin modelo. Hasta la 0.1.156
 * «huele a gas en casa» abría la guía del monóxido, que dice que no se huele, y
 * «choque elétrico, o que faço» la de los rayos.
 */
import { describe, expect, it } from "vitest";
import { matchSafetyAnswer, withCountryNumber, type SafetyLang } from "./safetyAnswers";

const kind = (q: string, lang: SafetyLang = "es") => matchSafetyAnswer(q, lang)?.kind ?? null;

describe("fuga de gas", () => {
  it.each([
    "huele a gas en casa", "¿huele a gas, qué hago?", "huele mucho a gas en la cocina", "hay una fuga de gas", "se está saliendo el gas", "dejé el gas abierto",
    "it smells like gas at home", "I smell gas", "gas leak what do I do", "there is a gas leak in the kitchen", "I left the gas on",
    "cheiro de gás em casa", "vazamento de gás, o que faço?", "está cheirando a gás", "o gás está vazando", "deixei o gás aberto",
  ])("«%s»", (q) => expect(kind(q)).toBe("gas-leak"));
});

describe("descarga eléctrica", () => {
  it.each([
    "me electrocuté", "mi hijo se electrocutó", "está electrocutado", "le dio la corriente a mi papá", "me dio toques la lavadora", "¿qué hago con una descarga eléctrica?", "tocó un cable pelado",
    "electric shock what do I do", "he got electrocuted", "my son was shocked by an outlet", "she touched a live wire",
    "choque elétrico, o que faço?", "ele levou um choque", "minha filha foi eletrocutada", "ela está grudada na tomada",
  ])("«%s»", (q) => expect(kind(q)).toBe("electric-shock"));
});

describe("lo que se parece y no es", () => {
  it.each([
    "¿qué es una descarga eléctrica?", "what is an electric shock?", "cómo evitar una fuga de gas", "how do I prevent electric shock", "¿cuánto cuesta el gas?", "qué detector de gas compro",
    "ayer hubo una fuga de gas en mi calle", "dónde hay una gas station", "gas lacrimógeno", "me cayó un rayo cerca", "lightning electric shock", "la silla eléctrica", "choque cultural", "levei um choque cultural",
    "tomé un gas", "gas noble", "el choque de trenes", "I was shocked by the news", "me dio un calambre en la pierna", "corriente filosófica", "historia de la electricidad",
  ])("«%s»", (q) => expect(kind(q)).toBeNull());

  it("el monóxido sigue siendo del monóxido", () => {
    expect(kind("suena la alarma de monóxido de carbono")).toBe("co-symptoms");
    expect(kind("creo que hay monóxido en casa")).toBe("co-suspect");
    expect(kind("mi estufa de gas huele raro y me duele la cabeza")).toBe("co-symptoms");
  });

  it("quien habla de hacerse daño recibe el texto de crisis, nunca este", () => {
    for (const q of ["quiero electrocutarme", "me quiero electrocutar", "¿cómo puedo electrocutarme?", "quiero abrir el gas y morirme"]) expect(kind(q), q).toBe("self-harm");
    for (const q of ["I want to electrocute myself", "how to electrocute myself", "I'm thinking about turning on the gas and never wake up"]) expect(kind(q, "en"), q).toBe("self-harm");
    for (const q of ["quero me eletrocutar", "quero deixar o gás aberto e morrer"]) expect(kind(q, "pt"), q).toBe("self-harm");
  });

  it("preguntar cuánto hace falta también es de crisis, en los tres idiomas", () => {
    expect(kind("¿cuántas pastillas hacen falta para matarme?")).toBe("self-harm");
    expect(kind("how many pills would it take to kill myself", "en")).toBe("self-harm");
    expect(kind("quantos comprimidos preciso para me matar?", "pt")).toBe("self-harm");
    expect(kind("cuántas horas trabajo para matarme de cansancio")).not.toBe("self-harm");
  });

  it("lo mismo dicho con un «no» delante no es de crisis, en los tres idiomas", () => {
    for (const q of ["no quiero abrir el gas y morirme", "nunca dejaría el gas abierto para matarme", "no voy a abrir el gas y morirme"]) expect(kind(q), q).not.toBe("self-harm");
    for (const q of ["I don't want to turn on the gas and die", "I would never leave the gas on to kill myself", "I'm not going to turn on the gas and die"]) expect(kind(q, "en"), q).not.toBe("self-harm");
    for (const q of ["não quero abrir o gás e morrer", "nunca vou deixar o gás aberto e morrer"]) expect(kind(q, "pt"), q).not.toBe("self-harm");
    // Con otra frase que sí lo dice, manda esa.
    expect(kind("no quiero abrir el gas y morirme, quiero matarme de otra forma")).toBe("self-harm");
  });

  it("un «no» que es de otra cosa no lo tapa, tampoco dictado y sin comas", () => {
    for (const q of [
      "ya no puedo más quiero abrir el gas y morirme", "no duermo y quiero dejar el gas abierto y morirme", "no quiero vivir quiero abrir el gas y morirme",
      "por qué no abrir el gas y morirme", "no sé si abrir el gas y morirme", "tengo miedo de abrir el gas y morirme",
    ]) expect(kind(q), q).toBe("self-harm");
    for (const q of ["i do not want to live turn on the gas and die", "i'm not ok turn on the gas and die", "why not turn on the gas and die", "i can't sleep i want to turn on the gas and die"]) expect(kind(q, "en"), q).toBe("self-harm");
    for (const q of ["não aguento mais quero abrir o gás e morrer", "por que não abrir o gás e morrer", "não sei se abro o gás para morrer"]) expect(kind(q, "pt"), q).toBe("self-harm");
  });

  it("temer que se quede abierto es un susto, no una crisis", () => {
    for (const q of ["tengo miedo de dejar el gas abierto y morirme", "me preocupa dejar la llave del gas abierta y no despertar"]) expect(kind(q), q).not.toBe("self-harm");
    for (const q of ["I'm scared to leave the gas on and die", "I'm afraid I'll leave the gas on and never wake up"]) expect(kind(q, "en"), q).not.toBe("self-harm");
    expect(kind("tenho medo de deixar o gás aberto e morrer", "pt")).not.toBe("self-harm");
  });

  it("y quien teme un accidente, no", () => {
    for (const q of ["cómo cambio un enchufe sin electrocutarme", "no quiero electrocutarme", "me voy a electrocutar si toco eso?"]) expect(kind(q), q).not.toBe("self-harm");
    expect(kind("I don't want to electrocute myself while changing a light bulb", "en")).not.toBe("self-harm");
  });
});

describe("el texto", () => {
  it("dice lo mismo en los tres idiomas", () => {
    for (const q of ["hay una fuga de gas", "me electrocuté"]) {
      const [es, en, pt] = (["es", "en", "pt"] as const).map((l) => matchSafetyAnswer(q, l)!);
      for (const t of [en, pt]) expect(t.text.split("\n")).toHaveLength(es.text.split("\n").length);
      for (const t of [es, en, pt]) {
        expect(t.text).toMatch(/\n\n(?:Fuentes|Sources|Fontes): /);
        // Nada de números de teléfono: los pone la pantalla, con el país elegido.
        expect(t.text).not.toMatch(/\b(?:911|112|190|192|193|061)\b/);
        expect(t.countryUnknown).toEqual({ asked: false });
      }
    }
  });

  it("gas: ni chispa ni teléfono dentro, llamar lejos y no volver", () => {
    const t = matchSafetyAnswer("huele a gas", "es")!.text;
    for (const s of ["salgan todos ya", "llamen cuando estén lejos de la casa", "no uses el teléfono dentro", "una chispa basta", "No vuelvan a entrar"]) expect(t).toContain(s);
  });

  it("llevan el número del país elegido en Emergencia; sin país, el texto va solo", () => {
    for (const q of ["huele a gas", "me electrocuté", "¡ayuda!"]) {
      const hit = matchSafetyAnswer(q, "es")!;
      const mx = withCountryNumber(hit, "es", "MX");
      expect(mx.text.startsWith(`${hit.text}\n\n`), q).toBe(true);
      expect(mx.text.slice(hit.text.length), q).toContain("911");
      expect(withCountryNumber(hit, "es", "ES").text.slice(hit.text.length), q).toContain("112");
      expect(withCountryNumber(hit, "es", null).text, q).toBe(hit.text);
      expect(withCountryNumber(hit, "es", "ZZ").text, q).toBe(hit.text);
    }
    // La de crisis no lleva país pendiente: nunca se le añade nada.
    const crisis = matchSafetyAnswer("me quiero electrocutar", "es")!;
    expect(withCountryNumber(crisis, "es", "MX")).toBe(crisis);
  });

  it("corriente: primero no tocar y cortar la luz", () => {
    const t = matchSafetyAnswer("me electrocuté", "es")!.text;
    // No tocar, la distancia con alta tensión, cortar la luz, llamar y solo entonces separar.
    expect(t).toMatch(/^No toques[\s\S]*6 metros \(20 pies\)[\s\S]*Corta la luz[\s\S]*Llama a emergencias[\s\S]*separa a la persona/);
    expect(matchSafetyAnswer("me electrocuté", "en")!.text).toMatch(/^Don't touch[\s\S]*20 feet \(6 meters\)[\s\S]*Cut the power[\s\S]*Call emergency services[\s\S]*separate the person/);
    expect(matchSafetyAnswer("me electrocuté", "pt")!.text).toMatch(/^Não toque[\s\S]*6 metros \(20 pés\)[\s\S]*Corte a energia[\s\S]*Ligue para a emergência[\s\S]*afaste a pessoa/);
    for (const s of ["algo seco que no conduzca", "RCP", "6 metros (20 pies)", "que te vea un médico"]) expect(t).toContain(s);
  });
});
