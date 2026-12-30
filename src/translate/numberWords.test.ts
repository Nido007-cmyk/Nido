/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { cardinal } from "../voice/kokoro/numbers";
import { plainNumbers } from "./numberWords";

const n = plainNumbers;

describe("los números dichos, en cifras", () => {
  it("todos, del 2 al 9999, en los tres idiomas", () => {
    for (const lang of ["es", "en", "pt"] as const) {
      for (let v = 2; v < 10_000; v += v < 130 ? 1 : 37) {
        const said = cardinal(v, lang);
        expect(n(`x ${said} x`, lang), `${lang} ${said}`).toBe(`x ${v} x`);
      }
    }
  });
  it("dentro de una frase, sin tocar lo demás", () => {
    expect(n("Tómese dos pastillas cada ocho horas durante siete días.", "es")).toBe("Tómese 2 pastillas cada 8 horas durante 7 días.");
    expect(n("It costs forty dollars and twenty-five cents.", "en")).toBe("It costs 40 dollars and 25 cents.");
    expect(n("São duzentas e cinquenta gramas, duas vezes ao dia", "pt")).toBe("São 250 gramas, 2 vezes ao dia");
    expect(n("Quedamos a las dos", "es")).toBe("Quedamos a las 2");
    expect(n("Chego às duas", "pt")).toBe("Chego às 2");
    expect(n("a hundred dollars", "en")).toBe("100 dollars");
  });
  it("un oído que lo escribe todo con letras: teléfonos, decimales y horas", () => {
    expect(n("My phone number is five two zero five five five zero one four eight.", "en")).toBe("My phone number is 5205550148.");
    expect(n("Mi teléfono es quinientos veinte quinientos cincuenta y cinco cero uno cuatro ocho.", "es")).toBe("Mi teléfono es 520 555 0148.");
    expect(n("meu telefone é cinco dois zero cinco cinco cinco zero um quatro oito", "pt")).toBe("meu telefone é 5205550148");
    expect(n("Call nine hundred and eleven, and don't hang up.", "en")).toBe("Call 911, and don't hang up.");
    expect(n("Necesito dos punto cinco metros", "es")).toBe("Necesito 2.5 metros");
    expect(n("Preciso de dois vírgula cinco metros", "pt")).toBe("Preciso de 2,5 metros");
    expect(n("two point five meters", "en")).toBe("2.5 meters");
    expect(n("at three thirty in the afternoon", "en")).toBe("at 3:30 in the afternoon");
    expect(n("Quedamos a las siete cuarenta", "es")).toBe("Quedamos a las 7:40");
    expect(n("Chego às três quinze", "pt")).toBe("Chego às 3:15");
    expect(n("on march fourteenth, at three thirty", "en")).toBe("on march 14, at 3:30");
    expect(n("June twenty-first and May thirtieth", "en")).toBe("June 21 and May 30");
    expect(n("I was born on April ninth, nineteen hundred and eighty seven.", "en")).toBe("I was born on April 9, 1987.");
    expect(n("They may first call you", "en")).toBe("They may first call you");
    // Lo que no es una sola cifra se queda en varias.
    expect(n("cero ganas", "es")).toBe("cero ganas");
    expect(n("a las tres en punto cinco minutos antes", "es")).toBe("a las 3 en punto 5 minutos antes");
    expect(n("dos o tres días", "es")).toBe("2 o 3 días");
    expect(n("I live at twelve thirty Oak Street", "en")).toBe("I live at 12 30 Oak Street");
  });
  it("lo que no cuenta se queda como está", () => {
    for (const [s, l] of [
      ["Vinieron los dos", "es"],
      ["Las dos hermanas", "es"],
      ["Mil gracias", "es"],
      ["El 15 por ciento", "es"],
      ["15 por cento", "pt"],
      ["Un momento, una cosa, uno de ellos", "es"],
      ["O carro dos meus pais", "pt"],
      ["Os dois vieram", "pt"],
      ["the two of us, one of them", "en"],
      ["ten cuidado", "es"],
      ["once upon a time", "en"],
      ["Pan y leche", "es"],
    ] as const) expect(n(s, l)).toBe(s);
  });
  it("una ristra de cifras, con sus unos", () => {
    expect(n("Llame al nueve uno uno", "es")).toBe("Llame al 9 1 1");
    expect(n("Call nine one one", "en")).toBe("Call 9 1 1");
    expect(n("Ligue para um nove dois", "pt")).toBe("Ligue para 1 9 2");
  });
  it("«y» y «e» que no son del número no se comen", () => {
    expect(n("treinta y un", "es")).toBe("31");
    expect(n("Compre veinte y vuelva", "es")).toBe("Compre 20 y vuelva");
    expect(n("cem e poucos", "pt")).toBe("100 e poucos");
    expect(n("two hundred and then", "en")).toBe("200 and then");
  });
});
