/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import type { Typography } from "./typography";
/** Cuerpo de texto en la escala «standard»: la referencia de scaledFont. */
const STANDARD_BODY_SIZE = 15;

/**
 * Auditoría 2026-12-15 (letra): un tamaño fijo escrito en un estilo
 * (fontSize: 13) seguía la escala del sistema pero no el tamaño de letra
 * que la persona elige dentro de NIDO (compacta, normal, grande). Este
 * ayudante lo escala en la misma proporción que el cuerpo de texto de la
 * tipografía activa. Sin tipografía real (p. ej. mocks de pruebas) devuelve
 * el tamaño tal cual.
 */
export function scaledFont(typography: Pick<Typography, "ui"> | null | undefined, size: number): number {
  const body = typography?.ui?.body?.fontSize;
  if (typeof body !== "number" || !Number.isFinite(body) || body <= 0) return size;
  return Math.round(size * (body / STANDARD_BODY_SIZE) * 2) / 2;
}
