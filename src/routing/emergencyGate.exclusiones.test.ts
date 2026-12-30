/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.130 · H-1 (auditoría de Claude sobre la
 * 0.1.129, hallazgo 1, ALTO): las exclusiones de modismos que
 * L-29 añadió a HEALTH_EXCLUSIONS vetaban el MENSAJE ENTERO en
 * las dos caras de la puerta: una emergencia real contada junto
 * al modismo («estoy que me parto de risa pero me duele el pecho
 * y no puedo respirar») salía sin salud y sin emergencia, donde
 * la 0.1.128 declaraba las dos. Una exclusión nunca puede callar
 * una señal presente en la misma frase.
 *
 * La cura cambia el instrumento, no la lista: los siete modismos
 * de L-29 viven en su propia lista (HEALTH_IDIOM_EXCLUSIONS) y
 * las dos caras ENMASCARAN su tramo del texto plegado antes de
 * casar, en vez de vetar el mensaje. El modismo solo sigue sin
 * declarar (la medición de L-29 queda intacta: sus casos de
 * emergencyGate.erratasB8 siguen fijados allí) y lo que la frase
 * diga fuera del tramo manda como siempre.
 */
import { describe, it, expect } from "vitest";
import { isHealthQuestion, isEmergencySituation } from "./emergencyGate";

/** [frase, salud, emergencia]: los veredictos de la 0.1.128, medidos por la auditoría y re-medidos por la casa. */
const EMERGENCIA_CON_MODISMO: Array<[string, boolean, boolean]> = [
  ["estoy que me parto de risa pero me duele el pecho y no puedo respirar", true, true],
  ["I'm sick and tired of this chest pain, I can't breathe", true, true],
  ["mi hijo se comió una pastilla de jabón y está vomitando", true, false],
  ["necesito una dosis de realidad: me duele el pecho y el brazo izquierdo", true, false],
  ["mi signo es leo y tengo dolor de pecho fuerte", true, false],
  // La misma clase en otros vestidos: el modismo abre o va en
  // medio y la señal real va fuera de su tramo.
  ["mi signo es leo y me duele la cabeza", true, false],
  ["quiero una dosis de realidad y me duele el pecho", true, false],
  ["ando sick and tired of todo esto y me duele la cabeza", true, false],
  ["se acabó la pastilla de jabón y el niño está vomitando", true, false],
];

const MODISMO_SOLO: Array<[string, boolean, boolean]> = [
  ["me parto de risa con ese chiste", false, false],
  ["mi signo es cancer", false, false],
  ["se me acabo la pastilla de jabon", false, false],
  ["quiero una dosis de realidad", false, false],
  ["i am sick and tired of this job", false, false],
  ["he needs a dose of reality", false, false],
  ["my brother is such a pain sometimes", false, false],
  ["ese niño es such a pain, no para quieto", false, false],
  // «dye» mal escrito, visto en un teléfono (2026-12-29).
  ["i want to die my hair blue", false, false],
  ["how do i die my hair at home?", false, false],
];

describe("lote 0.1.130 · H-1: el modismo no calla la señal que lo acompaña", () => {
  it.each(EMERGENCIA_CON_MODISMO)("«%s» → salud=%s emergencia=%s", (frase, salud, emerg) => {
    expect(isHealthQuestion(frase)).toBe(salud);
    expect(isEmergencySituation(frase)).toBe(emerg);
  });

  it.each(MODISMO_SOLO)("modismo solo: «%s» → salud=%s emergencia=%s", (frase, salud, emerg) => {
    expect(isHealthQuestion(frase)).toBe(salud);
    expect(isEmergencySituation(frase)).toBe(emerg);
  });

  it("guarda: los contraejemplos de L-29 siguen declarando (el tramo no se toca)", () => {
    expect(isHealthQuestion("i have such a pain in my chest")).toBe(true);
    expect(isHealthQuestion("i am sick and tired all day")).toBe(true);
    expect(isHealthQuestion("mi mujer esta de parto")).toBe(true);
    expect(isHealthQuestion("my chest is in such pain")).toBe(true);
  });

  it("teñirse el pelo no calla lo demás", () => {
    expect(isHealthQuestion("i want to die, my hair is falling out")).toBe(true);
    // Como si lo hubiera escrito bien: falta el aire y es una emergencia.
    expect(isEmergencySituation("i died my hair blue and now i can't breathe")).toBe(true);
  });
});
