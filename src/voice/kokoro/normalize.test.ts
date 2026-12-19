/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { MAX_WORD_LETTERS, normalizeForKokoro } from "./normalize";

describe("voz Kokoro: el texto se lee como se diría", () => {
  it("los números de emergencia se leen cifra a cifra", () => {
    expect(normalizeForKokoro("Llama al 911 ahora.", "es")).toBe("Llama al nueve uno uno ahora.");
    expect(normalizeForKokoro("Ligue 192 agora.", "pt")).toBe("Ligue um nove dois agora.");
    expect(normalizeForKokoro("Call 911.", "en")).toBe("Call nine one one.");
  });

  it("horas, dinero, porcentajes y unidades", () => {
    expect(normalizeForKokoro("Son las 14:30 y cuesta $25.50.", "es")).toBe(
      "Son las catorce y treinta y cuesta veinticinco pesos con cincuenta centavos.",
    );
    expect(normalizeForKokoro("El 3% de 1.500 km.", "es")).toBe("El tres por ciento de mil quinientos kilómetros.");
    expect(normalizeForKokoro("It costs $12.99 and weighs 5 kg.", "en")).toBe(
      "It costs twelve dollars and ninety-nine cents and weighs five kilograms.",
    );
    expect(normalizeForKokoro("Custa R$ 10,50.", "pt")).toBe("Custa dez reais e cinquenta centavos.");
    expect(normalizeForKokoro("são 20:15.", "pt")).toBe("são vinte e quinze.");
  });

  it("en inglés, «pm» se deletrea y los años van por pares", () => {
    expect(normalizeForKokoro("Call at 3:45 pm, please.", "en")).toBe("Call at three forty-five pee em, please.");
    expect(normalizeForKokoro("In 1999 the 2nd floor.", "en")).toBe("In nineteen ninety-nine the second floor.");
  });

  it("siglas, abreviaturas y rangos", () => {
    expect(normalizeForKokoro("La OMS y la ONU, el Dr. Pérez.", "es")).toBe("La o eme ese y la ONU, el doctor Pérez.");
    expect(normalizeForKokoro("Toma 2-3 pastillas.", "es")).toBe("Toma dos a tres pastillas.");
  });
});

describe("voz Kokoro: entradas raras", () => {
  it("una tira de letras imposible de pronunciar no se lee", () => {
    expect(normalizeForKokoro("hola " + "a".repeat(49) + " adiós", "es")).toBe("hola adiós");
    expect(normalizeForKokoro("pneumonoultramicroscopicsilicovolcanoconiosis", "en")).toBe(
      "pneumonoultramicroscopicsilicovolcanoconiosis",
    );
    expect(MAX_WORD_LETTERS).toBe(48);
  });

  it("cantidades pegadas quedan como palabras separadas", () => {
    expect(normalizeForKokoro("$1$2", "en")).toBe("one dollar two dollars");
    expect(normalizeForKokoro("5%10%", "es")).toBe("cinco por ciento diez por ciento");
  });

  it("una tira enorme de cifras se lee cifra a cifra, entera", () => {
    const out = normalizeForKokoro("7".repeat(4000), "es");
    expect(out.split(" ").length).toBe(4000);
    expect(new Set(out.split(" "))).toEqual(new Set(["siete"]));
  });
});

describe("voz Kokoro: clase B de PREP-VOZ (2026-12-19) — el decimal menor que 1 no se lee ×1000", () => {
  it("las dosis por debajo de la unidad se leen como decimales en los tres idiomas", () => {
    // La forma estándar de escribirlas (0,125 / 0,250 / 0,500) casaba
    // con la rama de miles: «0,500 mg» sonaba «quinientos
    // miligramos». Ningún número de miles empieza por 0.
    expect(normalizeForKokoro("0,500 mg", "es")).toBe("cero coma cinco miligramos");
    expect(normalizeForKokoro("0,250 mg", "es")).toBe("cero coma veinticinco miligramos");
    expect(normalizeForKokoro("0,125 mg", "es")).toBe("cero coma ciento veinticinco miligramos");
    expect(normalizeForKokoro("0.500 mg", "en")).toBe("zero point five milligrams");
    expect(normalizeForKokoro("0.125 mg", "en")).toBe("zero point one hundred twenty-five milligrams");
    expect(normalizeForKokoro("0,500 mg", "en")).toBe("zero point five milligrams");
    expect(normalizeForKokoro("0,500 mg", "pt")).toBe("zero vírgula quinhentos miligramas");
    expect(normalizeForKokoro("0,250 ml", "pt")).toBe("zero vírgula duzentos e cinquenta mililitros");
  });

  it("controles de la clase C: los miles de verdad no se tocan", () => {
    expect(normalizeForKokoro("1.000", "es")).toBe("mil");
    expect(normalizeForKokoro("3,500", "es")).toBe("tres mil quinientos");
    expect(normalizeForKokoro("1.200 mg", "es")).toBe("mil doscientos miligramos");
    expect(normalizeForKokoro("1.000", "pt")).toBe("mil");
    expect(normalizeForKokoro("1,000", "en")).toBe("one thousand");
    expect(normalizeForKokoro("0,5 mg", "es")).toBe("cero coma cinco miligramos");
    expect(normalizeForKokoro("0,25 mg", "es")).toBe("cero coma veinticinco miligramos");
  });
});
