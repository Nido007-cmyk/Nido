/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El primer arranque con la letra grande (teléfono emulado con la letra al doble,
 * 2026-12-30): qué cabe al lado de qué, antes de pintar.
 */
import { nidoTokens } from "./theme/tokens.generated";
import { longestWord, roughWidth } from "./textFit";

const { space } = nidoTokens;
/** El relleno de los accesos de abajo, su icono y el hueco hasta el texto. */
export const ENTRY = { pad: 12, icon: 20, gap: 8 };

/** Lo que mide cada uno de los cuatro pasos. */
export const stepRoom = (width: number, steps: number): number => (width - 2 * space[5] - (steps - 1) * space[2]) / steps;

/** ¿Cabe el nombre de cada paso debajo de su barra sin partirse? */
export function stepLabelsFit(o: { width: number; fontSize: number; fontScale: number; labels: readonly string[] }): boolean {
  return roughWidth(longestWord(o.labels), o.fontSize, o.fontScale, "bold") <= stepRoom(o.width, o.labels.length);
}

/** ¿Caben «Emergencia» y «Leer las guías» en la misma fila, cada una en una línea? */
export function setupEntriesFit(o: { width: number; fontSize: number; fontScale: number; labels: readonly string[] }): boolean {
  const room = o.width / o.labels.length - 2 * ENTRY.pad - ENTRY.icon - ENTRY.gap;
  return o.labels.every((l) => roughWidth(l, o.fontSize, o.fontScale, "bold") <= room);
}

/** ¿Caben los idiomas en tercios, cada uno con su bandera y su nombre entero? */
export function languagesFit(o: { width: number; gap: number; flagSize: number; fontSize: number; fontScale: number; labels: readonly string[] }): boolean {
  const third = (o.width - (o.labels.length - 1) * o.gap) / o.labels.length;
  // La bandera es un emoji: algo más ancha que alta. Después van su hueco y los dos bordes.
  const room = third - 1.35 * o.flagSize * o.fontScale - 6 - 2;
  return o.labels.every((l) => roughWidth(l, o.fontSize, o.fontScale, "bold") <= room);
}
