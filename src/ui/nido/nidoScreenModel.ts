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

/** MA13 (auditoría 2026-12-15): la hora como la escribe el teléfono (2:05 PM, 14:05). */
export function fmtTime(ts: number, lang: DisplayLang = "es"): string {
  return formatClock(new Date(ts), lang);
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

/** El mismo aparato por la misma Wi-Fi anuncia un puerto nuevo cada vez que abre NIDO: sustituye al anterior, que ya no contesta. */
export function withNearby(prev: string[], alias: string): string[] {
  if (prev.includes(alias)) return prev;
  const ip = (a: string) => /LAN:([\d.]+):\d+/i.exec(a)?.[1];
  const mine = ip(alias);
  return [...(mine ? prev.filter((a) => ip(a) !== mine) : prev), alias];
}
