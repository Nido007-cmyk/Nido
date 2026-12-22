/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { cameraHeading, followStage, progressFraction, walkedPart } from "./navMath";

const P = [
  { lat: 0, lon: 0, at: 0 },
  { lat: 0, lon: 1, at: 100 },
  { lat: 1, lon: 1, at: 200 },
];

describe("walkedPart", () => {
  it("llega al punto exacto dentro del tramo", () => {
    expect(walkedPart(P, 150)).toEqual([P[0], P[1], { lat: 0.5, lon: 1, at: 150 }]);
  });
  it("los bordes: sin empezar, terminada, en un vértice, y rutas de cero o un punto", () => {
    for (const none of [0, -5, Number.NaN]) expect(walkedPart(P, none)).toEqual([]);
    expect(walkedPart(P, 200)).toEqual(P);
    expect(walkedPart(P, 999)).toEqual(P);
    expect(walkedPart(P, 100).at(-1)).toEqual(P[1]);
    expect(walkedPart([], 5)).toEqual([]);
    expect(walkedPart([P[0]], 5)).toEqual([]);
  });
  it("dos puntos en el mismo sitio no dividen por cero", () => {
    const same = [P[0], { ...P[1], at: 0 }, P[2]];
    expect(walkedPart(same, 50).at(-1)?.lat).toBeCloseTo(0.25);
  });
});

describe("progressFraction", () => {
  it("de 0 a 1, sin salirse", () => {
    expect(progressFraction(75, 100)).toBe(0.25);
    expect(progressFraction(0, 100)).toBe(1);
    expect(progressFraction(140, 100)).toBe(0);
    expect(progressFraction(10, 0)).toBe(0);
    expect(progressFraction(Number.NaN, 100)).toBe(0);
  });
});

describe("followStage", () => {
  it("con el norte arriba es la franja, con la persona algo abajo", () => {
    expect(followStage(400, 600, false)).toEqual({ width: 400, height: 600, left: 0, top: 0, userX: 200, userY: 390 });
  });
  it("girando, cubre las cuatro esquinas a cualquier ángulo y la persona no se mueve", () => {
    for (const [w, h] of [[400, 600], [360, 220], [900, 500]]) {
      const s = followStage(w, h, true);
      expect(s.left + s.userX).toBeCloseTo(w * 0.5);
      expect(s.top + s.userY).toBeCloseTo(h * 0.65);
      for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {
        expect(Math.hypot(x - w * 0.5, y - h * 0.65)).toBeLessThanOrEqual(s.width / 2);
      }
    }
  });
});

describe("cameraHeading", () => {
  it("en coche y casi parado conserva el último rumbo; andando o en marcha, el de ahora", () => {
    expect(cameraHeading(90, 200, "car", 0.3)).toBe(90);
    expect(cameraHeading(90, 200, "car", undefined)).toBe(90);
    expect(cameraHeading(90, 200, "car", 9)).toBe(200);
    expect(cameraHeading(90, 200, "foot", 0)).toBe(200);
    expect(cameraHeading(null, 200, "car", 0)).toBe(200);
    expect(cameraHeading(90, null, "foot", 1)).toBe(90);
    expect(cameraHeading(null, Number.NaN, "foot", 1)).toBeNull();
  });
});
