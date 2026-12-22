/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * navMath.ts — las cuentas de la pantalla de navegación (2026-12-21), puras
 * y sin aparato: por dónde se corta la línea de la ruta, cuánto se lleva
 * hecho, dónde va la cámara y qué rumbo se le cree a la brújula.
 */

export interface RoutePoint {
  lat: number;
  lon: number;
  at: number;
}

/** La ruta partida en lo hecho y lo que falta; el corte está en las dos. */
export function splitRouteAt(points: readonly RoutePoint[], along: number): { done: RoutePoint[]; left: RoutePoint[] } {
  if (points.length < 2 || !(along > points[0].at)) return { done: [], left: [...points] };
  const last = points[points.length - 1];
  if (along >= last.at) return { done: [...points], left: [] };
  const i = points.findIndex((p) => p.at > along);
  const a = points[i - 1];
  const b = points[i];
  const k = b.at > a.at ? (along - a.at) / (b.at - a.at) : 0;
  const cut = { lat: a.lat + (b.lat - a.lat) * k, lon: a.lon + (b.lon - a.lon) * k, at: along };
  return { done: [...points.slice(0, i), cut], left: [cut, ...points.slice(i)] };
}

/** Lo recorrido, de 0 a 1. */
export function progressFraction(remaining: number, meters: number): number {
  if (!(meters > 0) || !Number.isFinite(remaining)) return 0;
  return Math.max(0, Math.min(1, 1 - remaining / meters));
}

/** Dónde queda la persona en la franja del mapa: centrada y algo abajo, para ver lo que viene. */
export const FOLLOW_ANCHOR = { x: 0.5, y: 0.65 } as const;

export interface Stage {
  /** El lienzo donde se pinta el mundo, dentro de la franja. */
  width: number;
  height: number;
  left: number;
  top: number;
  /** La persona, en puntos del lienzo. */
  userX: number;
  userY: number;
}

/**
 * El lienzo del seguimiento. Con el norte arriba es la propia franja. Si el
 * mapa gira, es un cuadrado con la persona en el centro que cubre la esquina
 * más lejana: gire lo que gire, no queda un hueco sin mapa.
 */
export function followStage(width: number, height: number, rotating: boolean): Stage {
  const ax = width * FOLLOW_ANCHOR.x;
  const ay = height * FOLLOW_ANCHOR.y;
  if (!rotating) return { width, height, left: 0, top: 0, userX: ax, userY: ay };
  const reach = Math.ceil(Math.hypot(Math.max(ax, width - ax), Math.max(ay, height - ay)));
  return { width: reach * 2, height: reach * 2, left: ax - reach, top: ay - reach, userX: reach, userY: reach };
}

/** Por debajo de unos 5 km/h, en coche, la brújula tiembla y el mapa bailaría. */
export const HOLD_BELOW_MPS = 1.4;

/** El rumbo con el que gira el mapa: en coche y casi parado, el último bueno. */
export function cameraHeading(
  previous: number | null,
  heading: number | null,
  mode: "foot" | "car",
  speedMps: number | null | undefined,
): number | null {
  if (heading === null || !Number.isFinite(heading)) return previous;
  if (mode === "car" && previous !== null && !((speedMps ?? 0) >= HOLD_BELOW_MPS)) return previous;
  return heading;
}
