/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { formatDecimal, formatDms } from "./coords";
import { cardinalOf, normalizeDeg, signedDelta, smoothHeading, trueHeading } from "./heading";
import { bytesToBase64, isPng } from "./base64";

describe("coordenadas", () => {
  it("decimal con cinco cifras", () => {
    expect(formatDecimal(40.416775, -3.70379)).toBe("40.41678, -3.70379");
  });

  it("grados, minutos y segundos con hemisferio", () => {
    expect(formatDms(40.416775, -3.70379)).toBe("40° 25′ 00.4″ N, 3° 42′ 13.6″ W");
    expect(formatDms(-33.8688, 151.2093)).toBe("33° 52′ 07.7″ S, 151° 12′ 33.5″ E");
  });

  it("el redondeo de segundos no deja 60″", () => {
    expect(formatDms(10.9999999, 0)).toBe("11° 00′ 00.0″ N, 0° 00′ 00.0″ E");
  });
});

describe("rumbo", () => {
  it("normaliza a [0, 360)", () => {
    expect(normalizeDeg(-10)).toBe(350);
    expect(normalizeDeg(720)).toBe(0);
    expect(Object.is(normalizeDeg(-0), 0)).toBe(true);
    expect(Number.isNaN(normalizeDeg(Number.NaN))).toBe(true);
  });

  it("la diferencia corta cruza el norte", () => {
    expect(signedDelta(350, 10)).toBe(20);
    expect(signedDelta(10, 350)).toBe(-20);
    expect(signedDelta(0, 180)).toBe(180);
  });

  it("el suavizado va por el círculo", () => {
    expect(smoothHeading(null, 12, 0.2)).toBe(12);
    expect(smoothHeading(350, 10, 0.5)).toBeCloseTo(0, 9);
    expect(smoothHeading(90, Number.NaN, 0.5)).toBe(90);
  });

  it("verdadero = magnético + declinación (este positivo)", () => {
    expect(trueHeading(358, 4)).toBeCloseTo(2, 9);
    expect(trueHeading(10, -15)).toBeCloseTo(355, 9);
    expect(trueHeading(10, Number.NaN)).toBe(10);
  });

  it("cardinales de 45°", () => {
    expect(cardinalOf(0)).toBe("n");
    expect(cardinalOf(22)).toBe("n");
    expect(cardinalOf(23)).toBe("ne");
    expect(cardinalOf(180)).toBe("s");
    expect(cardinalOf(337.6)).toBe("n");
    expect(cardinalOf(300)).toBe("nw");
  });
});

describe("base64 y PNG", () => {
  it("coincide con Buffer para longitudes 0 a 7", () => {
    for (let n = 0; n < 8; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 97 + 13) & 255);
      expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
    }
  });

  it("coincide con Buffer en un bloque grande", () => {
    const bytes = Uint8Array.from({ length: 70_001 }, (_, i) => (i * 31) & 255);
    expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
  });

  it("reconoce la firma PNG", () => {
    expect(isPng(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe(true);
    expect(isPng(Uint8Array.from([0xff, 0xd8, 0xff]))).toBe(false);
  });
});
