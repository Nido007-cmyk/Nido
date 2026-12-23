/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Los cuatro botones del inicio, de dos en dos mientras quepa entera su palabra más
 * larga. Con la letra del teléfono al doble salía «doc / umentos» (tablet emulada a
 * tamaño de teléfono, 2026-12-23): entonces, uno por fila.
 */
import { longestWord, roughWidth } from "../textFit";
import { READING_MAX_DP } from "../ChatScreen.pure";

/** Márgenes de la lista y del inicio, y el hueco entre dos botones. */
const SIDES = 2 * (12 + 8);
const GAP = 10;
/** Lo que ocupa en un botón todo lo que no es el texto: bordes, relleno, icono y hueco. */
const AROUND = 2 + 2 * 12 + 36 + 10;

export function roomForLabel(width: number): number {
  return (Math.min(width, READING_MAX_DP) - SIDES - GAP) / 2 - AROUND;
}

export function oneButtonPerRow(o: { width: number; fontSize: number; fontScale: number; labels: readonly string[] }): boolean {
  return roughWidth(longestWord(o.labels), o.fontSize, o.fontScale, "bold") > roomForLabel(o.width);
}
