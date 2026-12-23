/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Dónde está `what`, y falla si no está. «Esto va antes que aquello» escrito
 * con indexOf pasa en verde cuando «esto» desaparece: vale -1, que es menor
 * que todo (BOAR encontró lo mismo en sus pruebas, 2026-12).
 */
export function at<T>(where: string | readonly T[], what: T | string): number {
  const i = typeof where === "string" ? where.indexOf(what as string) : where.indexOf(what as T);
  if (i < 0) throw new Error(`No aparece: ${String(what)}`);
  return i;
}

/** Igual, con la última vez que aparece. */
export function atLast(where: string, what: string): number {
  const i = where.lastIndexOf(what);
  if (i < 0) throw new Error(`No aparece: ${what}`);
  return i;
}
