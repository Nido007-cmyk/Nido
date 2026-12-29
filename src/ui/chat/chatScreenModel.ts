/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Tipos y ayudas de módulo de ChatScreen, sin estado de React.
 */

import * as FileSystem from "expo-file-system/legacy";
import { RetrievedChunk } from "../../rag/retrieve";
import type { ConversationTurn } from "../../rag/pure";
import { stripThinking } from "../../services/thinking";
import { MODEL_CATALOG, REQUIRED_MODELS, CatalogModel } from "../../models/manifest";
import { assetPath } from "../../models/modelTrust";
import { defaultLlmForDevice } from "../../models/defaultModel";
import { getActiveModelId } from "../../models/settings";
import { ResearchProgress } from "../../services/orchestrator";
import { type GroundingStatus } from "../../rag/grounding";
import { type SentenceProvenance } from "../../rag/provenance";
import { type EvidenceCardData } from "../../rag/evidenceCard";
import { type NumberConflict } from "../../rag/sourceCheck";
import type { Place } from "../../maps/places";
import { getCrashReport } from "ram-monitor";

/** El informe de cierres de Android, leído una vez por proceso (barato y no cambia mientras corre). */
let crashReportCache: ReturnType<typeof getCrashReport> | undefined;
export function crashReportOnce(): ReturnType<typeof getCrashReport> {
  if (crashReportCache === undefined) {
    try {
      crashReportCache = getCrashReport();
    } catch {
      crashReportCache = null;
    }
  }
  return crashReportCache;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  citations?: RetrievedChunk[];
  /** Honest no-result flag (2026-09-28): retrieval was attempted and
   * returned zero chunks. In-memory only — not persisted to the session
   * store (a reloaded session shows the text without re-rendering the
   * note). */
  noSourcesFound?: boolean;
  /**
   * RAG-GROUNDING 2026-10-11: resultado de verificar la respuesta contra las
   * fuentes (grounding.ts). La cabecera de fuentes lo muestra para no dar a
   * entender que una respuesta está respaldada cuando no lo está.
   */
  grounding?: GroundingStatus;
  stopped?: boolean;
  timedOut?: boolean;
  /**
   * La respuesta quedó a medias y así consta en el historial: el proceso
   * murió a mitad de la generación (2026-10-30, prueba física del dueño).
   * Al reabrir, la burbuja enseña el texto parcial con su aviso, o solo el
   * aviso si no llegó ningún token. Ver chatHistory.addAssistantDraft.
   */
  interrupted?: boolean;
  /**
   * Auditoría 0.1.79: la respuesta falló. Antes era texto que empezaba por
   * «Error:» (en inglés técnico, y se mandaba al modelo como si fuera una
   * respuesta suya). En memoria; no se guarda en el historial.
   */
  failed?: boolean;
  /** Cuándo empezó (para saber por qué se cortó, si se cortó). */
  createdAt?: number;
  feedback?: "up" | "down" | null;
  /** Cierre Play (tanda 2): la respuesta fue marcada con «Reportar»; se restaura de answer_reports al reabrir. */
  reported?: boolean;
  /** 0.1.55: "Call" buttons under an emergency-number answer (verified facts). */
  calls?: Array<{ value: string; label: string; tel: string }>;
  /** «Ver en el mapa» bajo la respuesta (2026-12-22). `at` null: el mapa, sin un punto. En memoria. */
  map?: { at: Place | null };
  /** 0.1.59: answer shown verbatim from this NIDO Essentials guide chunk ("Open the full guide"). */
  guideChunkId?: string;
  /** 0.1.61: where each sentence comes from (src/rag/provenance.ts). CM-1: ahora se persiste en chat_messages y se restaura al reabrir. */
  provenance?: SentenceProvenance[];
  /**
   * Programa bounty, tanda 1: la tarjeta de evidencia primero
   * (src/rag/evidenceCard.ts) — la fuente principal y su frase que
   * mejor responde, pintada encima de la respuesta. En memoria, como
   * provenance: una sesión reabierta enseña el texto y sus fuentes
   * como siempre, sin la tarjeta.
   */
  evidenceFirst?: EvidenceCardData;
  /**
   * Programa bounty, tanda 8: las contradicciones de cifras contra
   * las fuentes (src/rag/sourceCheck.ts), que SourceFootnotes enseña
   * citando la frase de la fuente. Solo se calculan en la ruta
   * «unverified», donde las cifras llegan sin el juicio de la tanda 1.
   * En memoria, como evidenceFirst.
   */
  numberConflicts?: NumberConflict[];
}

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
export function verbatimTurns(messages: readonly Message[]): ConversationTurn[] {
  return messages
    .slice(verbatimStart(messages.length))
    .map((m) => ({ role: m.role, text: m.role === "assistant" ? stripThinking(m.text) : m.text }));
}

export function researchStageLabel(p: ResearchProgress, t: { (key: string): string; (key: string, opts: Record<string, unknown>): string }): string {
  if (p.stage === "decomposing") return t("chatScreen.research.decomposing");
  if (p.stage === "researching") {
    return t("chatScreen.research.researching", {
      index: (p.subQuestionIndex ?? 0) + 1,
      count: p.subQuestionCount ?? 1,
    });
  }
  return t("chatScreen.research.synthesizing");
}

export async function resolveActiveModel(kind: "llm" | "embedding"): Promise<CatalogModel> {
  const activeId = await getActiveModelId(kind);
  // RAM-aware default for the LLM kind (0.5B on low-RAM devices); the
  // required embedding for the embedding kind. Matches what the setup
  // wizard installs (see defaultLlmForDevice).
  const fallback =
    kind === "llm" ? defaultLlmForDevice() : REQUIRED_MODELS.find((m) => m.kind === kind)!;
  if (!activeId) return fallback;
  // NIDO: only curated-catalog models exist — the Hugging Face browser was
  // removed (it leaked search interests over the network).
  const found = MODEL_CATALOG.find((m) => m.id === activeId && m.kind === kind);
  if (!found) {
    console.warn(`[ChatScreen] active ${kind} model "${activeId}" not found, using ${fallback.id}`);
    return fallback;
  }
  // D-07: the catalog entry can outlive its file (deleted outside the
  // app's own delete path, a restore that didn't bring it back). Handing
  // it to the chat sends the load at a file that isn't there; fall back
  // to the kind's default instead. Existence only — trust in the bytes
  // is asserted on the load path itself (assertTrustedForLoad).
  const info = await FileSystem.getInfoAsync(assetPath(found)).catch(() => null); // silencio-justificado: si la comprobación de existencia falla, el modelo se trata como ausente y manda el de por defecto; no hay nada que registrar que el fallback no diga ya
  if (!info?.exists) {
    console.warn(`[ChatScreen] active ${kind} model "${activeId}" is not on disk, using ${fallback.id}`);
    return fallback;
  }
  return found;
}

/**
 * Fase 2 (reapertura del defecto, 2026-11-08): el error de carga lleva
 * el motor que falló. La tarjeta anterior enseñaba el primer rechazo
 * de la pareja cargada en Promise.all sin decir de cuál venía — y si
 * el que fallaba era el motor de búsqueda, la tarjeta culpaba igual a
 * «este modelo». El prefijo queda fuera de las palabras del patrón de
 * memoria del diagnóstico (modelLoadDiagnosis), para que la clase —
 * memoria, corrupción, ausencia — siga saliendo del mensaje original.
 */
export function embeddingLoadFailureNote(label: string, message: string): string {
  return `Search model (${label}) failed to load: ${message}`;
}

export function llmLoadFailureNote(label: string, message: string): string {
  return `Chat model (${label}) failed to load: ${message}`;
}
