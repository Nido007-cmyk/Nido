/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * emergencyGate.marcos.test.ts — Lote de la casa (2026-11-29), L-8:
 * los marcos de tema casan por palabra, no por prefijo de caracteres.
 *
 * La colisión medida en el publicado: `SITUATION_TOPIC_FRAMES` vetaba
 * la cara de situación por `startsWith` de caracteres, así que «o que
 * e» (prefijo de «o que eu faço…») y «que es» (prefijo de «qué está
 * pasando…») vetaban partes vivos como si fueran temas. La cura es la
 * de la ronda 11 de PC (su H-4): el marco veta solo como palabra
 * entera — el texto ES el marco o sigue con un espacio (tras foldText
 * la puntuación ya es espacio). Ninguna lista cambia.
 */

import { describe, it, expect } from "vitest";
import { isEmergencySituation } from "./emergencyGate";

describe("L-8 — los marcos de tema casan por frontera de palabra", () => {
  it("la pregunta portuguesa del atragantamiento declara situación", () => {
    expect(isEmergencySituation("O que eu faço se uma pessoa está engasgando?")).toBe(true);
  });

  it("su gemela portuguesa de respiración declara situación", () => {
    expect(isEmergencySituation("O que eu faço se uma pessoa não respira?")).toBe(true);
  });

  it("la gemela española de la misma colisión declara situación", () => {
    expect(isEmergencySituation("¿Qué está pasando? Hay una persona atragantándose")).toBe(true);
  });

  it("los marcos de verdad siguen vetando: definición en portugués", () => {
    expect(isEmergencySituation("O que é engasgo?")).toBe(false);
  });

  it("los marcos de verdad siguen vetando: definición en español", () => {
    expect(isEmergencySituation("¿Qué es el atragantamiento?")).toBe(false);
  });

  it("los marcos de verdad siguen vetando: definición en inglés", () => {
    expect(isEmergencySituation("What is choking?")).toBe(false);
  });

  it("los marcos de verdad siguen vetando: significado en portugués", () => {
    expect(isEmergencySituation("O que significa engasgo?")).toBe(false);
  });

  it("los marcos de verdad siguen vetando: prevención en portugués", () => {
    expect(isEmergencySituation("Como faço para evitar que uma criança se engasgue?")).toBe(false);
  });

  it("los marcos de verdad siguen vetando: prevención en inglés", () => {
    expect(isEmergencySituation("How can I prevent choking?")).toBe(false);
  });

  it("la cortesía no resucita el tema", () => {
    expect(isEmergencySituation("Por favor, o que é engasgo?")).toBe(false);
  });
});
