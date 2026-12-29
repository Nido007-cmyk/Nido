/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Generado por scripts/mascot3d/empaqueta.py. No editar a mano.

/** Los recuadros de las piezas de los complementos, en la cuadrícula de 720. */
export const EXTRAS_BOXES: Readonly<Record<string, { x: number; y: number; w: number; h: number }>> = {
  "back-beret": { x: 150, y: 120, w: 420, h: 160 },
  "back-tophat": { x: 150, y: 90, w: 420, h: 190 },
  "hat-beret": { x: 150, y: 120, w: 420, h: 160 },
  "hat-flowercrown": { x: 170, y: 150, w: 380, h: 120 },
  "hat-tophat": { x: 150, y: 90, w: 420, h: 190 },
  "object-ball": { x: 470, y: 420, w: 120, h: 120 },
  "object-bottle": { x: 480, y: 470, w: 90, h: 200 },
  "object-icecream": { x: 480, y: 380, w: 100, h: 230 },
  "object-radio": { x: 450, y: 380, w: 160, h: 190 },
  "object-sunflower": { x: 460, y: 300, w: 150, h: 300 },
  "object-umbrella": { x: 480, y: 470, w: 90, h: 230 },
};

/** Cuánto se mueve el brote con cada sombrero de los complementos. */
export const EXTRAS_SPROUT_AT: Readonly<Record<string, { x: number; y: number }>> = {
  "beret": { x: 26.73, y: 1.28 },
  "tophat": { x: -10, y: -7 },
  "flowercrown": { x: 0, y: 56.78 },
};
