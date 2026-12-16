/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */


/**
 * Auditoría 2026-12-15 (MA4): la pestaña de negociaciones enseñaba al
 * usuario códigos internos («send_threw», «token_issue_failed:…»). Aquí
 * cada causa conocida pasa a una frase con lo que puede hacer, y lo
 * desconocido a una frase genérica sin el código.
 *
 * Puro: sin React ni i18n; la pantalla pasa `t` con la clave devuelta.
 */

const OFFLINE = new Set(["send_failed", "peer_offline", "send_threw"]);

/** Fallo al proponer una negociación (negotiationService.proposeTo). */
export function proposeFailureKey(reason: string | undefined): string {
  if (reason === "contact_not_verified") return "negotiations.contactNotVerified";
  if (reason && OFFLINE.has(reason)) return "negotiations.peerOffline";
  if (reason === "no_send_fn") return "negotiations.notLinked";
  if (reason === "no_identity") return "nido.errors.noIdentity";
  if (reason === "empty_description") return "negotiations.emptyDescription";
  return "negotiations.sendFailed";
}

/** Fallo al pedir una tarea delegada (delegationService.requestTask). */
export function taskFailureKey(reason: string | undefined): string {
  if (reason === "contact_not_verified") return "tasks.contactNotVerified";
  if (reason === "disabled") return "tasks.taskDisabled";
  if (reason && OFFLINE.has(reason)) return "negotiations.peerOffline";
  if (reason === "no_send_fn") return "negotiations.notLinked";
  if (reason === "no_identity") return "nido.errors.noIdentity";
  if (reason === "bad_description") return "negotiations.emptyDescription";
  if (reason === "negotiation_not_accepted") return "tasks.negotiationNotAccepted";
  if (reason === "unsupported_scope") return "tasks.unsupportedScope";
  if (reason === "no_peer_signing_key") return "tasks.noPeerKey";
  if (reason?.startsWith("token_issue_failed")) return "tasks.tokenFailed";
  return "tasks.taskSendFailed";
}
