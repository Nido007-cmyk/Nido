/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { READING_MAX_DP } from "./theme/layout";

export { READING_MAX_DP };

/**
 * La cuenta de «¿está el usuario al final de la conversación?» de la
 * pantalla de chat, fuera del componente para poder probarla.
 *
 * Es la MISMA cuenta que ya decidía si la lista sigue al último
 * mensaje mientras llega la respuesta (followBottom): a menos de
 * 120 px del final, estás al final. 0.1.108 (pedido del dueño,
 * 2026-11-16: «algo para irte en los chats hasta el final sin tener
 * que hacer scroll») le da a esa misma cuenta su segundo uso: el
 * botón flotante de ir al final aparece exactamente cuando
 * followBottom deja de seguir — un solo umbral, una sola fuente de
 * verdad, para que el botón y el auto-seguimiento nunca discrepen.
 */

/** Distancia al final por debajo de la cual se considera «al final». */
export const AWAY_FROM_BOTTOM_PX = 120;

/** Pixeles entre el borde inferior visible y el final del contenido (nunca negativa). */
export function distanceToBottomPx(args: {
  contentOffsetY: number;
  contentHeight: number;
  layoutHeight: number;
}): number {
  return Math.max(args.contentHeight - args.layoutHeight - args.contentOffsetY, 0);
}

/** ¿Está el usuario desplazado hacia arriba, lejos del final? */
export function isAwayFromBottom(distanceToBottom: number): boolean {
  return distanceToBottom >= AWAY_FROM_BOTTOM_PX;
}

/** La columna de NIDO en la conversación: el margen del mensaje, su avatar y el hueco hasta el texto. */
export const NIDO_COLUMN = { inset: 4, avatar: 36, gap: 9 } as const;
export const TO_BOTTOM_SIZE = 48;

/**
 * El botón de ir al final va en la columna de NIDO, donde no hay texto. A la
 * derecha tapaba palabras de la guía que se estaba leyendo: «Do not hit their
 * back» se veía «Do _ hit their back» (2026-12-23).
 */
export function toBottomLeft(gutter: number): number {
  return gutter + NIDO_COLUMN.inset + (NIDO_COLUMN.avatar - TO_BOTTOM_SIZE) / 2;
}

/** La última pregunta de la conversación, o -1: desde ella se lee su respuesta. */
export function lastQuestionIndex(messages: ReadonlyArray<{ role: string }>): number {
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i].role === "user") return i;
  return -1;
}

/**
 * Revisión senior (2026-12-08) · pantallas grandes. Con target 36,
 * Android 16 ignora `orientation: portrait` en pantallas de 600 dp o
 * más: en una tablet o un plegable abierto la app gira y la
 * conversación se estiraba a todo el ancho (líneas de ~180
 * caracteres en apaisado). Las apps líderes centran una columna de
 * lectura; aquí, la misma: el margen lateral crece lo justo para que
 * el contenido no pase de READING_MAX_DP, y en un teléfono (ancho
 * menor que la columna más los márgenes) queda el margen de siempre.
 */

export function readingGutter(windowWidth: number, baseGutter: number): number {
  if (!Number.isFinite(windowWidth) || windowWidth <= 0) return baseGutter;
  return Math.max(baseGutter, Math.floor((windowWidth - READING_MAX_DP) / 2));
}

/**
 * ¿Se enseñan solas las ideas para preguntar al abrir la app? Solo sobre un
 * chat vacío (0.1.157, tablet emulada): al reabrir NIDO la hoja tapaba media
 * respuesta, aunque fuera la guía de primeros auxilios que se estaba leyendo.
 * Ni cuando se entró por algo (una foto compartida, el widget, SOS): esperaban
 * debajo de la hoja, sin verse (tablet emulada, 2026-12-29).
 * Siguen a un toque en el menú y en la Biblioteca.
 */
export function showIdeasOnStart(o: { onboarding: boolean; restoredMessages: number; hidden: boolean; cameWithSomething: boolean }): boolean {
  return !o.onboarding && o.restoredMessages === 0 && !o.hidden && !o.cameWithSomething;
}
