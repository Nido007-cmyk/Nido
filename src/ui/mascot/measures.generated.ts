/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Generado por scripts/mascot3d/empaqueta.py. No editar a mano.

/** El lado de la cuadrícula en la que están pintadas todas las piezas. */
export const GRID = 720;

/** Los hombros, en cada postura: ahí gira el brazo. */
export const SHOULDERS = {
  "rest-left": { x: 165.62, y: 471.54 },
  "rest-right": { x: 554.38, y: 471.54 },
  "lift1-left": { x: 166.02, y: 473.48 },
  "lift1-right": { x: 553.98, y: 473.48 },
  "lift2-left": { x: 166.42, y: 475.41 },
  "lift2-right": { x: 553.58, y: 475.41 },
  "lift3-left": { x: 166.83, y: 477.35 },
  "lift3-right": { x: 553.17, y: 477.35 },
  "up-left": { x: 167.23, y: 479.28 },
  "up-right": { x: 552.77, y: 479.28 },
  "front-left": { x: 165.68, y: 473.53 },
  "front-right": { x: 554.32, y: 473.53 },
} as const;

/** El centro de la mano, en cada postura: por ahí se empalman al subir el brazo. */
export const HANDS = {
  "rest-left": { x: 143.1, y: 536.57 },
  "rest-right": { x: 576.9, y: 536.57 },
  "lift1-left": { x: 107.83, y: 502.51 },
  "lift1-right": { x: 612.17, y: 502.51 },
  "lift2-left": { x: 85.65, y: 460.59 },
  "lift2-right": { x: 634.35, y: 460.59 },
  "lift3-left": { x: 83.47, y: 425.3 },
  "lift3-right": { x: 636.53, y: 425.3 },
  "up-left": { x: 101.43, y: 407.57 },
  "up-right": { x: 618.57, y: 407.57 },
  "front-left": { x: 212.2, y: 560.94 },
  "front-right": { x: 507.8, y: 560.94 },
} as const;

/** Los ojos y las cejas: desde aquí crecen y giran. */
export const EYE_AT = { left: { x: 278.0, y: 329.5 }, right: { x: 442.0, y: 329.5 } } as const;
export const BROW_AT = { left: { x: 279.0, y: 272.0 }, right: { x: 441.0, y: 272.0 } } as const;

/** Cuánto se mueve el brote con cada sombrero. */
export const SPROUT_AT: Readonly<Record<string, { x: number; y: number }>> = {
  "felt-cream": { x: 0.0, y: 0.0 },
  "felt-moss": { x: 0.0, y: 0.0 },
  "felt-cocoa": { x: 0.0, y: 0.0 },
  "beanie-rust": { x: 0.0, y: 7.27 },
  "beanie-sage": { x: 0.0, y: 7.27 },
  "beanie-night": { x: 0.0, y: 7.27 },
  "mushroom": { x: 0.0, y: 0.0 },
  "acorn": { x: 0.0, y: 0.0 },
  "ranger": { x: 5.79, y: -3.75 },
  "straw": { x: 5.8, y: 17.21 },
  "rain": { x: 0.0, y: 1.75 },
  "cap-forest": { x: 0.0, y: 7.55 },
  "cap-coral": { x: 0.0, y: 7.55 },
  "nightcap": { x: -70.59, y: 36.36 },
  "santa": { x: -70.59, y: 36.36 },
  "helmet": { x: 0.0, y: 0.11 },
  "chef": { x: 3.85, y: -7.3 },
  "headphones": { x: 0.0, y: 53.3 },
  "none": { x: 0.0, y: 56.78 },
};

/** El sitio de la luz: `base` es donde está pintada; en cada prenda, su centro y su tamaño. */
export const LIGHT_AT: Readonly<Record<string, { x: number; y: number; scale: number }>> = {
  "apron": { x: 360.0, y: 533.91, scale: 0.8618 },
  "base": { x: 360.0, y: 533.94, scale: 1.0 },
  "hoodie": { x: 360.0, y: 527.63, scale: 0.9101 },
  "knit": { x: 360.0, y: 534.13, scale: 1.0609 },
  "overalls": { x: 360.0, y: 534.07, scale: 0.8624 },
  "pajamas": { x: 360.0, y: 536.05, scale: 0.9098 },
  "puffer": { x: 360.0, y: 534.84, scale: 0.9756 },
  "raincoat": { x: 360.0, y: 536.67, scale: 0.9132 },
  "ranger": { x: 360.0, y: 513.73, scale: 0.6856 },
  "rescue": { x: 360.0, y: 534.84, scale: 0.9756 },
  "scarf": { x: 360.0, y: 527.07, scale: 1.0408 },
};
