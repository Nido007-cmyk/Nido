/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Las dos decisiones de prewarm.ts que miran el texto y la conversación: si merece la pena y qué se lee. */
import { classifyIntent } from "../../agent/loop/intent";
import { llamaEngine } from "../../inference/LlamaEngine";
import { getPersonality } from "../../constants/personalities";
import { MODEL_CATALOG } from "../../models/manifest";
import { getAdaptiveRoutingEnabled, getCustomSystemPrompt, getMaxTokens, getPersonalityId } from "../../models/settings";
import { chatPublicPrefix, chatTurnPrefix, type ConversationHistory } from "../../rag/pure";
import { expectedTurnShape, usualTurnShape } from "../../rag/turnShape";
import { isEmergencySituation, isHealthQuestion } from "../../routing/emergencyGate";
import { classifyTask } from "../../routing/classify";

/**
 * ¿Acabará en el modelo? Una emergencia o una pregunta de salud van a su guía, y
 * una orden la cumple el código: ahí el modelo ni hace falta ni debe estorbar.
 */
export function draftNeedsModel(draft: string): boolean {
  const text = draft.trim();
  if (isEmergencySituation(text) || isHealthQuestion(text)) return false;
  if (classifyTask(text) === "greeting") return false;
  return classifyIntent(text) === "conversar";
}

/** Lee lo que irá delante de la próxima pregunta. Devuelve cómo acabó (LlamaEngine.primeTurn). */
export async function readTurnAhead(draft: string, history: ConversationHistory, signal: AbortSignal): Promise<"done" | "stopped" | "skipped"> {
  const info = llamaEngine.getModelInfo();
  if (!info || !llamaEngine.hasEmbeddedChatTemplate()) return "skipped";
  const model = MODEL_CATALOG.find((m) => m.filename === info.filename);
  // La ruta adaptativa arma sin plantilla los modelos que no la declaran: ese texto es otro.
  if (!model?.capabilities?.usesChatTemplate && (await getAdaptiveRoutingEnabled())) return "skipped";
  const [maxTokens, style, custom] = await Promise.all([getMaxTokens(), getPersonalityId(), getCustomSystemPrompt()]);
  const own = style === "custom";
  const systemPrompt = own ? custom : getPersonality(style).systemPrompt;
  // En la primera pregunta no hay conversación que perder: se empieza ya, que casi todo es texto fijo.
  const shape = expectedTurnShape(draft) ?? ((history.turns?.length ?? 0) === 0 ? usualTurnShape() : null);
  if (!shape) return "skipped";
  const messages = chatTurnPrefix({
    systemPrompt,
    history,
    sources: shape.sources,
    budget: { nCtx: info.nCtx, reserveGeneration: Math.max(maxTokens, model?.capabilities?.minGenerationTokens ?? 0) },
    currentTokens: shape.currentTokens,
  });
  if (signal.aborted) return "stopped";
  return llamaEngine.primeTurn({ messages, ...(own ? {} : { publicPrefix: chatPublicPrefix(systemPrompt) }), signal });
}
