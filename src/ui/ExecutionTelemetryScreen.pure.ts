/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import type { ExecutionTelemetryRecord } from "../services/executionTelemetry";
import type { Colors } from "./theme/colors";
import { kitColors } from "./kit/colors";
import type { IconName } from "./components/icons/iconRegistry";

/**
 * Color de la etiqueta de resultado (texto mono de 9 px) de la
 * pantalla de telemetría. Vive en un módulo puro — el patrón .pure
 * de la casa — para que su fixture corra sin React Native.
 *
 * H-A11-1 (la regla de S-03 se extiende a esta pantalla): la etiqueta
 * es texto menudo y tiene que pasar AA en los dos temas. Desde la UI
 * común (2026-12-12) los tres resultados salen de los tokens de texto
 * del kit (dangerText, warningText y accentText), que pasan AA sobre
 * las superficies de tarjeta de cada tema. Medida y fixture:
 * ExecutionTelemetryScreen.outcomeColor.test.ts.
 */
export function outcomeColor(colors: Colors, outcome: ExecutionTelemetryRecord["outcome"]): string {
  const k = kitColors(colors.id);
  if (outcome === "failure") return k.dangerText;
  if (outcome === "cancelled") return k.warningText;
  return k.accentText;
}

/**
 * Icono de la residencia del modelo (frío, cambiado o ya cargado), al
 * lado de la palabra. Antes eran los emojis 🧊 🔀 ♻️ dentro del texto.
 */
export function residencyIcon(residency: ExecutionTelemetryRecord["modelResidency"]): IconName | null {
  if (residency === "cold") return "snowflake";
  if (residency === "switched") return "swap";
  if (residency === "resident") return "loop";
  return null;
}
