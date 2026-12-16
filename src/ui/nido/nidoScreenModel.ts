/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Constantes, tipos y ayudas de módulo de NidoScreen, sin estado de React.
 */



import type { IconName } from "../components/icons/iconRegistry";

/**
 * Aviso de la pantalla NIDO: texto y, si hace falta, un icono al lado
 * (nunca un emoji dentro de la cadena traducida).
 */
import { formatClock, type DisplayLang } from "../../utils/safeFormat";
export type NidoNotice = { text: string; icon?: IconName };
export type NoticeSetter = (text: string | null, icon?: IconName) => void;

export type OutStatus = "queued" | "sent" | "delivered" | "failed";

/**
 * N6 §10: icono de cada estado saliente, junto a su palabra. 'sent' usa
 * un icono NEUTRO (reloj) y NUNCA el check: el único check inequívoco de
 * éxito es el de 'delivered'.
 */
export const OUT_STATUS_ICON: Record<OutStatus, IconName> = {
  queued: "clock",
  sent: "clock",
  delivered: "check",
  failed: "warning",
};

export type Tab = "chats" | "contactos" | "enlace" | "negociaciones" | "packs";

/** MA13 (auditoría 2026-12-15): la hora en el formato del idioma (2:05 PM en inglés). */
export function fmtTime(ts: number, lang: DisplayLang = "es"): string {
  const d = new Date(ts);
  if (lang === "en") return formatClock(d, "en");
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
