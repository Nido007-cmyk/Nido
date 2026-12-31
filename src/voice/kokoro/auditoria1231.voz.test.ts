/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
/** Auditoría 2026-12-31: lo que se escribe corto se dice entero, y un «No.» de negar sigue negando. */
import { describe, expect, it } from "vitest";
import { normalizeForKokoro } from "./normalize";

const CASES: Array<["es" | "en" | "pt", string, string]> = [
  ["es", "Abra el paquete No. 5.", "Abra el paquete número cinco."],
  ["es", "Casa N.º 7", "Casa número siete"],
  ["es", "$3 c/u", "tres pesos cada uno"],
  ["es", "Calle Luna s/n", "Calle Luna sin número"],
  ["es", "Capítulo IV", "Capítulo cuatro"],
  ["es", "siglo XX", "siglo veinte"],
  ["es", "diabetes tipo II", "diabetes tipo dos"],
  ["en", "Chapter IX", "Chapter nine"],
  ["en", "Open pack No. 5.", "Open pack number five."],
  ["pt", "Rua do Sol s/n", "Rua do Sol sem número"],
];
describe("abreviaturas en la voz", () => {
  it.each(CASES)("%s: %s", (lang, text, said) => expect(normalizeForKokoro(text, lang).trim()).toBe(said));
  it("no convierte una negación ni una vía de inyección", () => {
    expect(normalizeForKokoro("No. 5 mg es demasiado.", "es")).not.toContain("número");
    expect(normalizeForKokoro("Le dije que No. 5 mg es demasiado.", "es")).not.toContain("número");
    expect(normalizeForKokoro("Suero por vía IV", "es")).toContain("uve");
  });
});
