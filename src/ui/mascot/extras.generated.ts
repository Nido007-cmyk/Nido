/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Generado por scripts/mascot3d/empaqueta.py. No editar a mano.

/** Los recuadros de las piezas de los complementos, en la cuadrícula de 720. */
export const EXTRAS_BOXES: Readonly<Record<string, { x: number; y: number; w: number; h: number }>> = {
  "back-beret": { x: 195, y: 209, w: 344, h: 111 },
  "back-tophat": { x: 183, y: 209, w: 347, h: 119 },
  "hat-beret": { x: 146, y: 110, w: 450, h: 211 },
  "hat-flowercrown": { x: 182, y: 198, w: 359, h: 103 },
  "hat-tophat": { x: 108, y: 113, w: 498, h: 216 },
  "object-ball": { x: 527, y: 461, w: 113, h: 113 },
  "object-bottle": { x: 541, y: 542, w: 81, h: 145 },
  "object-icecream": { x: 525, y: 358, w: 99, h: 238 },
  "object-radio": { x: 523, y: 340, w: 124, h: 185 },
  "object-sunflower": { x: 516, y: 318, w: 125, h: 186 },
  "object-umbrella": { x: 546, y: 481, w: 62, h: 221 },
};

/** Cuánto se mueve el brote con cada sombrero de los complementos. */
export const EXTRAS_SPROUT_AT: Readonly<Record<string, { x: number; y: number }>> = {
  "beret": { x: 16.61, y: 4.28 },
  "tophat": { x: -14.2, y: -7.73 },
  "flowercrown": { x: 0.0, y: 56.78 },
};
