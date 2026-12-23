/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Las seis fichas de Emergencia, de dos en dos: cuánto mide cada una y si su
 * palabra más larga cabe al lado del icono. En un teléfono de 412 dp salía
 * «Atragantamient / o» (tablet emulada a tamaño de teléfono, 2026-12-23).
 */
import { longestWord, roughWidth } from "../textFit";

/** El margen de los lados y el hueco entre fichas. */
export const SIDE = 16;
export const GRID_GAP = 10;
/** Relleno, icono y hueco de una ficha: holgada, y ceñida en un teléfono. */
export const ROOMY = { pad: 12, icon: 42, gap: 12 };
export const SNUG = { pad: 10, icon: 36, gap: 8 };
const BORDER = 1;

/** Lo que le queda a la palabra, con el icono a su lado. */
export function roomForWord(width: number, gutter: number, snug: boolean): number {
  const tile = (width - 2 * gutter - 2 * SIDE - GRID_GAP) / 2;
  const { pad, icon, gap } = snug ? SNUG : ROOMY;
  return tile - 2 * BORDER - 2 * pad - icon - gap;
}

/** `snug`: ficha ceñida. `stacked`: ni así cabe, y el icono pasa arriba. */
export function tileLayout(o: { width: number; gutter: number; fontSize: number; fontScale: number; labels: readonly string[] }): { snug: boolean; stacked: boolean } {
  const word = roughWidth(longestWord(o.labels), o.fontSize, o.fontScale, "bold");
  const snug = word > roomForWord(o.width, o.gutter, false);
  return { snug, stacked: snug && word > roomForWord(o.width, o.gutter, true) };
}
