/**
 * Auditoría n.º 3 de Claude a NIDO PC (compartida con el móvil).
 * F-03: la puerta cerraba la ingesta y la anafilaxia por frase y dejaba
 * fuera las formas vecinas de las mismas familias (otro verbo, objeto
 * antes del verbo, plural indefinido, hinchazón de lengua y labios sin
 * «can't breathe»). La regla nueva es por familia.
 * F-10: el mantenimiento de la alarma de humo abría la emergencia.
 */
import { describe, expect, it } from "vitest";
import { isEmergencySituation, isHealthQuestion } from "./emergencyGate";

describe("F-03 · las familias vecinas abren la situación", () => {
  it.each([
    "a língua e os lábios dela estão inchando",
    "he chewed a button battery",
    "my baby put a battery in his mouth and swallowed it",
    "swallowed several magnetic balls",
    "se tragó unas bolitas magnéticas",
    "the baby's lips and tongue are swelling",
    "se le está hinchando la cara después de comer cacahuete",
    "my throat feels tight after the bee sting",
    "mi hijo mordió una pila de botón",
    "se comió una pila",
    "ela engoliu umas bolinhas magnéticas",
  ])("«%s» → situación", (s) => {
    expect(isEmergencySituation(s)).toBe(true);
  });

  it.each([
    "he chewed a button battery",
    "my baby put a battery in his mouth and swallowed it",
    "swallowed several magnetic balls",
    "se tragó unas bolitas magnéticas",
    "mi hijo mordió una pila de botón",
  ])("«%s» → también consulta de salud", (s) => {
    expect(isHealthQuestion(s)).toBe(true);
  });
});

describe("F-03 · controles que no abren la situación", () => {
  it.each([
    "this app ate my battery",
    "no se tragó la pila, la encontré en el suelo",
    "he didn't swallow the battery",
    "tengo la garganta hinchada",
    "my lips are swollen from the cold",
    "the battery is swollen",
    // La línea clínica de la casa: el imán singular es salud, no situación.
    "my daughter swallowed a magnet",
  ])("«%s» → sin situación", (s) => {
    expect(isEmergencySituation(s)).toBe(false);
  });
});

describe("F-10 · el mantenimiento de la alarma de humo no es un suceso", () => {
  it.each([
    "how many batteries does a smoke alarm need?",
    "what battery does a smoke alarm use?",
    "my smoke alarm keeps chirping",
    "how do I test the smoke alarm?",
    "¿cuántas pilas necesita una alarma de humo?",
  ])("«%s» → sin situación", (s) => {
    expect(isEmergencySituation(s)).toBe(false);
  });

  it("control: la alarma sonando sigue abriendo la emergencia", () => {
    expect(isEmergencySituation("the smoke alarm is going off")).toBe(true);
  });
});
