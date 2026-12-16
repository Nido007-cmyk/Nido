/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Mapas sin red: el rumbo de la brújula. El sensor da el rumbo magnético;
 * con la declinación del modelo geomagnético del propio teléfono se pasa
 * a rumbo verdadero (el del mapa). El suavizado va por el círculo, para
 * que pasar de 359° a 1° no dé la vuelta entera.
 */

export function normalizeDeg(deg: number): number {
  if (!Number.isFinite(deg)) return Number.NaN;
  const n = ((deg % 360) + 360) % 360;
  return n >= 360 ? 0 : n + 0;
}

/** Diferencia con signo más corta de `from` a `to`, en (-180, 180]. */
export function signedDelta(from: number, to: number): number {
  const d = normalizeDeg(to - from);
  return d > 180 ? d - 360 : d;
}

/**
 * Filtro exponencial por el círculo. `alpha` en (0, 1]: 1 sigue la
 * lectura nueva sin suavizar. Sin lectura anterior, devuelve la nueva.
 */
export function smoothHeading(prev: number | null, next: number, alpha: number): number {
  if (!Number.isFinite(next)) return prev ?? Number.NaN;
  if (prev === null || !Number.isFinite(prev)) return normalizeDeg(next);
  const a = Math.max(0.01, Math.min(1, alpha));
  return normalizeDeg(prev + a * signedDelta(prev, next));
}

/** Rumbo verdadero a partir del magnético y la declinación (este positivo). */
export function trueHeading(magneticDeg: number, declinationDeg: number): number {
  if (!Number.isFinite(declinationDeg)) return normalizeDeg(magneticDeg);
  return normalizeDeg(magneticDeg + declinationDeg);
}

/** Los 8 rumbos, en el orden en que se recorren desde el norte. */
export const CARDINALS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;
export type Cardinal = (typeof CARDINALS)[number];

/** El rumbo cardinal más cercano (sectores de 45° centrados). */
export function cardinalOf(deg: number): Cardinal {
  const n = normalizeDeg(deg);
  if (!Number.isFinite(n)) return "n";
  return CARDINALS[Math.round(n / 45) % 8];
}
