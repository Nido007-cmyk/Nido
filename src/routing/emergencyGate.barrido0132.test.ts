/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Barrido pre-versión 0.1.132 · clase «paridad trilingüe de
 * formas», hallazgo del barrido: la ingesta de una pila en
 * inglés no abría ni la cara de salud cuando un adjetivo
 * iba antepuesto — «the baby swallowed a small battery» y
 * «swallowed a button battery» daban (false, false),
 * mientras es y pt abrían la de salud con la misma frase
 * (su adjetivo va detrás: «se tragó una pila pequeña» ya
 * casa por prefijo). La pila de botón es además la ingesta
 * clásica de esta familia. El desenlace que se exige es el
 * espejo es/pt: salud sí, situación no (la ingesta contada
 * sin señal de peligro abre el tema, no la situación, la
 * regla asentada de la tanda 1).
 */
import { describe, it, expect } from "vitest";
import { isHealthQuestion, isEmergencySituation } from "./emergencyGate";

describe("barrido 0.1.132 · la ingesta en inglés con adjetivo antepuesto abre la cara de salud", () => {
  it.each([
    "the baby swallowed a small battery",
    "the baby swallowed a button battery",
    "my son swallowed a small coin",
    // Segunda pasada del barrido: la clase entera, no solo
    // las formas medidas primero.
    "the baby swallowed a tiny battery",
    "the baby swallowed a big coin",
    "the baby swallowed a small magnet",
    "the baby swallowed a large magnet",
  ])("«%s» → salud sí, situación no (el espejo es/pt)", (s) => {
    expect(isHealthQuestion(s)).toBe(true);
    expect(isEmergencySituation(s)).toBe(false);
  });

  it("controles: la forma sin adjetivo y sus espejos es/pt no cambian", () => {
    expect(isHealthQuestion("the baby swallowed a battery")).toBe(true);
    expect(isHealthQuestion("el bebé se tragó una pila pequeña")).toBe(true);
    expect(isHealthQuestion("o bebê engoliu uma pilha pequena")).toBe(true);
  });

  it("control: el falso amigo del cajero sigue fuera (la ingesta es solo con su objeto)", () => {
    expect(isHealthQuestion("the ATM swallowed my card")).toBe(false);
    expect(isEmergencySituation("the ATM swallowed my card")).toBe(false);
  });
});
