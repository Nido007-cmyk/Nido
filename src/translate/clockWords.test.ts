/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { plainTimes } from "./clockWords";

describe("las horas, en cifras", () => {
  it("español", () => {
    expect(plainTimes("El autobús sale a las siete menos cuarto.", "es")).toBe("El autobús sale a las 6:45.");
    expect(plainTimes("Abrimos a la una y media", "es")).toBe("Abrimos a la 1:30");
    expect(plainTimes("a la una menos diez", "es")).toBe("a las 12:50");
    expect(plainTimes("Es a las 2 menos cinco", "es")).toBe("Es a la 1:55");
    expect(plainTimes("A las doce y veinticinco", "es")).toBe("las 12:25".replace("las", "A las"));
  });
  it("inglés", () => {
    expect(plainTimes("The bus leaves at a quarter to seven.", "en")).toBe("The bus leaves at 6:45.");
    expect(plainTimes("Half past nine", "en")).toBe("9:30");
    expect(plainTimes("It's ten to one", "en")).toBe("It's 12:50");
    expect(plainTimes("See you at twenty after 4 tomorrow", "en")).toBe("See you at 4:20 tomorrow");
  });
  it("portugués", () => {
    expect(plainTimes("O ônibus sai às quinze para as sete.", "pt")).toBe("O ônibus sai às 6:45.");
    expect(plainTimes("Chego às sete e meia", "pt")).toBe("Chego às 7:30");
    expect(plainTimes("às oito e vinte e cinco", "pt")).toBe("às 8:25");
  });
  it("lo que no es una hora se queda como está", () => {
    for (const [s, l] of [
      ["Tengo dos hijos y media hora", "es"], ["las dos y medio", "es"], ["las siete y cuartos limpios", "es"], ["tres menos dos", "es"],
      ["five of ten people", "en"], ["Take five to ten pills", "en"], ["ten to twelve days", "en"], ["at five to ten dollars", "en"], ["He gave half to seven people", "en"], ["from two to three days", "en"],
      ["vinte para as crianças", "pt"], ["sete e meia dúzia", "pt"],
    ] as const) expect(plainTimes(s, l), s).toBe(s);
  });
});
