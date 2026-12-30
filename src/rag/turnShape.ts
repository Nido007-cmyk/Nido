/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Con qué forma llegará la próxima pregunta al modelo, para leer por adelantado
 * lo que irá delante (LlamaEngine.primeTurn). El final del mensaje de sistema
 * cambia según haya fuentes o no, y eso se sabe tras buscarlas: aquí se espera
 * lo mismo que la vez anterior. Equivocarse solo cuesta leerlo entonces.
 *
 * Guarda la forma y una cuenta, nunca texto de la persona.
 */
import { classifyTask, isRetrievalIrrelevant } from "../routing/classify";
import { defaultTokenCounter } from "../agent/loop/contextBudget";
import type { TurnSources } from "./pure";

export interface TurnShape {
  sources: TurnSources;
  /** Lo que ocupó la pregunta con sus fuentes. */
  currentTokens: number;
}

/** Cuatro fuentes de las guías y una pregunta: la forma corriente mientras no se ha visto ninguna. */
const USUAL: Record<TurnSources, TurnShape> = {
  sources: { sources: "sources", currentTokens: 900 },
  none: { sources: "none", currentTokens: 120 },
  plain: { sources: "plain", currentTokens: 120 },
};

const seen: Partial<Record<TurnSources, TurnShape>> = {};
let lastSearched: TurnSources = "sources";

/** Apunta la forma de un turno que acaba de armarse. */
export function noteTurnShape(sources: TurnSources, messages: readonly { content: string }[]): void {
  const current = messages[messages.length - 1];
  if (!current) return;
  seen[sources] = { sources, currentTokens: defaultTokenCounter(current.content) };
  if (sources !== "plain") lastSearched = sources;
}

/** «Escribe un…» todavía puede acabar en cuento o en pregunta: hasta aquí no se apuesta. */
export const SHAPE_MIN_CHARS = 24;

/**
 * La forma esperada para lo que se está escribiendo, o null si aún no se sabe.
 * Apostar pronto sale caro: leer con la forma equivocada borra la conversación
 * que el modelo ya tenía leída, y al enviar hay que leerla otra vez.
 */
export function expectedTurnShape(draft: string): TurnShape | null {
  const plain = isRetrievalIrrelevant(classifyTask(draft));
  if (!plain && draft.trim().length < SHAPE_MIN_CHARS) return null;
  const sources: TurnSources = plain ? "plain" : lastSearched;
  return seen[sources] ?? USUAL[sources];
}

/** La de la última pregunta que buscó en las guías. */
export const usualTurnShape = (): TurnShape => seen[lastSearched] ?? USUAL[lastSearched];

/** Solo pruebas. */
export function resetTurnShape(): void {
  delete seen.sources;
  delete seen.none;
  delete seen.plain;
  lastSearched = "sources";
}
