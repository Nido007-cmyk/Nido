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

const tileWidth = (width: number, gutter: number) => (width - 2 * gutter - 2 * SIDE - GRID_GAP) / 2 - 2 * BORDER;

/** Lo que le queda a la palabra, con el icono a su lado. */
export function roomForWord(width: number, gutter: number, snug: boolean): number {
  const { pad, icon, gap } = snug ? SNUG : ROOMY;
  return tileWidth(width, gutter) - 2 * pad - icon - gap;
}

/** Y con el icono arriba: la ficha entera. */
export function roomUnderIcon(width: number, gutter: number): number {
  return tileWidth(width, gutter) - 2 * SNUG.pad;
}

export interface TileLayout {
  /** Ficha ceñida. */
  snug: boolean;
  /** Ni así cabe, y el icono pasa arriba. */
  stacked: boolean;
  /** Ni debajo del icono: una ficha por fila, como con la letra al doble. */
  alone: boolean;
}

export function tileLayout(o: { width: number; gutter: number; fontSize: number; fontScale: number; labels: readonly string[] }): TileLayout {
  const word = roughWidth(longestWord(o.labels), o.fontSize, o.fontScale, "bold");
  if (word > roomUnderIcon(o.width, o.gutter)) return { snug: false, stacked: false, alone: true };
  const snug = word > roomForWord(o.width, o.gutter, false);
  return { snug, stacked: snug && word > roomForWord(o.width, o.gutter, true), alone: false };
}
