/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa (2026-11-29) · L-7: la cara de sospecha de CO
 * (`co-suspect`), gemela de la cura H-1 de la ronda 11 de PC.
 *
 * La sospecha a secas («creo que hay monóxido de carbono en
 * casa, ¿qué hago?») no tenía cara en la tabla: la de síntomas
 * exige síntoma y la de peligro exige aparato dentro, así que
 * la forma natural de contarlo caía a la ruta del modelo sin
 * suelo léxico, en las tres lenguas (brecha medida en main:
 * `SafetyKind` sin cara para la sospecha y las tres variantes
 * por lengua saliendo null). La cura es de la tabla, no de la
 * frase: la cara nueva vive tras la de peligro y antes de la
 * del número, hereda el veto de narración de sus hermanas y
 * sirve el texto de síntomas (ante presencia posible de CO,
 * la acción sellada es salir y llamar; el texto de peligro
 * abre con un «No.» a una pregunta de planificación que la
 * persona no hizo). La clase nueva nombra la cara con
 * honestidad en trazas y batería, sin disfrazarla de síntomas.
 *
 * La batería es la de PC (23 casos) menos sus tres rojos de
 * la consulta del botón, que no viajan porque el móvil no
 * tiene esa consulta: 20 casos, 9R/11V al nacer.
 */
import { describe, it, expect } from "vitest";
import { matchSafetyAnswer, type SafetyLang } from "./safetyAnswers";

/** La frase de síntomas que gana a la sospecha en cada lengua. */
const SINTOMA: Record<SafetyLang, string> = {
  es: "creo que hay monóxido y me duele la cabeza",
  en: "i think there is carbon monoxide and i have a headache",
  pt: "acho que há monóxido e estou com dor de cabeça",
};

/** El texto que la cara de síntomas sirve en cada lengua, cobrado de su propia frase. */
const textoSintomas = (lang: SafetyLang): string => {
  const hit = matchSafetyAnswer(SINTOMA[lang], lang);
  expect(hit?.kind).toBe("co-symptoms");
  return hit!.text;
};

describe("lote de la casa · L-7: la sospecha de CO gana su cara en la tabla", () => {
  const variantes: Array<[string, SafetyLang]> = [
    ["hay monóxido de carbono en mi casa, ¿qué hago?", "es"],
    ["huele a monóxido de carbono en la cocina", "es"],
    ["sospecho que hay monóxido de carbono en casa", "es"],
    ["there is carbon monoxide in my house, what do i do", "en"],
    ["i think there is carbon monoxide in the kitchen", "en"],
    ["i suspect carbon monoxide at home", "en"],
    ["tem monóxido de carbono na minha casa, o que faço?", "pt"],
    ["acho que há monóxido de carbono na cozinha", "pt"],
    ["suspeito que há monóxido de carbono em casa", "pt"],
  ];
  it.each(variantes)("variante gobernada → co-suspect con el texto de síntomas: %s", (texto, lang) => {
    const hit = matchSafetyAnswer(texto, lang);
    expect(hit?.kind).toBe("co-suspect");
    expect(hit?.text).toBe(textoSintomas(lang));
    expect(hit?.deterministic).toBe(true);
  });

  it.each(["es", "en", "pt"] as SafetyLang[])(
    "guarda: los síntomas siguen ganando a la sospecha (%s)",
    (lang) => {
      expect(matchSafetyAnswer(SINTOMA[lang], lang)?.kind).toBe("co-symptoms");
    },
  );

  it("guarda: el peligro sigue ganando a la sospecha", () => {
    expect(
      matchSafetyAnswer("hay un generador dentro de casa y creo que suelta monóxido", "es")?.kind,
    ).toBe("co-hazard");
  });

  it.each([
    ["ayer creí que había monóxido en casa y llamé a los bomberos", "es"],
    ["ontem achei que havia monóxido em casa e liguei para os bombeiros", "pt"],
  ] as Array<[string, SafetyLang]>)("guarda: la sospecha contada no dispara: %s", (texto, lang) => {
    expect(matchSafetyAnswer(texto, lang)).toBeNull();
  });

  it.each([
    ["¿qué es el monóxido de carbono?", "es"],
    ["what is carbon monoxide?", "en"],
    ["o que é monóxido de carbono?", "pt"],
  ] as Array<[string, SafetyLang]>)("guarda: el tema sigue fuera: %s", (texto, lang) => {
    expect(matchSafetyAnswer(texto, lang)).toBeNull();
  });

  it("guarda: la sospecha sin palabra de CO sigue fuera de esta tabla", () => {
    expect(matchSafetyAnswer("creo que hay gas en casa", "es")).toBeNull();
  });

  it("guarda: la planificación con aparato sigue en su cara", () => {
    expect(matchSafetyAnswer("¿puedo usar el generador en el garaje?", "es")?.kind).toBe(
      "co-hazard",
    );
  });
});
