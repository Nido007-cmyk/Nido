/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Auditoría del móvil, 2026-12-29 (AL-1 y AL-2): de «soy alérgico a la
 * penicilina y al ibuprofeno» solo contaba la primera, y «no soy alérgico»
 * avisaba igual.
 */
import { describe, expect, it } from "vitest";
import { allergensIn, allergyWarning } from "./careMemory";
import type { MemoryQueryData } from "./memoryQuery";

const mem = (...facts: string[]): MemoryQueryData => ({ facts: facts.map((content) => ({ content, category: "salud" })), people: [] });

describe("AL-1 · todas las alergias de la frase", () => {
  it.each([
    ["soy alérgico a la penicilina y al ibuprofeno", ["penicilina", "ibuprofeno"]],
    ["Soy alérgica a la penicilina, el látex y las nueces", ["penicilina", "látex", "nueces"]],
    ["mi hijo es alérgico al huevo, a la leche y también al maní", ["huevo", "leche", "maní"]],
    ["la penicilina me da alergia", ["penicilina"]],
    ["la penicilina y el ibuprofeno me dan alergia", ["penicilina", "ibuprofeno"]],
    ["me dan alergia las nueces y los mariscos", ["nueces", "mariscos"]],
    ["alergias: penicilina, látex", ["penicilina", "látex"]],
    ["tengo alergia a la penicilina y tomo losartán", ["penicilina"]],
    ["I'm allergic to penicillin and peanuts", ["penicillin", "peanuts"]],
    ["I have a peanut and latex allergy", ["peanut", "latex"]],
    ["allergies: sulfa, eggs", ["sulfa", "eggs"]],
    ["sou alérgica à penicilina e ao camarão", ["penicilina", "camarão"]],
    ["camarão me dá alergia", ["camarão"]],
  ])("%s", (fact, want) => expect(allergensIn(fact)).toEqual(want));

  it("la segunda también avisa", async () => {
    const w = await allergyWarning("¿puedo tomar ibuprofeno?", mem("Soy alérgico a la penicilina y al ibuprofeno"), "es", async () => null);
    expect(w).toContain("nada que lleve ibuprofeno");
    expect(await allergyWarning("¿puedo comer nueces?", mem("alergias: penicilina, nueces"), "es", async () => null)).toContain("nueces");
  });
});

describe("AL-2 · no ser alérgico no avisa", () => {
  it.each([
    "no soy alérgico a la penicilina",
    "Mi hija no es alérgica al huevo",
    "no tengo alergia a nada",
    "la penicilina no me da alergia",
    "I'm not allergic to penicillin",
    "she isn't allergic to peanuts",
    "I have no allergies",
    "não sou alérgico à penicilina",
  ])("%s", async (fact) => {
    expect(allergensIn(fact).filter((x) => x !== "nada")).toEqual([]);
  });
  it("lo negado y lo afirmado en la misma frase", () => {
    expect(allergensIn("no soy alérgico a la penicilina, pero soy alérgico al ibuprofeno")).toEqual(["ibuprofeno"]);
  });
});

it("leer las alergias cuesta poco", () => {
  for (const f of ["a ".repeat(500), "alergia a ".repeat(100), "me da alergia ".repeat(70), "x".repeat(1000), "my peanut and ".repeat(70)]) {
    const t0 = performance.now();
    allergensIn(f);
    expect(performance.now() - t0).toBeLessThan(200);
  }
});
