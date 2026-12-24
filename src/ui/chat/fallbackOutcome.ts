/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El resultado de un turno que pasó al modelo fijo de respaldo porque la ruta adaptativa no dio
 * respuesta. 2026-12-24 (pasada en la tablet): Mediciones marcaba «Falló» aunque el respaldo
 * hubiera contestado. Cuenta lo que la persona recibió: detenido, respuesta o nada.
 */
export function fallbackOutcome(stopped: boolean, finalText: string): "success" | "failure" | "cancelled" {
  if (stopped) return "cancelled";
  return finalText.trim().length > 0 ? "success" : "failure";
}
