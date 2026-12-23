/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ¿Cabrá este texto? Una cuenta a ojo para elegir el diseño antes de pintar, y no
 * partir una palabra por la mitad ni dejar un rótulo en dos líneas. Lo que mide de
 * media cada letra de la fuente de la app, en partes de su tamaño, salió de las
 * fotos de la tablet emulada (2026-12-23), y se redondea hacia arriba.
 */
const EM = { regular: 0.48, bold: 0.53 };

/** Ancho, en dp, de un texto en una sola línea. */
export function roughWidth(text: string, fontSize: number, fontScale = 1, weight: keyof typeof EM = "regular"): number {
  return [...text].length * fontSize * fontScale * EM[weight];
}

/** La palabra más larga de unos rótulos: la que se parte si el hueco es corto. */
export function longestWord(labels: readonly string[]): string {
  return labels.flatMap((l) => l.split(/\s+/)).reduce((a, b) => (b.length > a.length ? b : a), "");
}
