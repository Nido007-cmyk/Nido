/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría de la mascota (2026-12-25, F1): en lo alto del salto el brote se
 * salía de su recuadro y, dentro de una lista sin margen, se cortaba. Aquí se
 * mide con el dibujo de verdad hasta dónde sube, con cualquier brote y
 * sombrero, y se comprueba que el aire que se deja encima alcanza.
 */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { MASCOT_PARTS } from "../../mascot/look";
import { HOP, HOP_REACH, hopRoom } from "./hop";
import { GRID, SPROUT_AT } from "./measures.generated";
import { EXTRAS_BOXES, EXTRAS_SPROUT_AT } from "./extras.generated";

const LAYERS = new Map([...readFileSync("src/ui/mascot/layers.generated.ts", "utf8").matchAll(/"([\w-]+)": \{ src: .*? x: (\d+), y: (\d+), w: (\d+), h: (\d+) \}/g)].map((m) => [m[1], { y: +m[3] }] as const));
const FEET = 688;

it("el aire de encima alcanza para lo más alto del salto, con cualquier brote y sombrero", () => {
  let top = Infinity;
  // Con los complementos también: sus medidas viajan en la app (extras.generated.ts).
  for (const sprout of MASCOT_PARTS.sprout) for (const hat of MASCOT_PARTS.hat) top = Math.min(top, LAYERS.get(`sprout-${sprout}`)!.y + (SPROUT_AT[hat]?.y ?? EXTRAS_SPROUT_AT[hat]?.y ?? 0));
  for (const hat of MASCOT_PARTS.hat) if (hat !== "none") top = Math.min(top, (LAYERS.get(`hat-${hat}`) ?? EXTRAS_BOXES[`hat-${hat}`]).y);
  // Estirado desde los pies, subido por el salto, la respiración y la mirada.
  const peak = FEET - (FEET - top) * (1 + HOP.stretch) - HOP.jump - HOP.breathe - HOP.gaze;
  expect(-peak / GRID).toBeGreaterThan(0.05);
  expect(-peak / GRID).toBeLessThanOrEqual(HOP_REACH);
});

it("las cifras del salto son las que usa la figura", () => {
  const src = readFileSync("src/ui/mascot/MascotFigure.tsx", "utf8");
  expect(src).toContain("px(m.jump, 0, -HOP.jump)");
  // Al despegar se estira hasta -0,6 de su escala, que va de 1,05 (en -1) a 1: el 3 %.
  expect(src).toContain("go(m.squash, -0.6, 150");
  expect(src).toContain("outputRange: [1.05, 1, 0.94]");
  expect(0.6 * 0.05).toBeCloseTo(HOP.stretch);
});

it("el aire se redondea hacia arriba", () => {
  expect(hopRoom(72)).toBe(8);
  expect(hopRoom(100)).toBe(10);
});
