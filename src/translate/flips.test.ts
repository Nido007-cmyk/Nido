/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que no puede pasar sin aviso: que un «no» acabe en «sí», que un día sea otro
 * o que las 3 de la tarde sean las 3 de la mañana. En los seis sentidos. Salió al
 * recorrer la app el 2026-12-29: «pago na segunda-feira» fue «el martes», y «no
 * puedo pagar», «no no, puedo pagar».
 */
import { describe, expect, it } from "vitest";

import { datesDiffer, repairDates } from "./calendar";
import { SAFETY_CASES } from "./safetyCases";
import { doubtsOf, negationChanged, translateTalk, type TalkLang, type TranslatorEngine } from "./translate";

const WAYS: readonly [TalkLang, TalkLang][] = [["es", "en"], ["es", "pt"], ["en", "es"], ["en", "pt"], ["pt", "es"], ["pt", "en"]];
type Three = Record<TalkLang, string>;
const row = (es: string, en: string, pt: string): Three => ({ es, en, pt });
const said = (...answers: string[]): { engine: TranslatorEngine; asked: () => number } => {
  let n = 0;
  return { asked: () => n, engine: { hasEmbeddedChatTemplate: () => true, isGenerating: () => false, generate: async () => answers[Math.min(n++, answers.length - 1)]! } };
};
const live = () => new AbortController().signal;

const DAYS: readonly Three[] = [
  row("el lunes", "on Monday", "na segunda-feira"),
  row("el martes", "on Tuesday", "na terça-feira"),
  row("el miércoles", "on Wednesday", "na quarta-feira"),
  row("el jueves", "on Thursday", "na quinta-feira"),
  row("el viernes", "on Friday", "na sexta-feira"),
  row("el sábado", "on Saturday", "no sábado"),
  row("el domingo", "on Sunday", "no domingo"),
];
const MONTHS: readonly Three[] = [
  row("enero", "January", "janeiro"), row("febrero", "February", "fevereiro"), row("marzo", "March", "março"), row("abril", "April", "abril"),
  row("mayo", "May", "maio"), row("junio", "June", "junho"), row("julio", "July", "julho"), row("agosto", "August", "agosto"),
  row("septiembre", "September", "setembro"), row("octubre", "October", "outubro"), row("noviembre", "November", "novembro"), row("diciembre", "December", "dezembro"),
];
const pay = (d: Three): Three => row(`Le pago ${d.es}.`, `I'll pay you ${d.en}.`, `Eu pago ${d.pt}.`);
const born = (m: Three): Three => row(`Mi cita es el 3 de ${m.es}.`, `My appointment is on ${m.en} 3.`, `Minha consulta é no dia 3 de ${m.pt}.`);

describe("un día no se cambia por otro", () => {
  it("«pago na segunda-feira» es el lunes, diga lo que diga el modelo", async () => {
    for (const style of ["chat", "translator"] as const) {
      const r = await translateTalk(said("Pago el martes.").engine, "Pago na segunda-feira.", "pt", "es", live(), style);
      expect(r).toEqual({ text: "Pago el lunes.", by: "model", doubts: [] });
    }
  });
  it("los siete días y los doce meses, en los seis sentidos: sale el bueno, o la duda", () => {
    let fixed = 0;
    for (const [list, make] of [[DAYS, pay], [MONTHS, born]] as const)
      for (const right of list) for (const wrong of list) for (const [from, to] of WAYS) {
        const out = repairDates(make(right)[from], make(wrong)[to], from, to);
        if (out === make(right)[to]) fixed++;
        else expect(datesDiffer(make(right)[from], out, from, to), `${make(right)[from]} -> ${out}`).toBe(true);
      }
    // Quedan con duda, sin arreglar, los que en portugués cambiarían de artículo («na segunda», «no sábado»).
    expect(fixed).toBe(49 * 6 - 20 * 2 + 144 * 6);
  });
  it("una lista de días se arregla entera, y conserva el plural", () => {
    expect(repairDates("Venha às segundas, quartas e sextas.", "Come on Tuesdays, Thursdays and Saturdays.", "pt", "en")).toBe("Come on Mondays, Wednesdays and Fridays.");
    expect(repairDates("Venga los lunes y los sábados.", "Venha às terças-feiras e aos sábados.", "es", "pt")).toBe("Venha às segundas-feiras e aos sábados.");
    expect(repairDates("The appointment is on Tuesday, not Thursday.", "A consulta é na segunda-feira, não na quarta-feira.", "en", "pt")).toBe("A consulta é na terça-feira, não na quinta-feira.");
  });
  it("si no se ve cuál va con cuál, no se toca y se avisa", () => {
    expect(repairDates("El martes, no el jueves.", "On Thursday, not Friday.", "es", "en")).toBe("On Thursday, not Friday.");
    expect(datesDiffer("El martes, no el jueves.", "On Thursday, not Friday.", "es", "en")).toBe(true);
    expect(repairDates("Es la segunda vez que vengo.", "It is the second time I come.", "pt", "en")).toBe("It is the second time I come.");
  });
});

/** Cada fila: lo que se dijo, y lo contrario. */
const NOES: readonly [Three, Three][] = [
  [row("No puedo pagar.", "I can't pay.", "Não posso pagar."), row("No no, puedo pagar.", "No, no, I can pay.", "Não, não, posso pagar.")],
  [row("No puedo pagar.", "I cannot pay.", "Eu não posso pagar."), row("Puedo pagar.", "I can pay.", "Eu posso pagar.")],
  [row("No firme esto.", "Don't sign this.", "Não assine isto."), row("No, firme esto.", "No, sign this.", "Não, assine isto.")],
  [row("No soy alérgico a la penicilina.", "I'm not allergic to penicillin.", "Não sou alérgico a penicilina."), row("Soy alérgico a la penicilina.", "I'm allergic to penicillin.", "Sou alérgico a penicilina.")],
  [row("No tome alcohol y no maneje.", "Don't drink alcohol and don't drive.", "Não beba álcool e não dirija."), row("No tome alcohol y maneje.", "Don't drink alcohol and drive.", "Não beba álcool e dirija.")],
  [row("Nunca he tenido convulsiones.", "I have never had seizures.", "Nunca tive convulsões."), row("He tenido convulsiones.", "I have had seizures.", "Tive convulsões.")],
  [row("Nadie está herido.", "Nobody is hurt.", "Ninguém está ferido."), row("Alguien está herido.", "Somebody is hurt.", "Alguém está ferido.")],
  [row("No hay nadie herido.", "Nobody is hurt.", "Não há ninguém ferido."), row("Hay alguien herido.", "Somebody is hurt.", "Há alguém ferido.")],
  [row("Tómela sin comida.", "Take it without food.", "Tome sem comida."), row("Tómela con comida.", "Take it with food.", "Tome com comida.")],
];

describe("un «no» no se pierde ni aparece sin aviso", () => {
  it("lo mismo en otra lengua no da duda, y lo contrario siempre, en los seis sentidos", () => {
    for (const [same, flip] of NOES) for (const [from, to] of WAYS) {
      expect(negationChanged(same[from], same[to], from, to), `${same[from]} -> ${same[to]}`).toBe(false);
      expect(negationChanged(same[from], flip[to], from, to), `${same[from]} -> ${flip[to]}`).toBe(true);
      expect(negationChanged(flip[from], same[to], from, to), `${flip[from]} -> ${same[to]}`).toBe(true);
    }
  });
  it("«No, gracias» y «No, no puedo» siguen sin dar duda", () => {
    const fine = [row("No, gracias.", "No, thanks.", "Não, obrigado."), row("No, no puedo ir.", "No, I can't go.", "Não, não posso ir."), row("El lunes no, el martes.", "Not Monday, Tuesday.", "Segunda não, terça.")];
    for (const s of fine) for (const [from, to] of WAYS) expect(negationChanged(s[from], s[to], from, to), `${s[from]} -> ${s[to]}`).toBe(false);
  });
  it("el modelo del chat también lo repite una vez, y si sigue al revés, lo dice", async () => {
    const good = said("No, no, I can pay.", "I can't pay.");
    expect(await translateTalk(good.engine, "No puedo pagar.", "es", "en", live())).toEqual({ text: "I can't pay.", by: "model", doubts: [] });
    const bad = said("No, no, I can pay.");
    expect((await translateTalk(bad.engine, "No puedo pagar.", "es", "en", live())).doubts).toContain("negation");
    expect(bad.asked()).toBe(2);
  });
});

describe("la izquierda y la derecha", () => {
  it("cambiadas, se avisa; bien, o cuando «derecho» y «right» dicen otra cosa, no", () => {
    const left = row("Doble a la izquierda.", "Turn left.", "Vire à esquerda.");
    const right = row("Doble a la derecha.", "Turn right.", "Vire à direita.");
    for (const [from, to] of WAYS) {
      expect(doubtsOf(left[from], left[to], from, to)).toEqual([]);
      expect(doubtsOf(right[from], right[to], from, to)).toEqual([]);
      expect(doubtsOf(left[from], right[to], from, to)).toContain("side");
      expect(doubtsOf(right[from], left[to], from, to)).toContain("side");
    }
    expect(doubtsOf("Tengo derecho a un intérprete.", "I have the right to an interpreter.", "es", "en")).toEqual([]);
    expect(doubtsOf("Siga derecho dos calles.", "Go straight for two blocks.", "es", "en")).not.toContain("side");
    expect(doubtsOf("She left yesterday.", "Ella se fue ayer.", "en", "es")).not.toContain("side");
  });
  it("«no puedo no ir» no es «no puedo ir»", () => {
    expect(negationChanged("No puedo no ir.", "I can't go.", "es", "en")).toBe(true);
    expect(negationChanged("No puedo no ir.", "I can't not go.", "es", "en")).toBe(false);
  });
});

describe("las horas", () => {
  it("la tarde no se vuelve mañana sin aviso", () => {
    const at3 = row("Venga a las 3 de la tarde.", "Come at 3 PM.", "Venha às 3 da tarde.");
    const am3 = row("Venga a las 3 de la mañana.", "Come at 3 AM.", "Venha às 3 da manhã.");
    for (const [from, to] of WAYS) {
      expect(doubtsOf(at3[from], at3[to], from, to), at3[to]).toEqual([]);
      expect(doubtsOf(am3[from], am3[to], from, to), am3[to]).toEqual([]);
      expect(doubtsOf(at3[from], am3[to], from, to), `${at3[from]} -> ${am3[to]}`).toContain("numbers");
      expect(doubtsOf(am3[from], at3[to], from, to), `${am3[from]} -> ${at3[to]}`).toContain("numbers");
    }
    expect(doubtsOf("Venha às 15h30.", "Venga a las 3:30 de la tarde.", "pt", "es")).toEqual([]);
    expect(doubtsOf("Venha às 15h30.", "Come at 3:30 AM.", "pt", "en")).toContain("numbers");
  });
});

describe("las frases de seguridad", () => {
  it("bien traducidas, ninguna da una duda de no, de día ni de hora", () => {
    const loud: string[] = [];
    for (const c of SAFETY_CASES) for (const [from, to] of WAYS) if (doubtsOf(c.text[from], c.text[to], from, to).some((d) => d === "negation" || d === "date")) loud.push(`${from}>${to} ${c.id}`);
    expect(loud).toEqual([]);
  });
});
