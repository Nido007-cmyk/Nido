/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Cuánto de la conversación se le cuenta al modelo tal cual; lo de antes va en el resumen. */
import type { ConversationTurn } from "../../rag/pure";
import { stripThinking } from "../../services/thinking";

export const VERBATIM_MESSAGE_COUNT = 6;

/** Cada cuántos mensajes avanza esa ventana. */
const VERBATIM_STEP = 4;

/**
 * Desde qué mensaje se le cuenta al modelo la conversación tal cual: siempre
 * los últimos VERBATIM_MESSAGE_COUNT como mínimo. Avanza de VERBATIM_STEP en
 * VERBATIM_STEP y no en cada turno, porque al correrse cambia el principio
 * de lo que el modelo ya había leído y hay que volver a leer la conversación
 * entera. El resumen llega justo hasta aquí: nada queda sin contar.
 */
export function verbatimStart(count: number): number {
  return Math.floor(Math.max(0, count - VERBATIM_MESSAGE_COUNT) / VERBATIM_STEP) * VERBATIM_STEP;
}

/** Los últimos mensajes, tal como se le cuentan al modelo (sin el razonamiento de las respuestas). */
export function verbatimTurns(messages: readonly { role: "user" | "assistant"; text: string }[]): ConversationTurn[] {
  return messages
    .slice(verbatimStart(messages.length))
    .map((m) => ({ role: m.role, text: m.role === "assistant" ? stripThinking(m.text) : m.text }));
}
