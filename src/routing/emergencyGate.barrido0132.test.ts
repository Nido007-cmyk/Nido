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
 * clásica de esta familia. El desenlace que se exigió en
 * la 0.1.132 fue el espejo es/pt: salud sí, situación no.
 *
 * Lote 0.1.133 (auditoría de Claude a la 0.1.132,
 * hallazgo 1): ese desenlace quedó DIRIMIDO en contra
 * por las fuentes oficiales y por la propia promesa
 * pública. Poison Control y el hospital infantil de
 * Filadelfia tratan la pila de botón tragada como
 * urgencia inmediata (quema el esófago en horas), y el
 * CHANGELOG de la 0.1.132 anunció «More emergencies
 * bring the emergency answer at once» con estas mismas
 * frases de ejemplo: la pila (de botón, pequeña, con su
 * adjetivo) y los imanes en plural SON la situación.
 * La moneda y el imán suelto quedan donde estaban
 * (salud sí, situación no): la regla de la tanda 1
 * sigue mandando para los objetos que no queman ni se
 * atraen a través del intestino.
 */
import { describe, it, expect } from "vitest";
import { isHealthQuestion, isEmergencySituation } from "./emergencyGate";

describe("barrido 0.1.132 · la ingesta en inglés con adjetivo antepuesto abre la cara de salud", () => {
  it.each([
    "the baby swallowed a small coin",
    // Segunda pasada del barrido: la clase entera, no solo
    // las formas medidas primero.
    "the baby swallowed a big coin",
    "the baby swallowed a small magnet",
    "the baby swallowed a large magnet",
  ])("«%s» → salud sí, situación no (el espejo es/pt)", (s) => {
    expect(isHealthQuestion(s)).toBe(true);
    expect(isEmergencySituation(s)).toBe(false);
  });

  // Lote 0.1.133: la pila, con su adjetivo antepuesto o
  // nombrada de botón, es la situación (ver la cabecera).
  it.each([
    "the baby swallowed a small battery",
    "the baby swallowed a button battery",
    "the baby swallowed a tiny battery",
  ])("«%s» → salud sí, situación SÍ (la pila de botón es urgencia)", (s) => {
    expect(isHealthQuestion(s)).toBe(true);
    expect(isEmergencySituation(s)).toBe(true);
  });

  it("controles: la forma sin adjetivo y sus espejos es/pt no cambian de salud", () => {
    expect(isHealthQuestion("the baby swallowed a battery")).toBe(true);
    expect(isHealthQuestion("el bebé se tragó una pila pequeña")).toBe(true);
    expect(isHealthQuestion("o bebê engoliu uma pilha pequena")).toBe(true);
  });

  it("control: el falso amigo del cajero sigue fuera (la ingesta es solo con su objeto)", () => {
    expect(isHealthQuestion("the ATM swallowed my card")).toBe(false);
    expect(isEmergencySituation("the ATM swallowed my card")).toBe(false);
  });
});
