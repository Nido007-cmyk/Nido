/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** La cara, medida: las pupilas se mueven sin salirse del ojo, y cada gesto queda donde debe. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FACES, OFFICIAL_LOOK, REACH, type MascotFace, type MascotLook } from "../../mascot/look";
import { placed, resting, type Box } from "./placed";

// Las medidas del dibujo, sin cargar las imágenes.
const LAYERS = new Map([...readFileSync("src/ui/mascot/layers.generated.ts", "utf8").matchAll(/"([\w-]+)": \{ src: .*? x: (\d+), y: (\d+), w: (\d+), h: (\d+) \}/g)].map((m) => [m[1], { x: +m[2], y: +m[3], w: +m[4], h: +m[5] }] as const));
const FACE_NAMES = Object.keys(FACES) as MascotFace[];
const box = (name: string, face: MascotFace): Box => placed(name, LAYERS.get(name)!, { ...OFFICIAL_LOOK } as MascotLook, face);
const shift = (b: Box, x: number, y: number): Box => ({ ...b, x: b.x + x, y: b.y + y });

describe("los ojos", () => {
  it("mire a donde mire, la pupila sigue dentro del ojo", () => {
    for (const face of FACE_NAMES)
      for (const side of ["left", "right"] as const) {
        if (FACES[face][side] !== "open") continue;
        for (const gx of [-1, 0, 1])
          for (const gy of [-1, 0, 1]) {
            const eye = shift(box(`eyes-amber-${side}`, face), gx * REACH.face.x, gy * REACH.face.y);
            const pupil = shift(box(`pupils-${side}`, face), gx * REACH.pupils.x, gy * REACH.pupils.y);
            const where = `${face} ${side} ${gx},${gy}`;
            expect(pupil.x, where).toBeGreaterThan(eye.x);
            expect(pupil.y, where).toBeGreaterThan(eye.y);
            expect(pupil.x + pupil.w, where).toBeLessThan(eye.x + eye.w);
            expect(pupil.y + pupil.h, where).toBeLessThan(eye.y + eye.h);
          }
      }
  });

  it("al crecer, cada ojo crece en su sitio: no se separan", () => {
    const middle = (b: Box) => b.x + b.w / 2;
    const gap = (face: MascotFace) => middle(box("eyes-amber-right", face)) - middle(box("eyes-amber-left", face));
    expect(box("eyes-amber-left", "surprised").w).toBeGreaterThan(box("eyes-amber-left", "smile").w);
    expect(Math.abs(gap("surprised") - gap("smile"))).toBeLessThan(1);
  });
});

describe("quieto", () => {
  it("mira a donde dice su cara, con las cejas en su gesto", () => {
    expect(resting("pupils", "smile")).toEqual({ x: 0, y: 0, turn: 0 });
    const curious = FACES.curious;
    expect(resting("pupils", "curious")).toEqual({ x: curious.gaze!.x * REACH.pupils.x, y: curious.gaze!.y * REACH.pupils.y, turn: 0 });
    const [left, right] = [resting("brow-left", "brave"), resting("brow-right", "brave")];
    expect(left.turn).toBe(-right.turn);
    expect(left.y).toBeGreaterThan(0); // fruncidas: bajan
    expect(resting("chest", "curious")).toEqual({ x: 0, y: 0, turn: 0 });
  });
});
