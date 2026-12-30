/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { FACES, REACH, splitOption, type LayerGroup, type MascotFace, type MascotLook } from "../../mascot/look";
import { EXTRAS_SPROUT_AT } from "./extras.generated";
import { EYE_AT, LIGHT_AT, SPROUT_AT } from "./measures.generated";

/** Cuánto se mueve el brote con este sombrero: los de fábrica, medidos aquí; los complementos, en extras.generated.ts. */
export const sproutAt = (hat: string): { x: number; y: number } => SPROUT_AT[hat] ?? EXTRAS_SPROUT_AT[hat] ?? { x: 0, y: 0 };

/** Medidas en la cuadrícula de 720. */
export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number };

/** Un recuadro, agrandado o encogido desde un punto. */
const scaled = (b: Box, from: Point, s: number, to: Point = from): Box => ({ x: to.x + (b.x - from.x) * s, y: to.y + (b.y - from.y) * s, w: b.w * s, h: b.h * s });

/** Dónde va una pieza con este aspecto: el brote sigue al sombrero, la luz, a la prenda, y los ojos crecen con la cara. */
export function placed(name: string, b: Box, look: MascotLook, face: MascotFace = look.face): Box {
  if (name.startsWith("sprout-")) {
    const d = sproutAt(look.hat);
    return { ...b, x: b.x + d.x, y: b.y + d.y };
  }
  if (name.startsWith("light-") || name === "glow") {
    const at = LIGHT_AT[splitOption(look.outfit).kind] ?? LIGHT_AT.base;
    return scaled(b, LIGHT_AT.base, at.scale, at);
  }
  const eye = /^(eyes-\w+|pupils|shines)-(left|right)$/.exec(name);
  if (eye) {
    const spec = FACES[face];
    const s = (spec.eyes ?? 1) * (eye[1] === "pupils" ? (spec.pupils ?? 1) : 1);
    return s === 1 ? b : scaled(b, EYE_AT[eye[2] as "left" | "right"], s);
  }
  return b;
}

/** Cómo queda cada parte de la cara cuando nada se mueve: corrida hacia donde mira, y las cejas en su gesto. */
export function resting(group: LayerGroup, face: MascotFace): Point & { turn: number } {
  const { gaze = { x: 0, y: 0 }, brows } = FACES[face];
  const to = (r: Point) => ({ x: gaze.x * r.x, y: gaze.y * r.y, turn: 0 });
  if (group === "pupils" || group === "shines" || group === "mouth") return to(REACH[group]);
  if (group === "eyes" || group === "face" || group === "hat" || group === "sprout") return to(REACH.face);
  if (group === "brow-left" || group === "brow-right") {
    const b = brows?.[group === "brow-left" ? "left" : "right"] ?? { up: 0, turn: 0 };
    const at = to(REACH.face);
    return { x: at.x, y: at.y - b.up, turn: b.turn };
  }
  return { x: 0, y: 0, turn: 0 };
}
