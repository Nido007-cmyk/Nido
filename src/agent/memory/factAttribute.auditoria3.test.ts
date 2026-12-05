/**
 * Auditoría n.º 3 de Claude a NIDO PC (F-09), compartida con el móvil: tras «vivo en / i live in /
 * moro em», un estado o una situación no es una residencia. Con valor
 * único desplazaba la ciudad real de la persona.
 */
import { describe, it, expect } from "vitest";
import { factAttribute } from "./factAttribute";

describe("F-09 · un estado no firma residence", () => {
  it.each([
    "ahora vivo en paz",
    "ahora vivo en tensión",
    "ahora vivo en un estrés constante",
    "ahora vivo en la calle",
    "vivo en paz",
    "I live in constant fear",
    "I live in the street",
    "moro na rua",
    "eu moro em paz",
  ])("«%s» no firma clave", (s) => {
    expect(factAttribute(s)).toBeNull();
  });

  it.each([
    ["vivo en Sevilla", "sevilla"],
    ["ahora vivo en Sevilla", "sevilla"],
    ["vivo en la calle Mayor", "calle mayor"],
    ["I live in Paris", "paris"],
    ["moro em Lisboa", "lisboa"],
    ["me mudé a Valencia", "valencia"],
  ])("control: «%s» sigue firmando residence", (s, v) => {
    expect(factAttribute(s)).toEqual({ key: "residence", value: v, singleValued: true });
  });
});
