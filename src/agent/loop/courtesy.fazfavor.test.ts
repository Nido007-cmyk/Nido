/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.130 · H-3 (auditoría de Claude sobre la
 * 0.1.129, hallazgo 3, MEDIO): «faz favor» en portugués también
 * es el verbo «fazer» con su complemento («me faz favor» = me
 * hace un favor), y la pela de L-21 lo trataba siempre como la
 * cortesía a NIDO: «lembre que o João sempre me faz favor» se
 * guardaba como el hecho «o João sempre me», y la nota de «a
 * vizinha nunca faz favor» quedaba en «a vizinha nunca». La
 * memoria quedaba corrupta con la frase cortada a la mitad.
 *
 * La cura es una guarda de marco verbal sobre la forma desnuda:
 * tras un clítico (me, te, lhe, nos, vos, lhes), una negación
 * (não, nunca, jamais), «sempre» o un sujeto (ele, ela, eles,
 * elas), «faz favor» es el verbo y no se pela. Con coma delante
 * sigue siendo la cortesía («salva uma nota, faz favor», el
 * caso fijado por L-21), y «se faz favor» no cambia.
 */
import { describe, it, expect } from "vitest";
import { peelTrailingCourtesy } from "./courtesy";
import { extractToolAction } from "./toolRouter";
import { extractRememberFact, extractImplicitFact } from "./rememberRouter";

const now = new Date(2026, 10, 29, 12, 0, 0);

const VERBO_INTACTO: string[] = [
  // Los tres de la auditoría.
  "lembre que o João sempre me faz favor",
  "lembre que meu chefe não faz favor",
  "anote que a vizinha nunca faz favor",
  // La misma clase en otros vestidos.
  "lembre que ele faz favor",
  "anote que ela sempre faz favor",
  "lembre que o vizinho jamais faz favor",
  "anote que a Maria lhe faz favor",
];

describe("lote 0.1.130 · H-3: «faz favor» como verbo no se pela", () => {
  it.each(VERBO_INTACTO)("la pela deja intacto: «%s»", (texto) => {
    expect(peelTrailingCourtesy(texto)).toBe(texto);
  });

  it("el hecho guardado es la frase entera (João)", () => {
    const f = extractRememberFact("lembre que o João sempre me faz favor") ?? extractImplicitFact("lembre que o João sempre me faz favor");
    expect(f).not.toBeNull();
    expect(f!.content).toContain("faz favor");
    expect(f!.content).not.toMatch(/sempre me$/);
  });

  it("el hecho guardado es la frase entera (chefe)", () => {
    const f = extractRememberFact("lembre que meu chefe não faz favor") ?? extractImplicitFact("lembre que meu chefe não faz favor");
    expect(f).not.toBeNull();
    expect(f!.content).toContain("faz favor");
  });

  it("la nota guarda el cuerpo entero (vizinha)", () => {
    const a: any = extractToolAction("anote que a vizinha nunca faz favor", now);
    expect(a?.kind).toBe("noteSave");
    expect(a.body).toBe("a vizinha nunca faz favor");
  });

  it("guarda: la cortesía con coma sigue pelándose (caso de L-21)", () => {
    const a: any = extractToolAction("salva uma nota, faz favor", now);
    expect(a?.kind).toBe("noteStarter");
    expect(a?.lang).toBe("pt");
  });

  it("guarda: la cortesía desnuda tras petición sigue pelándose", () => {
    expect(peelTrailingCourtesy("salva uma nota faz favor")).toBe("salva uma nota");
  });

  it("guarda: «se faz favor» no cambia", () => {
    expect(peelTrailingCourtesy("anote comprar pão, se faz favor")).toBe("anote comprar pão");
  });
});
