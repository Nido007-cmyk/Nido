/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { readNumberToken, readNumbers } from "./numberReading";

describe("readNumberToken (auditoría 0.1.146, A-01)", () => {
  it("un separador con tres cifras detrás es ambiguo", () => {
    expect(readNumberToken("1.000")).toEqual({ kind: "ambiguous", thousands: "1000", decimal: "1" });
    expect(readNumberToken("12,500")).toEqual({ kind: "ambiguous", thousands: "12500", decimal: "12.5" });
  });
  it("varios grupos de tres con el mismo separador solo pueden ser miles", () => {
    expect(readNumberToken("1.000.000")).toEqual({ kind: "clear", value: "1000000" });
    expect(readNumberToken("1,000,000")).toEqual({ kind: "clear", value: "1000000" });
  });
  it("dos separadores distintos son miles y decimales", () => {
    expect(readNumberToken("1.000,5")).toEqual({ kind: "clear", value: "1000.5" });
    expect(readNumberToken("1,234.50")).toEqual({ kind: "clear", value: "1234.5" });
  });
  it("lo que ya es decimal claro no se toca", () => {
    for (const t of ["2,5", "3.14", "1.2345", "10,25"]) expect(readNumberToken(t)).toEqual({ kind: "keep" });
  });
  it("grupos mal formados no se reinterpretan", () => {
    expect(readNumberToken("1.00.000")).toEqual({ kind: "keep" });
    expect(readNumberToken("1234.567.890")).toEqual({ kind: "keep" });
  });
});

describe("readNumbers", () => {
  it("da las dos lecturas de una frase con un número ambiguo", () => {
    expect(readNumbers("convierte 1.000 metros a kilómetros")).toEqual({
      kind: "ambiguous",
      raw: "1.000",
      thousandsText: "convierte 1000 metros a kilómetros",
      decimalText: "convierte 1 metros a kilómetros",
      thousandsValue: "1000",
      decimalValue: "1",
    });
  });
  it("aplica la misma convención a todos los ambiguos de la frase", () => {
    const r = readNumbers("1.000 + 2.500");
    expect(r).toMatchObject({ thousandsText: "1000 + 2500", decimalText: "1 + 2.5" });
  });
  it("reescribe sin preguntar lo que no es ambiguo", () => {
    expect(readNumbers("cuánto es 1.000.000 + 1")).toEqual({ kind: "clear", text: "cuánto es 1000000 + 1" });
  });
  it("sin números con separador no hay nada que hacer", () => {
    expect(readNumbers("hola, qué tal")).toBeNull();
    expect(readNumbers("2,5 + 1")).toBeNull();
  });
  it("es lineal con un texto hostil largo", () => {
    const hostile = "1.000,".repeat(3000) + "9";
    const t0 = performance.now();
    readNumbers(hostile);
    expect(performance.now() - t0).toBeLessThan(60);
  });
});
