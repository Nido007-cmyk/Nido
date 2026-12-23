/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Cómo se empalman las posturas pintadas del brazo mientras sube (0) y llega
 * arriba (1).
 *
 * Antes eran dos dibujos, el brazo caído y el brazo en alto, que se fundían a
 * media altura: por un instante se transparentaban los dos y el hombro se
 * despegaba del cuerpo. Ahora son cinco, se ve una cada vez y siempre opaca, y
 * entre una y la siguiente la mano está en el mismo sitio.
 */
import { RAISING, type Side } from "../../mascot/look";
import { HANDS, SHOULDERS } from "./measures.generated";
import type { Point } from "./placed";

const LAST = RAISING.length - 1;
/** Lo que tarda el relevo: la que llega se ve ya entera cuando se va la otra. */
const SWAP = 0.002;

/** Un valor que cambia con lo levantado que está el brazo. */
export interface Track {
  input: number[];
  output: number[];
}

/** El brazo visto desde el hombro: hacia dónde apunta, en grados, y a qué distancia tiene la mano. */
function pose(side: Side, step: number) {
  const key = `${RAISING[step]}-${side}` as const;
  const at: Point = SHOULDERS[key];
  const hand: Point = HANDS[key];
  const angle = (Math.atan2(hand.y - at.y, hand.x - at.x) * 180) / Math.PI;
  // El izquierdo pasa por los 180 grados: sin saltar de 180 a -180.
  return { at, angle: side === "left" && angle < 0 ? angle + 360 : angle, reach: Math.hypot(hand.x - at.x, hand.y - at.y) };
}

/** Dónde se relevan dos posturas vecinas: a medio camino entre las dos. */
function meeting(side: Side, a: number, b: number) {
  const [p, q] = [pose(side, a), pose(side, b)];
  return { at: { x: (p.at.x + q.at.x) / 2, y: (p.at.y + q.at.y) / 2 }, angle: (p.angle + q.angle) / 2, reach: (p.reach + q.reach) / 2 };
}

/** Lo que hace la postura `step` del brazo: cuándo se ve, y cuánto gira, se estira y se corre para empalmar con sus vecinas. */
export function armStep(side: Side, step: number): { at: Point; shown: Track; turn: Track; reach: Track; x: Track; y: Track } {
  const own = pose(side, step);
  const from = (step - 0.5) / LAST;
  const to = (step + 0.5) / LAST;
  const before = step > 0 ? meeting(side, step - 1, step) : null;
  const after = step < LAST ? meeting(side, step, step + 1) : null;
  const track = (of: (m: { at: Point; angle: number; reach: number }) => number): Track => ({
    input: [...(before ? [from] : []), step / LAST, ...(after ? [to] : [])],
    output: [before, own, after].flatMap((m) => (m ? [of(m)] : [])),
  });
  return {
    at: own.at,
    shown: {
      input: [...(before ? [from - 2 * SWAP, from - SWAP] : []), ...(after ? [to - SWAP, to] : [])],
      output: [...(before ? [0, 1] : []), ...(after ? [1, 0] : [])],
    },
    turn: track((m) => m.angle - own.angle),
    reach: track((m) => m.reach / own.reach),
    x: track((m) => m.at.x - own.at.x),
    y: track((m) => m.at.y - own.at.y),
  };
}
