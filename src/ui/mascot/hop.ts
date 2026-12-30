/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que sube NIDO al saltar, y el aire que necesita encima para no salirse.
 *
 * Auditoría de la mascota (2026-12-25, F1): el salto subía la figura por
 * encima de su propio recuadro. En lo más alto, con el brote estirado, la
 * punta pasaba casi un 10 % de su tamaño por arriba; dentro de una lista
 * sin margen (la guía de bienvenida) se cortaba. Ahora toda figura que
 * puede saltar trae su aire encima (`hopRoom`), y la prueba lo mide con el
 * dibujo de verdad.
 */

/** Todo, en la cuadrícula de 720 en que está pintado. */
export const HOP = {
  /** Lo que sube el cuerpo entero en el salto. */
  jump: 46,
  /** Cuánto se estira (escala vertical) al despegar, desde los pies: el estirón coincide con lo alto del salto. */
  stretch: 0.03,
  /** Lo que sube lo de arriba al respirar y al mirar hacia arriba. */
  breathe: 5,
  gaze: 2,
} as const;

/** El aire que pide encima, como parte de su tamaño. La prueba comprueba que alcanza con cualquier sombrero y brote. */
export const HOP_REACH = 0.1;

/** Los dp que hay que dejar encima de una figura de ese tamaño que puede saltar. */
export const hopRoom = (size: number): number => Math.ceil(size * HOP_REACH);
