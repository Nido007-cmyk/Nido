/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Mapas sin red: en qué punto está el GPS, en una palabra, para que la
 * pantalla diga una sola cosa clara (pedir permiso, encender el GPS,
 * buscando satélites, posición lista). Lógica pura, sin el módulo nativo.
 */

export type PermissionState = "unknown" | "granted" | "approximate" | "denied" | "blocked";

export type StartResult = "started" | "no-permission" | "approximate-only" | "no-gps" | "error" | "unavailable" | null;

export type GeoStatus =
  /** Aún no se ha preguntado ni se sabe. */
  | "checking"
  /** Falta el permiso: la pantalla ofrece pedirlo. */
  | "need-permission"
  /** La persona dijo «no volver a preguntar»: solo se puede en Ajustes. */
  | "blocked"
  /** Solo hay permiso de ubicación aproximada: el GPS no da posición así. */
  | "approximate-only"
  /** El GPS del teléfono está apagado. */
  | "gps-off"
  /** El aparato no tiene GPS. */
  | "no-gps"
  /**
   * B-18: este build no trae el módulo nativo del GPS y la brújula. No es
   * que el teléfono no tenga GPS: decirlo así sería falso.
   */
  | "unavailable"
  /** GPS encendido, esperando el primer fijo. */
  | "searching"
  /** Hay un fijo, pero es el último conocido (aún sin uno nuevo). */
  | "last-known"
  /** Posición en directo. */
  | "live"
  | "error";

/** Un fijo con más de esto ya no se anuncia como «en directo». */
export const LIVE_FIX_MAX_AGE_MS = 30_000;

export function geoStatusOf(input: {
  permission: PermissionState;
  start: StartResult;
  gpsEnabled: boolean | null;
  hasFix: boolean;
  fixLive: boolean;
  /** Antigüedad del fijo en ms; sin ella se cree la bandera `live`. */
  fixAgeMs?: number | null;
}): GeoStatus {
  const { permission, start, gpsEnabled, hasFix, fixLive, fixAgeMs } = input;
  if (start === "unavailable") return "unavailable";
  if (start === "no-gps") return "no-gps";
  if (permission === "unknown") return "checking";
  if (permission === "blocked") return "blocked";
  if (permission === "denied" || start === "no-permission") return "need-permission";
  if (permission === "approximate" || start === "approximate-only") return "approximate-only";
  if (start === "error") return "error";
  if (gpsEnabled === false) return "gps-off";
  // M-1 (caza de errores de la casa, 2026-12-16): un fijo viejo no es
  // «en directo» aunque su bandera diga live: la bandera nace con el
  // fijo y no caducaba nunca.
  if (hasFix) return fixLive && (fixAgeMs == null || fixAgeMs <= LIVE_FIX_MAX_AGE_MS) ? "live" : "last-known";
  return "searching";
}

type AndroidResult = "granted" | "denied" | "never_ask_again" | undefined;

/**
 * Lo que devuelve PermissionsAndroid.requestMultiple para la precisa y la
 * aproximada, en un estado. «No volver a preguntar» en la precisa sin la
 * aproximada concedida es «bloqueado» (solo Ajustes lo arregla).
 */
export function permissionFromAndroid(fine: AndroidResult, coarse: AndroidResult): PermissionState {
  if (fine === "granted") return "granted";
  if (coarse === "granted") return "approximate";
  if (fine === "never_ask_again" || coarse === "never_ask_again") return "blocked";
  return "denied";
}

/**
 * B-6: al volver a primer plano el permiso se relee con
 * PermissionsAndroid.check, que solo sabe «dado» o «no dado»: un
 * «no volver a preguntar» se lee como «denegado». Esa relectura no
 * pisa el «bloqueado» que dio la última petición; solo lo cambia un
 * permiso dado (la persona lo activó en Ajustes).
 */
export function rereadPermission(previous: PermissionState, fresh: PermissionState): PermissionState {
  return previous === "blocked" && fresh === "denied" ? "blocked" : fresh;
}

/** Precisión «humana»: redondea para no prometer más de lo que hay. */
export function roundedAccuracyM(accuracyM: number): number {
  if (!Number.isFinite(accuracyM) || accuracyM < 0) return Number.NaN;
  if (accuracyM < 10) return Math.max(1, Math.round(accuracyM));
  if (accuracyM < 100) return Math.round(accuracyM / 5) * 5;
  return Math.round(accuracyM / 10) * 10;
}
