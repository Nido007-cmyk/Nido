/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Constantes, tipos y ayudas de módulo de NidoScreen, sin estado de React.
 */



export const ERROR_RED = "#F87171";

export type Tab = "chats" | "contactos" | "enlace" | "negociaciones" | "packs";

export function fmtTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/**
 * DIAL-ROLE-2026-10-11: cuánto espera la tablet que "escucha" a que la otra
 * llame antes de llamar ella misma al tocar Conectar.
 */
export const LISTENER_WAIT_MS = 8000;
/** Tope de espera si el otro ya está llamando (handshake a medias). */
export const LISTENER_MAX_WAIT_MS = 30000;

/** WIFI-UX-2026-10-11: espera máxima a que aparezca el anuncio Wi-Fi del otro. */
export const LAN_DISCOVERY_WAIT_MS = 6000;
