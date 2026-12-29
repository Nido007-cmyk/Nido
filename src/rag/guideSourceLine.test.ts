import { describe, expect, it } from "vitest";
import { guideSourceLine } from "./packSource";

// Tableta emulada en portugués, 29 dic: «Fontes do guia: NIDO · Batidas na cabeça (based on: Cruz Vermelha…».
describe("la línea de fuentes de una guía, en el idioma de la persona", () => {
  it("«based on» no sale en portugués", () => {
    expect(guideSourceLine("NIDO — Queimaduras (based on: Cruz Vermelha)", "pt-BR")).toBe("NIDO · Queimaduras (com base em: Cruz Vermelha)");
    expect(guideSourceLine("NIDO — Quemaduras (basado en: Cruz Roja)", "es")).toBe("NIDO · Quemaduras (basado en: Cruz Roja)");
    expect(guideSourceLine("NIDO — Burns (based on: Red Cross)", "en")).toBe("NIDO · Burns (based on: Red Cross)");
  });
});
