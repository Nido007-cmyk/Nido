/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * agentLoop.ts - NIDO: el bucle pensar → actuar → observar.
 *
 * Por cada mensaje del usuario:
 * 1. Se clasifica la intención (conversar | recordar | actuar).
 * 2. Se inyecta la memoria persistente (hechos, preferencias, personas,
 *    diario reciente) en el system prompt.
 * 3. El motor genera; si emite bloques ```tool con llamadas válidas,
 *    se validan contra el manifiesto y se ejecutan (dispatcher).
 * 4. Las observaciones vuelven al contexto y el motor continúa,
 *    hasta responder sin herramientas o agotar maxSteps.
 *
 * Diseño: módulo PURO. No importa el motor de inferencia ni el almacén
 * de memoria (ambos tocan módulos nativos y romperían los tests); la app
 * los inyecta en `AgentLoopOptions`. En producción el motor es llamaEngine
 * y la memoria es `snapshot()` de `../memory/memoryStore`. Ninguna
 * herramienta toca la red.
 */

import { durationLabel } from "../instant/clock";
import { gateActionClaims } from "./actionClaims";
import { durationWithoutTime, expandReminders, multiReminderText } from "./reminderMulti";
import { normalizeForRouting } from "./routingText";
import { readNumbers } from "./numberReading";
import { estimateTokens } from "./contextBudget";
import type { ChatMessageInput } from "../../inference/LlamaEngine";
import {
  dispatchToolCallDetailed,
  type DispatchOptions,
} from "../tools/dispatcher";
import {
  extractContactAction,
  runContactAction,
} from "./contactRouter";
import { agentFallbackText, type FallbackLang } from "./fallbackText";
import {
  askNumberReading,
  choiceQuestionText,
  extractToolAction,
  settleSharedLang,
  onDay,
  reminderWhen,
  reminderRepeatWhen,
  notePendingReminderAsk,
  clearPendingReminderAsk,
  clearPendingStarter,
  choiceTurnKind,
  resolveChoiceReply,
  routerMessage,
  invalidWhenMessage,
  runToolAction,
  toolForAction,
  type RouterLang,
  type ToolAction,
  type ToolRouterDeps,
} from "./toolRouter";
import { asksAbout, classifyIntent } from "./intent";
import { matchCanned } from "./cannedResponses";
import { recordInferenceEvent } from "../../inference/telemetry";
import { isFactualQuestion } from "../../rag/grounding";
import { generateToolCallJson } from "./toolCallJson";
import { extractRememberFact } from "./rememberRouter";
import { actionLog } from "../actionLog";
import {
  getToolPermissionsUnreadableKind,
  isToolDisabled,
  toolOffReason,
} from "../tools/toolPermissions";
import type { LabeledContent } from "../policy/policyEngine";
import { wrapUntrusted } from "../policy/policyEngine";
import type { AgentEngine, MemoryFactsLike, AgentLoopOptions, AgentToolUse, AgentLoopResult, AgentRouting, RoutingTrace } from "./agentLoopTypes";
import { parseToolCallsDetailed, parseToolCalls, stripToolBlocks } from "./toolCallParsing";
import type { ParsedToolCall, ParsedToolCallsDetailed } from "./toolCallParsing";
import { continuationDirective, repairDirective, buildSystemPrompt, buildSystemPromptParts, graduatedMemoryTexts, estimatePromptTokens, assertPromptBudget, adaptiveNPredict, agentGenerationTimeoutMs } from "./agentPrompt";
import { stripEchoedInstruction, stripToolNarration, finalizeResponse, appendMutationConfirmation } from "./agentResponseCleanup";

export { type AgentEngine, type MemoryFactsLike, type AgentLoopOptions, type AgentToolUse, type AgentLoopResult, type AgentRouting, type ParsedToolCall, type ParsedToolCallsDetailed, parseToolCallsDetailed, parseToolCalls, stripToolBlocks, buildSystemPrompt, buildSystemPromptParts, estimatePromptTokens, assertPromptBudget, adaptiveNPredict, agentGenerationTimeoutMs, stripEchoedInstruction, stripToolNarration, finalizeResponse, appendMutationConfirmation };

/**
 * 0.1.24 (auditoría de alcanzabilidad, H-7): gatillos «no olvides» en
 * los tres idiomas — las mismas formas que rememberRouter reconoce
 * como petición de recuerdo. El slot de hecho los usa para decidir
 * si un hecho con solo día de semana también merece aviso (ver el
 * slot): sin el gatillo explícito, un hecho con día («los viernes
 * hay mercado») NO crea recordatorio, como hasta hoy.
 */
const FORGET_TRIGGER_RE = /no (?:te )?olvides|don['’]?t forget|n[aã]o (?:se )?esque[cç]a/i;

/**
 * R-06 P2 (ronda física de la 0.1.68): forma de pregunta, en el sentido
 * ancho — signos de interrogación o arranque interrogativo (es/en/pt,
 * el mismo vocabulario de INTERROGATIVE_START_RE en actionRouter.ts).
 * Una orden con forma de pregunta («¿puedes llamarme a las 8?») también
 * la tiene: por eso la forma sola no basta para desviar un turno que
 * acabó en respaldo (ver agentExitNeedsGroundingNet).
 */
const QUESTION_START_RE =
  /^\s*[¿¡]?\s*(?:c[óo]mo|qu[ée]|qui[ée]n(?:es)?|cu[áa]ndo|d[óo]nde|cu[áa]l(?:es)?|por\s*qu[ée]|how|what|who|whom|when|where|which|why|como|qual|quais|quando|onde|quem)(?![\p{L}])/iu;

export function hasQuestionShape(text: string): boolean {
  const t = (text ?? "").trim();
  if (!t) return false;
  return /[¿?]/.test(t) || QUESTION_START_RE.test(t);
}

/**
 * R-06 P2 (ronda física de la 0.1.68): la red a la salida del agente.
 * El loop no tiene búsqueda en la base de conocimiento, ni puertas de
 * fundado, ni «no lo sé» determinista: una pregunta de conocimiento que
 * un patrón del clasificador cuele a esta rama (la trampa de «qué hora
 * es» de la ronda; la siguiente será otra) sale inventada o con un
 * «no supe qué acción hacer» ante una pregunta que el documento del
 * usuario sí responde. Esta es la decisión, pura y compartida entre
 * ChatScreen y los tests de composición: ¿el turno salió del loop sin
 * que se resolviera nada, ante una pregunta?
 *
 * Condiciones, todas a la vez:
 * - salió por el modelo (routing.route === "model"): las salidas
 *   deterministas («fixed», memoria, plantillas) no se tocan;
 * - ninguna herramienta se ejecutó (toolUses vacío): un turno que
 *   mutó algo — o que leyó algo: notas, contactos, la hora del
 *   aparato — pasa intacto, su respuesta ya tiene suelo;
 * - la consulta tiene forma de pregunta y:
 *   - si el loop sirvió su prosa (sin respaldo), basta la forma: esa
 *     prosa es la que inventó la cita de la ronda;
 *   - si el loop acabó en un texto de respaldo («no supe qué acción
 *     hacer», «no entendí»), solo se desvía cuando la pregunta es de
 *     hechos (isFactualQuestion): una orden con forma de pregunta que
 *     no se pudo ejecutar conserva su fracaso honesto, pero una
 *     pregunta de hechos con ese texto es un desvío mal clasificado
 *     por definición, y la red de chat es su sitio.
 *
 * Adversaria H-06 (2026-11-01): la rama de prosa tiene UNA exención, y
 * se gana por la FORMA del turno, nunca por lo que el modelo escribió.
 * El loop inyecta la memoria guardada en el prompt: ante un turno que
 * el llamador rutó como memoria — classifyIntent dijo «recordar», o la
 * sonda de memoria lo subió con hit (la snapshot probó que el dato
 * guardado existe) — la prosa sin herramientas puede estar respondiendo
 * a ESE suelo, no inventando sin suelo. Desviarla la re-responde un
 * pipeline que no ve la memoria: la red castigaba justo las preguntas
 * para las que la memoria existe. El testigo (memoryTurn) lo calcula
 * el llamador desde su decisión de ruta, anterior a la generación: ni
 * el texto de la respuesta ni nada que el modelo diga puede fabricarlo.
 * La exención es SOLO de la rama de prosa: un respaldo no es una
 * respuesta de memoria que salvar (es el aviso de fallo del propio
 * loop) y sigue cayendo por la regla de hechos, lleve el testigo o no.
 * Y la red sigue sin juzgar CONTENIDO: si el modelo lee mal un hecho
 * guardado que tenía delante, ese error es de la familia ordinaria del
 * modelo — la exactitud literal de las formas canónicas ya es trabajo
 * de la capa determinista (answerMemoryQuery cita el hecho); desviar
 * no lo corrige, porque el pipeline de chat tampoco ve la memoria.
 */
export function agentExitNeedsGroundingNet(
  result: AgentLoopResult,
  query: string,
  memoryTurn = false
): boolean {
  if (result.toolUses.length > 0) return false;
  const routing = result.routing;
  if (!routing || routing.route !== "model") return false;
  // Lo que pregunta por algo del mundo o de un documento nunca fue una orden.
  if (routing.fallback) return isFactualQuestion(query) || asksAbout(query);
  if (memoryTurn) return false;
  return hasQuestionShape(query);
}

const DEFAULT_MAX_STEPS = 3;

/**
 * T-10 (0.1.99, M-16): máximo de llamadas DESPACHADAS por generación.
 * maxSteps acotaba rondas, no llamadas: una sola generación con 30
 * bloques despachaba 30 veces. 10 cubre de sobra cualquier turno
 * legítimo (las generaciones reales traen 1–3) y corta la ráfaga.
 */
export const MAX_TOOL_CALLS_PER_GENERATION = 10;

/** Tope de una observación y de cada pieza del contexto de política. */
const OBSERVATION_MAX_CHARS = 2000;

/** M2-2026-10-06: truncar a ~2000 chars (un read_note gigante, etc.). */
function truncateObservation(result: string): string {
  return result.length > OBSERVATION_MAX_CHARS ? result.slice(0, OBSERVATION_MAX_CHARS) + "…[truncado]" : result;
}

/**
 * Clave canónica de argumentos (M-16): JSON con las claves ordenadas
 * en profundidad, para que el orden de las claves no esconda una
 * llamada repetida.
 */
function canonicalArgsKey(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalArgsKey).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalArgsKey(v)}`).join(",")}}`;
}

/** Tope total del contexto de política acumulado en un turno (m-27). */
const POLICY_CONTEXT_MAX_CHARS = 20_000;

/**
 * T-10 (0.1.99, m-27): entrada del contexto de política para un
 * resultado de herramienta, con el mismo tope por pieza que las
 * observaciones que ve el modelo. Hasta la 0.1.98 el contexto guardaba
 * resultados enteros sin tope propio: crecía cuadrático dentro del
 * turno e inflaba los falsos positivos del motor de políticas.
 * Declarado: truncar podría esconder una frase de inyección más allá
 * del carácter 2.000 — irrelevante, porque el modelo tampoco ve más
 * allá en la observación gemela.
 */
export function policyContextEntry(result: string, name: string): LabeledContent {
  return { source: "tool_result", content: truncateObservation(result), origin: name };
}

function pushPolicyContext(context: LabeledContent[], result: string, name: string): void {
  context.push(policyContextEntry(result, name));
  let total = context.reduce((acc, item) => acc + item.content.length, 0);
  while (total > POLICY_CONTEXT_MAX_CHARS && context.length > 1) {
    total -= context[0].content.length;
    context.shift();
  }
}

/**
 * Auditoría 0.1.146 (A-03): guarda un recordatorio secundario (el que
 * acompaña a una persona o a un dato con fecha) sin dejar que un fallo
 * de la base salga del turno. Devuelve null si no se pudo guardar y lo
 * apunta en el registro de acciones, como la rama principal.
 */
async function saveReminderSafely<R extends { id: string; text: string }>(
  save: (r: { text: string; dueAt: string; repeat: "year" | null }) => Promise<{ reminder: R; created: boolean }>,
  input: { text: string; dueAt: string; repeat: "year" | null }
): Promise<R | null> {
  try {
    const { reminder, created } = await save(input);
    // Auditoría 2026-12-15 (MF12): «deshacer» solo apunta a lo creado ahora.
    actionLog.record("create_reminder", "executed", false, created ? { kind: "reminder", id: reminder.id } : undefined);
    return reminder;
  } catch (e) {
    actionLog.record("create_reminder", "failed");
    console.warn("[agent] could not save reminder:", (e as Error)?.message ?? e);
    return null;
  }
}

export async function runAgentLoop(
  userText: string,
  options: AgentLoopOptions
): Promise<AgentLoopResult> {
  const trace: RoutingTrace = { modelCalled: false, modelTools: [], retry: null, fallback: null, malformed: 0 };
  // 0.1.42: todas las vías deterministas (y el modelo) leen el texto sin
  // muletillas ni espacios de más (ver routingText.ts).
  const core = await runAgentLoopCore(normalizeForRouting(userText), options, trace);
  const result = trace.memoryUnreadable
    ? {
        ...core,
        response: `${core.response}${routerMessage("memoryUnreadable", options.lang === "en" || options.lang === "pt" ? options.lang : "es")}`,
      }
    : core;
  // Las vías deterministas se nombran por la herramienta que usaron (su
  // primera toolUse); sin herramienta (plantillas, preguntas de elección,
  // «¿a qué hora?») son «fixed». Si el modelo generó, la vía es «model»
  // aunque además haya corrido una herramienta: la eligió el modelo.
  const route = trace.modelCalled ? "model" : (result.toolUses[0]?.name ?? "fixed");
  return {
    ...result,
    routing: {
      route,
      modelTools: trace.modelTools,
      retry: trace.retry,
      fallback: trace.fallback,
      ...(trace.malformed > 0 ? { malformedToolBlocks: trace.malformed } : {}),
      ...(trace.memoryUnreadable ? { memoryUnreadable: true as const } : {}),
    },
  };
}

async function runAgentLoopCore(
  userText: string,
  options: AgentLoopOptions,
  trace: RoutingTrace
): Promise<AgentLoopResult> {
  const { engine, handlers, maxSteps = DEFAULT_MAX_STEPS } = options;
  // H5-2026-10-06: nPredict adaptativo. Con un sistema de ~1790 tokens y
  // nPredict=2048, solo quedan ~258 tokens para memoria+query+herramientas
  // (acantilado de presupuesto). Se calcula por paso según lo disponible.
  const maxNPredict = options.nPredict ?? 512;
  // Lote 0.1.132 (C-1): en la vía sin persona la clasificación
  // va sin rellenos, como la extracción guardada de abajo
  // (L-23): clasificar no puede anular lo pendiente del
  // usuario como efecto lateral.
  const intent = classifyIntent(userText, { fills: !options.restrictFastPathsToHandlers });
  const uiLang: FallbackLang = options.lang ?? "es";
  /**
   * NEVER-SILENT 2026-10-11: antes, si el modelo no producía nada usable,
   * se respondía "Listo." aunque no se hubiera hecho nada. Ahora: si alguna
   * herramienta corrió, se muestra su resultado tal cual (es texto para el
   * usuario); si no, un "no entendí" honesto en su idioma.
   */
  const safeFallback = (): string => {
    const last = toolUses[toolUses.length - 1];
    if (last && last.result.trim()) return last.result.trim();
    trace.fallback = "notUnderstood";
    return agentFallbackText("notUnderstood", uiLang);
  };

  // P2.2-2026-10-08: canned responses for high-confidence intents. Pure
  // greetings, identity questions and capability questions have zero
  // ambiguity — serving them from templates skips a full 0.5B generation
  // (latency + battery) with exact bilingual quality. Anchored whole-message
  // matching only, so "hola, recuérdame comprar pan" falls through to the
  // normal pre-routers below. Marked deterministic: true (never presented
  // as model output).
  const canned = matchCanned(userText);
  if (canned) {
    // P2.4: the canned path is still telemetry-visible (deterministic: true)
    // so preset/coverage stats never confuse templates with generations.
    recordInferenceEvent({
      ts: Date.now(),
      modelId: null,
      taskType: "agent-loop",
      deterministic: true,
      promptChars: userText.length,
      promptTokensEst: estimateTokens(userText) - 50,
      completionTokens: 0,
      ttftMs: 0,
      totalMs: 0,
      tokensPerSec: null,
      stopReason: "completed",
      nPredict: 0,
    });
    return {
      response: canned.text,
      intent,
      toolUses: [],
      deterministic: true,
    };
  }

  // BUG-4-2026-10-06 (root cause fix): pre-router determinístico para
  // intents explícitos de memoria. Si el usuario dice "recuerda que X"
  // con un patrón claro, extraemos X y lo guardamos DIRECTAMENTE sin
  // pasar por el modelo. Esto hace la persistencia system-driven en vez
  // de agent-driven, eliminando la clase de fallo donde el modelo 0.5B
  // responde "Listo" sin generar el tool call.
  //
  // BUG-4b-2026-10-07: el pre-router debe ser AGNÓSTICO al intent.
  // Un mensaje como "Remember that X... remind me in time" clasifica
  // como "actuar" (por "remind me") pero contiene un patrón explícito
  // de memoria que debe extraerse igual. El intent no debe bloquear
  // la extracción determinística.
  //
  // El research externo (sheetmemory, guardian-agent) confirma este patrón
  // como la solución más confiable para modelos sub-1B.
  // ACTION-ROUTER 2026-10-07: calculadora y recordatorios antes que memoria
  // (el modelo 0.5B no siempre genera el tool call para acciones simples).
  const { extractCalcAction, extractReminderAction, reminderMissingText, reminderInvalidReason, extractTimerAction, timerOutOfRange, extractWeeklyPlanAction, generateWeeklyPlan, detectReminderRepeat } = await import("./actionRouter");
  // Permisos del usuario: con la herramienta apagada no hay atajo; el turno
  // sigue al modelo y el despachador la rechaza.
  const fastPathAllowed = (tool: string): boolean =>
    !isToolDisabled(tool) && (!options.restrictFastPathsToHandlers || tool in handlers);
  // TOOLS-AUDIT 2026-10-11: el atajo de calculadora ignoraba el interruptor.
  const calcAction = fastPathAllowed("calculate") ? extractCalcAction(userText) : null;
  if (calcAction?.divisionByZero) {
    const l = options.lang === "en" || options.lang === "pt" ? options.lang : "es";
    const msg = {
      es: `${calcAction.expression}: no se puede dividir entre cero; no tiene resultado.`,
      en: `${calcAction.expression}: you can't divide by zero; it has no result.`,
      pt: `${calcAction.expression}: não dá para dividir por zero; não tem resultado.`,
    }[l];
    return { response: msg, intent, toolUses: [{ name: "calc", result: `División entre cero: ${calcAction.expression}.` }] };
  }
  if (calcAction?.tooLarge) {
    const l = options.lang === "en" || options.lang === "pt" ? options.lang : "es";
    const msg = {
      es: `${calcAction.expression}: el resultado es demasiado grande para mostrarlo.`,
      en: `${calcAction.expression}: the result is too large to show.`,
      pt: `${calcAction.expression}: o resultado é grande demais para mostrar.`,
    }[l];
    return { response: msg, intent, toolUses: [{ name: "calc", result: `Resultado no finito: ${calcAction.expression}.` }] };
  }
  // ROMPER F2-5: NaN no es «demasiado grande»: la cuenta no tiene
  // resultado real y se dice así.
  if (calcAction?.noRealResult) {
    const l = options.lang === "en" || options.lang === "pt" ? options.lang : "es";
    const msg = {
      es: `${calcAction.expression}: no tiene resultado real.`,
      en: `${calcAction.expression}: it has no real result.`,
      pt: `${calcAction.expression}: não tem resultado real.`,
    }[l];
    return { response: msg, intent, toolUses: [{ name: "calc", result: `Sin resultado real: ${calcAction.expression}.` }] };
  }
  if (calcAction) {
    const { showCalcResult } = await import("../tools/calc");
    // I-12 (resto): «100000000000*100000000000» es exacto (sin «≈»), «2^-1074»
    // no es «5e-324», y en es/pt la notación científica lleva coma y «× 10^n».
    const shown = showCalcResult(calcAction.result, {
      expr: calcAction.evaluated,
      lang: options.lang === "en" || options.lang === "pt" ? options.lang : "es",
      decimalComma: calcAction.decimalComma,
    });
    return {
      response: `${calcAction.expression} ${shown.approximate ? "≈" : "="} ${shown.text}`,
      intent,
      toolUses: [
        {
          name: "calc",
          result: `Calculado vía pre-router determinístico: ${calcAction.expression} = ${calcAction.result}.`,
        },
      ],
    };
  }
  // TOOLS-AUDIT 2026-10-11: contactos, llamadas y SMS por la vía
  // determinista (ver contactRouter.ts). Solo con búsqueda inyectada y fuera
  // de tareas programadas. El interruptor de cada herramienta y la
  // confirmación de la política se respetan dentro (dispatchToolCallDetailed).
  const contactAction =
    options.contactSearch && !options.restrictFastPathsToHandlers
      ? extractContactAction(userText)
      : null;
  if (contactAction) {
    const outcome = await runContactAction(contactAction, {
      search: options.contactSearch!,
      dispatch: (name, args) =>
        dispatchToolCallDetailed({ name, arguments: args }, handlers, {
          policyContext: [],
          onConfirm: options.onConfirmTool,
          lang: options.lang,
        }),
      isDisabled: isToolDisabled,
      offReason: toolOffReason,
      unreadableKind: getToolPermissionsUnreadableKind,
      recordFind: (status) => actionLog.record("find_contact", status),
    });
    return { response: outcome.response, intent, toolUses: outcome.toolUses, deterministic: true };
  }
  // Dependencias del router de herramientas: las usa tanto la acción
  // extraída del turno como la elección pendiente que se consume aquí.
  const toolDeps: ToolRouterDeps = {
    dispatch: (name, args) =>
      dispatchToolCallDetailed({ name, arguments: args }, handlers, {
        policyContext: [],
        onConfirm: options.onConfirmTool,
        lang: options.lang,
      }),
    isDisabled: isToolDisabled,
    offReason: toolOffReason,
    unreadableKind: getToolPermissionsUnreadableKind,
    // Lote de la casa (L-23, V-2): la vía programada es un turno
    // sin persona: no anota pendiente alguno en el enrutador.
    unattended: options.restrictFastPathsToHandlers === true,
    listNotes: options.listNoteTitles,
    listNotesFull: options.listNotesFull,
    listReminders: options.listReminders,
    listMemories: options.listMemories,
    choiceStore: options.choiceStore,
  };
  // 0.1.25 (hallazgo físico del dueño, Tab A9+ 2026-10-12): consumir la
  // elección pendiente («Hay varias notas que coinciden. ¿Cuál?»)
  // ANTES de rutear el turno. La respuesta del usuario («cumpleaños»,
  // «la primera», «cancelar») no es una orden nueva: es la continuación
  // de la pregunta anterior. Hasta la 0.1.24 la pregunta no guardaba
  // estado y la respuesta caía a conocimiento, sin borrar ni leer nada.
  const pendingChoice = options.choiceStore?.current ?? null;
  // Lote 0.1.132 (S-C1): en una corrida sin persona
  // (restrictFastPathsToHandlers) la elección pendiente no se
  // consume: se olvida y el turno sigue. El armado ya tenía la
  // guarda (L-28, en stashChoice) y el consumo era el espejo
  // que faltaba: sin ella, un llamador que pasara el almacén
  // compartido a una corrida programada ejecutaría la lectura
  // o el borrado elegidos ante un texto con forma de ordinal,
  // y hasta respondería «cancelado» o repetiría la pregunta
  // sin nadie delante. Hoy lo salvaba el cableado (la vía
  // programada no pasa almacén); ahora lo salva el código.
  if (pendingChoice && options.choiceStore && options.restrictFastPathsToHandlers) {
    options.choiceStore.current = null;
  }
  // 0.1.37 (auditoría): caducada o con pinta de orden nueva → se olvida y
  // el turno sigue su curso normal (choiceTurnKind decide, igual que en
  // la puerta del chat).
  else if (pendingChoice && options.choiceStore && choiceTurnKind(userText, pendingChoice) === "none") {
    options.choiceStore.current = null;
  } else if (pendingChoice && options.choiceStore) {
    const resolution = resolveChoiceReply(userText, pendingChoice.candidates);
    if (resolution?.type === "cancel") {
      options.choiceStore.current = null;
      return { response: routerMessage("cancelled", pendingChoice.lang), intent, toolUses: [], deterministic: true };
    }
    if (resolution?.type === "pick" && pendingChoice.action === "numberReading") {
      // Auditoría 0.1.146 (A-01): la persona eligió la lectura del
      // número; el turno se rutea de nuevo con el texto ya sin ambigüedad.
      options.choiceStore.current = null;
      return runAgentLoopCore(pendingChoice.candidates[resolution.index]!.match, options, trace);
    }
    if (resolution?.type === "pick") {
      options.choiceStore.current = null;
      const c = pendingChoice.candidates[resolution.index];
      const synth: ToolAction =
        pendingChoice.action === "noteRead"
          ? { kind: "noteRead", query: c.match, directId: c.id, lang: pendingChoice.lang }
          : pendingChoice.action === "noteDelete"
            ? { kind: "noteDelete", target: { type: "one", query: c.match, directId: c.id }, lang: pendingChoice.lang }
            : { kind: "reminderDelete", target: { type: "one", query: c.match, directId: c.id }, lang: pendingChoice.lang };
      if (!options.restrictFastPathsToHandlers || toolForAction(synth) in handlers) {
        const outcome = await runToolAction(synth, toolDeps);
        return { response: outcome.response, intent, toolUses: outcome.toolUses, deterministic: true };
      }
    } else if (userText.trim().split(/\s+/).length <= 4) {
      // Respuesta corta que no resuelve: se repite la pregunta y la
      // elección sigue viva (un typo no debe matar el flujo).
      return { response: choiceQuestionText(pendingChoice), intent, toolUses: [], deterministic: true };
    } else {
      // Mensaje nuevo y largo: la elección caduca y el turno sigue.
      options.choiceStore.current = null;
    }
  }
  // 0.1.8 (auditoría de Acerca de): notas, hora/fecha, conversiones,
  // calendario, mensajería NIDO, enlaces y archivos por la vía determinista
  // (toolRouter.ts). Va ANTES del atajo de recordatorios: su regex aceptaba
  // "crea una nota…" / "crea un evento…" como recordatorio.
  // Lote de la casa (L-23, V-2): en la vía programada (sin persona)
  // la extracción no consulta los rellenos de lo pendiente: lo
  // pendiente del usuario no es materia de una tarea.
  // Auditoría de la casa sobre la 0.1.146 (A-01): un número con un solo
  // separador y tres cifras detrás («1.000», «12,500») es ambiguo y ni el
  // cálculo ni la conversión deterministas eligen. Antes el turno caía al
  // modelo, que elegía la lectura por su cuenta. Ahora: si alguna de las
  // dos lecturas es una cuenta o una conversión determinista, NIDO
  // pregunta cuál (elección pendiente, en los tres idiomas). Lo que no es
  // ambiguo («1.000.000», «1.000,5») se reescribe y se rutea sin
  // preguntar. Sin persona delante (vía programada) no se pregunta: el
  // turno sigue como antes.
  const numberReading = readNumbers(userText);
  if (numberReading) {
    const deterministic = (text: string): boolean => {
      if (fastPathAllowed("calculate") && extractCalcAction(text)) return true;
      const a = extractToolAction(text, undefined, { fills: false });
      return a !== null && a.kind === "convert" && fastPathAllowed(toolForAction(a));
    };
    if (numberReading.kind === "clear" && deterministic(numberReading.text)) {
      return runAgentLoopCore(numberReading.text, options, trace);
    }
    if (
      numberReading.kind === "ambiguous" &&
      !options.restrictFastPathsToHandlers &&
      options.choiceStore &&
      (deterministic(numberReading.thousandsText) || deterministic(numberReading.decimalText))
    ) {
      const convertAction = extractToolAction(numberReading.thousandsText, undefined, { fills: false });
      const lang: RouterLang =
        convertAction?.kind === "convert" ? convertAction.lang : options.lang === "en" || options.lang === "pt" ? options.lang : "es";
      return {
        response: askNumberReading(toolDeps, numberReading, lang),
        intent,
        toolUses: [],
        deterministic: true,
      };
    }
  }
  const rawToolAction = extractToolAction(userText, undefined, { fills: !options.restrictFastPathsToHandlers });
  const toolAction = rawToolAction ? settleSharedLang(rawToolAction, userText, options.lang) : null;
  // 0.1.37: la respuesta a «¿qué te recuerdo cada lunes?» conserva la
  // repetición: se crea por la vía de recordatorios de abajo (la misma
  // que «recuérdame cada lunes…»), no por la herramienta de una sola vez.
  const fillWithRepeat = toolAction?.kind === "reminderFill" && toolAction.repeat ? toolAction : null;
  // 0.1.106 (Defecto E): la respuesta a «¿Qué quieres que te
  // recuerde?» (el arrancador incompleto) se consume abajo, por la
  // vía de recordatorios, como fillWithRepeat: el texto se reparsea
  // como la frase completa y su cuándo, si lo trae, se honra.
  const starterFill = toolAction?.kind === "reminderStarterFill" ? toolAction : null;
  // Una herramienta apagada SÍ entra aquí: runToolAction responde, en el
  // idioma del usuario, que está desactivada y dónde activarla (en vez de
  // mandar el turno al modelo). En tareas programadas solo si la
  // herramienta está entre las permitidas para la tarea.
  if (toolAction && !fillWithRepeat && !starterFill && (!options.restrictFastPathsToHandlers || toolForAction(toolAction) in handlers)) {
    const outcome = await runToolAction(toolAction, toolDeps);
    return { response: outcome.response, intent, toolUses: outcome.toolUses, deterministic: true };
  }
  // 0.1.20 (P3-16): temporizador — ANTES que recordatorio, porque
  // «ponme un temporizador de 10 minutos» casaría con el verbo «ponme»
  // y crearía un recordatorio SIN hora. Un temporizador es un
  // recordatorio con hora (ahora + duración) y la misma notificación.
  const timerLang: RouterLang = options.lang === "en" || options.lang === "pt" ? options.lang : "es";
  const timerAction = fastPathAllowed("create_reminder") && !fillWithRepeat && !starterFill ? extractTimerAction(userText) : null;
  if (!timerAction && fastPathAllowed("create_reminder") && !fillWithRepeat && !starterFill && timerOutOfRange(userText)) {
    const tl: RouterLang = options.lang === "en" || options.lang === "pt" ? options.lang : "es";
    return { response: routerMessage("timerOutOfRange", tl), intent, toolUses: [], deterministic: true };
  }
  if (timerAction) {
    const { saveReminderWithStatus } = await import("../memory/memoryStore");
    const timerNames: Record<RouterLang, string> = { es: "Temporizador", en: "Timer", pt: "Temporizador" };
    const base = timerNames[timerLang];
    const text = timerAction.label ? `${base}: ${timerAction.label}` : base;
    const dueAt = new Date(Date.now() + timerAction.durationMs).toISOString();
    let timer;
    try {
      const saved = await saveReminderWithStatus({ text, dueAt });
      timer = saved.reminder;
      actionLog.record("create_reminder", "executed", false, saved.created ? { kind: "reminder", id: timer.id } : undefined);
    } catch (e) {
      actionLog.record("create_reminder", "failed");
      return {
        response: routerMessage("reminderSaveFailed", timerLang),
        intent,
        toolUses: [{ name: "create_reminder", result: `Fallo al guardar temporizador: ${e instanceof Error ? e.message : String(e)}` }],
      };
    }
    let aviso = "";
    try {
      const { scheduleReminderNotification } = await import("../../notify/notifications");
      const ok = await scheduleReminderNotification(timer.id, timer.text, new Date(dueAt));
      if (ok) aviso = routerMessage("reminderWillNotify", timerLang);
    } catch { /* sin notificaciones: el temporizador sigue guardado */ }
    const when = reminderWhen(dueAt, timerLang);
    return {
      response:
        routerMessage("timerSet", timerLang, { when, dur: durationLabel(timerAction.durationMs, timerLang) }) +
        (timerAction.label ? routerMessage("timerLabel", timerLang, { label: timerAction.label }) : "") +
        aviso,
      intent,
      toolUses: [
        {
          name: "create_reminder",
          result: `Temporizador creado vía pre-router determinístico: «${timer.text}» (${Math.round(timerAction.durationMs / 1000)}s).`,
        },
      ],
    };
  }
  // X-03 y X-07 (2026-12-21): una frase que pide varios avisos («a las 8 y
  // a las 20», «los lunes y miércoles», «durante 7 días») los crea todos.
  // Antes guardaba el primero y contestaba «Listo».
  const multiReminders =
    fastPathAllowed("create_reminder") && !fillWithRepeat && !starterFill ? expandReminders(userText) : null;
  if (multiReminders) {
    const { saveReminderWithStatus } = await import("../memory/memoryStore");
    const lang: RouterLang = options.lang === "en" || options.lang === "pt" ? options.lang : "es";
    const done: Array<{ text: string; when: string }> = [];
    let failed = 0;
    for (const a of multiReminders) {
      try {
          const saved = await saveReminderWithStatus({ text: a.text, dueAt: a.dueAt, repeat: a.repeat ?? null });
          actionLog.record("create_reminder", "executed", false, saved.created ? { kind: "reminder", id: saved.reminder.id } : undefined);
          const row = saved.reminder;
          done.push({
            text: row.text,
            when: a.repeat ? reminderRepeatWhen(a.dueAt!, a.repeat, lang) : reminderWhen(a.dueAt!, lang),
          });
          try {
            const { scheduleReminderNotification } = await import("../../notify/notifications");
            await scheduleReminderNotification(row.id, row.text, new Date(a.dueAt!), a.repeat ?? null);
          } catch { /* sin notificaciones: el recordatorio sigue guardado */ }
      } catch {
        failed++;
        actionLog.record("create_reminder", "failed");
      }
    }
    if (done.length === 0) {
      return { response: routerMessage("reminderSaveFailed", lang), intent, toolUses: [{ name: "create_reminder", result: "Error: no se guardó ningún recordatorio.", ok: false }] };
    }
    return {
      response: multiReminderText(done, failed, lang, multiReminders.find((a) => a.untilDays)?.untilDays, multiReminders.some((a) => a.runsOut)),
      intent,
      toolUses: done.map((d) => ({ name: "create_reminder", result: `Recordatorio creado vía pre-router determinístico: «${d.text}» (${d.when.trim()}).`, ok: true })),
    };
  }
  let reminderAction: ReturnType<typeof extractReminderAction> = null;
  if (fastPathAllowed("create_reminder")) {
    if (fillWithRepeat && fillWithRepeat.kind === "reminderFill") {
      clearPendingReminderAsk();
      reminderAction = { text: fillWithRepeat.text, dueAt: fillWithRepeat.dueAt, repeat: fillWithRepeat.repeat ?? undefined };
    } else if (starterFill) {
      clearPendingStarter();
      const prefix = { es: "recuérdame ", en: "remind me to ", pt: "lembra-me de " }[starterFill.lang];
      reminderAction = extractReminderAction(prefix + starterFill.text) ?? { text: starterFill.text, dueAt: null };
    } else {
      reminderAction = extractReminderAction(userText);
    }
  }
  const reminderLang: RouterLang = options.lang === "en" || options.lang === "pt" ? options.lang : "es";
  // IN-14 (auditoría 2026-12-23): «durante 7 días» sin hora se guardaba
  // como un aviso de una vez, sin hora y con la duración en el título.
  if (reminderAction && !reminderAction.dueAt && !fillWithRepeat && !starterFill) {
    const days = durationWithoutTime(userText);
    if (days) return { response: routerMessage("reminderDurationAskTime", reminderLang, { days: String(days) }), intent, toolUses: [], deterministic: true };
  }
  // 0.1.32: fecha sin contenido («ponme un recordatorio para el lunes»):
  // se pregunta qué recordar en vez de mandar el turno al modelo.
  if (!reminderAction && fastPathAllowed("create_reminder")) {
    // «recuérdame a las 25:00…», «el 31 de febrero…»: no se guarda un
    // aviso sin hora que nunca sonaría; se dice y se pide de nuevo.
    // Auditoría 2026-12-23: y se dice por qué (ya pasó, el día de la
    // semana no casa, otra zona horaria…), no siempre «no la reconozco».
    const invalidReason = reminderInvalidReason(userText);
    if (invalidReason) {
      return { response: invalidWhenMessage(invalidReason, reminderLang, "reminder"), intent, toolUses: [], deterministic: true };
    }
    const missingDue = reminderMissingText(userText);
    if (missingDue) {
      // 0.1.35: la siguiente respuesta corta será el contenido.
      // Lote de la casa (L-23, V-2): en la vía programada la
      // pregunta vuelve como resultado de la tarea, pero la
      // anotación no se hace: envenenaría el chat del usuario.
      if (!options.restrictFastPathsToHandlers) {
        notePendingReminderAsk(missingDue, reminderLang, new Date(), detectReminderRepeat(userText.trim())?.repeat ?? null);
      }
      return {
        // Solo el día (la hora por defecto, 9:00, no la dijo el usuario).
        response: routerMessage("reminderAskWhat", reminderLang, {
          when: ` ${onDay(new Date(missingDue), reminderLang)}`,
        }),
        intent,
        toolUses: [],
        deterministic: true,
      };
    }
  }
  if (reminderAction) {
    const { saveReminderWithStatus } = await import("../memory/memoryStore");
    // FIX 2026-10-09: envolver saveReminder en try/catch. Un fallo de la base
    // (SQLCipher) aquí no debe tumbar el app; el usuario ya vio "Listo" en
    // el caso feliz, pero un crash nativo intermitente se correlacionó con
    // este flujo. Si falla, se informa honestamente en vez de crashear.
    let reminder;
    try {
      const saved = await saveReminderWithStatus({
        text: reminderAction.text,
        dueAt: reminderAction.dueAt,
        repeat: reminderAction.repeat ?? null,
      });
      reminder = saved.reminder;
      // Auditoría 2026-12-15 (MF12): «deshacer» solo apunta a lo creado ahora.
      actionLog.record("create_reminder", "executed", false, saved.created ? { kind: "reminder", id: reminder.id } : undefined);
    } catch (e) {
      actionLog.record("create_reminder", "failed");
      return {
        response: routerMessage("reminderSaveFailed", reminderLang),
        intent,
        toolUses: [
          {
            name: "create_reminder",
            result: `Fallo al guardar recordatorio: ${e instanceof Error ? e.message : String(e)}`,
          },
        ],
      };
    }
    // M10 FIX 2026-10-07: programar notificación del sistema (antes solo el tool
    // create_reminder lo hacía; la vía determinística no avisaba).
    let aviso = "";
    if (reminderAction.dueAt) {
      try {
        const { scheduleReminderNotification } = await import("../../notify/notifications");
        const ok = await scheduleReminderNotification(
          reminder.id,
          reminder.text,
          new Date(reminderAction.dueAt),
          reminderAction.repeat ?? null,
        );
        if (ok) aviso = routerMessage("reminderWillNotify", reminderLang);
      } catch { /* sin notificaciones: el recordatorio sigue guardado */ }
    }
    // CALENDAR-FIX 2026-10-07: mostrar fecha si se parseó, ser honesto si no.
    // FIX 2026-10-09 (I2): usar el idioma actual, no "es" hardcodeado.
    // CRASH-2026-10-10: sin Intl (toLocale* con opciones pasa por JNI en
    // Hermes/Android y un fallo ahí cierra la app). Ver el formato sin Intl en toolRouter.ts.
    // 0.1.14: respuesta en el idioma del usuario (antes siempre en español).
    // 0.1.32: si se repite, «cada lunes a las 9:00» en vez de una fecha.
    const dateStr = reminderAction.dueAt
      ? reminderAction.repeat
        ? reminderRepeatWhen(reminderAction.dueAt, reminderAction.repeat, reminderLang)
        : reminderWhen(reminderAction.dueAt, reminderLang)
      : "";
    // 0.1.19: si pidió repetición ("cada día…") se avisa de que es una
    // sola vez — antes se creaba en silencio y el usuario creía que el
    // aviso se repetiría.
    const oneTimeNote = reminderAction.recurrenceRequested ? routerMessage("reminderOneTimeOnly", reminderLang) : "";
    // ROMPER F2-6: el hueco/solape de DST se avisa con la hora real.
    const dstNote = reminderAction.dstNote
      ? routerMessage(reminderAction.dstNote.kind === "gap" ? "dstGapNote" : "dstOverlapNote", reminderLang, {
          requested: reminderAction.dstNote.requested,
          actual: reminderAction.dstNote.actual,
        })
      : "";
    // IN-4 (auditoría 2026-12-23): la fecha sin año que ya pasó este año
    // queda para el que viene, y se dice.
    const yearNote = reminderAction.nextYear ? routerMessage("whenNextYearNote", reminderLang, { year: String(reminderAction.nextYear) }) : "";
    return {
      response:
        (dateStr
          ? routerMessage("reminderSet", reminderLang, { when: dateStr, text: reminder.text }) + aviso
          : routerMessage("reminderSavedAskWhen", reminderLang, { text: reminder.text })) + oneTimeNote + dstNote + yearNote,
      intent,
      toolUses: [
        {
          name: "create_reminder",
          result: `Recordatorio creado vía pre-router determinístico: «${reminder.text}».`,
        },
      ],
    };
  }
  // WEEKLY-PLAN 2026-10-07: plantilla determinística, no dejar al modelo inventar.
  const weeklyPlanAction = extractWeeklyPlanAction(userText);
  if (weeklyPlanAction) {
    const plan = generateWeeklyPlan(weeklyPlanAction);
    return {
      response: plan,
      intent,
      toolUses: [
        {
          name: "weekly_plan",
          result: `Horario semanal generado vía plantilla determinística.`,
        },
      ],
    };
  }
  // PEOPLE-FIX 2026-10-07: extraer persona ANTES que hecho (más específico).
  // 0.1.20: extractPeople — el plural («mis hijos se llaman Leo y Max»)
  // guarda una ficha por persona.
  const { extractPeople } = await import("./rememberRouter");
  const personExtractions = fastPathAllowed("remember_fact") ? extractPeople(userText) : [];
  if (personExtractions.length) {
    const { savePerson, saveFact, saveReminderWithStatus } = await import("../memory/memoryStore");
    const { extractDateISO } = await import("./rememberRouter");
    const saved: Array<{ name: string; relationship?: string }> = [];
    // Auditoría completa 2026-10-31 (F1 B-10): cada guardado lleva su
    // captura, como la rama de recordatorios. Antes un fallo en la
    // segunda persona dejaba la primera persistida, el turno salía por
    // la captura genérica y al reintentar la frase la primera persona
    // se duplicaba.
    const failedNames: string[] = [];
    for (const ex of personExtractions) {
      try {
        saved.push(
          await savePerson({ name: ex.name, relationship: ex.relationship, notes: ex.notes })
        );
      } catch {
        failedNames.push(ex.name);
      }
    }
    if (saved.length === 0) {
      return {
        response: routerMessage("personSaveFailed", reminderLang),
        intent,
        toolUses: [
          {
            name: "save_person",
            result: "Fallo al guardar personas: ninguna quedó guardada.",
          },
        ],
      };
    }
    const relOf = (p: (typeof saved)[number]) => (p.relationship ? ` (${p.relationship})` : "");
    // LOOP-2 FIX 2026-10-07: si el texto también contiene una fecha (ej: cumpleaños),
    // guardarla como hecho + recordatorio. Antes se perdía al retornar early.
    let extraNote = "";
    const dueAt = extractDateISO(userText, reminderLang);
    if (dueAt) {
      let factSaved = true;
      try {
        await saveFact({
          content: userText.trim(),
          category: "general",
          source: "user",
        });
      } catch {
        factSaved = false;
      }
      if (!factSaved) {
        extraNote = " " + routerMessage("factSaveFailed", reminderLang);
      } else if (fastPathAllowed("create_reminder")) {
        // 0.1.37 (auditoría): con «Recordatorios» apagado no se crea ni se
        // programa ningún aviso (el dato sí se guarda). Y un cumpleaños se
        // repite cada año, igual que por la ruta de los hechos.
        const yearly = /cumplea[ñn]os|birthday|anivers[aá]rio/i.test(userText);
        // Auditoría 0.1.146 (A-03): la misma red que sus ramas gemelas.
        // Sin ella, un fallo de la base al guardar el recordatorio salía
        // del turno como excepción DESPUÉS de guardar a la persona y el
        // dato: la persona veía un error y, al repetir, duplicaba.
        const reminder = await saveReminderSafely(saveReminderWithStatus, {
          text: `${saved.map((p) => p.name).join(" y ")}: ${userText.trim()}`,
          dueAt,
          repeat: yearly ? "year" : null,
        });
        if (reminder) {
          // M10 FIX: programar notificación del sistema.
          try {
            const { scheduleReminderNotification } = await import("../../notify/notifications");
            await scheduleReminderNotification(reminder.id, reminder.text, new Date(dueAt), yearly ? "year" : null);
          } catch { /* best-effort */ }
          extraNote = routerMessage(yearly ? "factReminderYearlyNote" : "personDateNote", reminderLang);
        } else {
          extraNote = " " + routerMessage("reminderSaveFailed", reminderLang);
        }
      }
    }
    if (failedNames.length) {
      extraNote += routerMessage("personSavePartial", reminderLang, { names: failedNames.join(", ") });
    }
    return {
      response:
        saved
          .map((p) => routerMessage("personSaved", reminderLang, { name: p.name, rel: relOf(p) }))
          .join(" ") + extraNote,
      intent,
      toolUses: saved.map((p) => ({
        name: "save_person",
        result: `Guardado vía pre-router determinístico: «${p.name}»${relOf(p)}.`,
      })),
    };
  }
  // 0.1.20 (evidencia Tab A9+): la presentación del propio usuario
  // («Yo me llamo Ruben») no tenía ruta: caía al modelo y no se
  // guardaba nada. Se guarda como hecho y aparece en Mi memoria → Datos.
  const { extractSelfName } = await import("./rememberRouter");
  const selfName = fastPathAllowed("remember_fact") ? extractSelfName(userText) : null;
  if (selfName) {
    const { saveFact } = await import("../memory/memoryStore");
    const factText =
      reminderLang === "en"
        ? `My name is ${selfName}`
        : reminderLang === "pt"
          ? `Meu nome é ${selfName}`
          : `Me llamo ${selfName}`;
    // Hallado por la guarda de escrituras (persistenceNet.guard.test.ts,
    // nacida de A-03 de la auditoría 0.1.146): esta rama tampoco tenía
    // red. Un fallo de la base respondía con un error genérico.
    try {
      await saveFact({ content: factText, category: "general", source: "user" });
    } catch (e) {
      return {
        response: routerMessage("factSaveFailed", reminderLang),
        intent,
        toolUses: [
          {
            name: "remember_fact",
            result: `Fallo al guardar hecho: ${e instanceof Error ? e.message : String(e)}`,
          },
        ],
      };
    }
    return {
      response: routerMessage("selfNameSaved", reminderLang, { name: selfName }),
      intent,
      toolUses: [
        {
          name: "remember_fact",
          result: `Guardado vía pre-router determinístico: «${factText}».`,
        },
      ],
    };
  }
  // 0.1.20 (M2): sin gatillo explícito, probar los hechos implícitos
  // acotados («mi cumpleaños es el 3 de mayo», «vivo en Tucson»).
  const { extractImplicitFact } = await import("./rememberRouter");
  const extraction = fastPathAllowed("remember_fact")
    ? (extractRememberFact(userText) ?? extractImplicitFact(userText))
    : null;
  if (extraction) {
    const { saveFact, saveReminderWithStatus } = await import("../memory/memoryStore");
    const { extractDateISO } = await import("./rememberRouter");
    // F1 B-10: espejo de la rama de recordatorios (FIX 2026-10-09): un
    // fallo de la base aquí no tumba el turno con un error genérico;
    // se responde honestamente que no se guardó.
    try {
      await saveFact({
        content: extraction.content,
        category: extraction.category,
        source: "user",
      });
    } catch (e) {
      return {
        response: routerMessage("factSaveFailed", reminderLang),
        intent,
        toolUses: [
          {
            name: "remember_fact",
            result: `Fallo al guardar hecho: ${e instanceof Error ? e.message : String(e)}`,
          },
        ],
      };
    }
    // FIX 2026-10-07: si el hecho contiene una fecha, crear recordatorio
    // automáticamente. Antes solo se guardaba el texto y Reminders quedaba
    // vacío (el usuario tenía que pedir el recordatorio por separado).
    let reminderNote = "";
    let dueAt = extractDateISO(extraction.content, reminderLang);
    // 0.1.24 (H-7): «no olvides que el viernes es el cumpleaños de
    // Ana» guardaba el hecho pero NUNCA creaba el aviso: el contenido
    // no trae fecha de calendario (extractDateISO → null) y la rama
    // «que» del extractor de recordatorios no cubre «no olvides».
    // Solo con el gatillo explícito de no-olvidar en el texto
    // original se interpreta también el día de semana (próxima
    // ocurrencia, 9:00 por defecto: el convenio de la familia).
    if (!dueAt && FORGET_TRIGGER_RE.test(userText)) {
      const { parseReminderDateTime } = await import("./actionRouter");
      dueAt = parseReminderDateTime(extraction.content);
    }
    // 0.1.37 (auditoría): solo si la herramienta de recordatorios está activa.
    if (dueAt && fastPathAllowed("create_reminder")) {
      const { reminderTitleForFact } = await import("./rememberRouter");
      // 0.1.35: un cumpleaños se repite cada año (antes avisaba una sola vez).
      const yearly = /cumplea[ñn]os|birthday|anivers[aá]rio/i.test(extraction.content);
      // Auditoría 0.1.146 (A-03, gemela hallada en la cura): la ruta de
      // los hechos tenía el mismo hueco que la de personas.
      const reminder = await saveReminderSafely(saveReminderWithStatus, {
        text: reminderTitleForFact(extraction.content),
        dueAt,
        repeat: yearly ? "year" : null,
      });
      if (reminder) {
        // M10 FIX: programar notificación del sistema.
        try {
          const { scheduleReminderNotification } = await import("../../notify/notifications");
          await scheduleReminderNotification(reminder.id, reminder.text, new Date(dueAt), yearly ? "year" : null);
        } catch { /* best-effort */ }
        reminderNote = routerMessage(yearly ? "factReminderYearlyNote" : "factReminderNote", reminderLang);
      } else {
        reminderNote = " " + routerMessage("reminderSaveFailed", reminderLang);
      }
    }
    // Retornar directamente con confirmación honesta. El trace indica
    // que fue la vía determinística, no el modelo.
    // Si el intent original era "actuar" (ej: también pide recordatorio),
    // el modelo aún puede procesar el resto del mensaje después; por ahora
    // la memoria queda garantizada y se informa al usuario.
    return {
      response: routerMessage("factSaved", reminderLang, { text: extraction.content }) + reminderNote,
      intent,
      toolUses: [
        {
          name: "remember_fact",
          result: `Guardado vía pre-router determinístico: «${extraction.content}» (categoría: ${extraction.category}).`,
        },
      ],
    };
  }

  // Auditoría 0.1.146 (A-02): un fallo al LEER la memoria ya no se
  // traga en silencio. El turno sigue sin ella (no hay nada mejor que
  // hacer), pero queda en la traza del turno y la respuesta lleva un
  // aviso fijo en el idioma de la persona (lo añade runAgentLoop), como
  // ya se hacía con los fallos de escritura.
  const mem = await options.loadMemory?.().catch((e: unknown) => {
    trace.memoryUnreadable = true;
    console.warn("[agent] could not read memory:", (e as Error)?.message ?? e);
    return null;
  });

  // 0.1.20 (M1): consultas SOBRE la memoria («¿cómo se llama mi
  // mamá?») se responden desde lo guardado, no desde el modelo.
  if (mem && fastPathAllowed("remember_fact")) {
    const { answerMemoryQuery } = await import("./memoryQuery");
    const memAnswer = answerMemoryQuery(userText, mem, reminderLang);
    if (memAnswer) {
      return {
        response: memAnswer,
        intent,
        toolUses: [
          {
            name: "memory_query",
            result: "Respondido vía determinística desde la memoria guardada.",
          },
        ],
      };
    }
  }

  // 0.1.122: cada candidato recuerda su tramo público (texto fijo de la
  // app) para que el motor pueda guardarlo en disco y reutilizarlo.
  const publicPrefixOf = new WeakMap<ChatMessageInput[], string>();
  const buildMessages = (memoryText: string, toolsLevel: "full" | "minimal" | "none" = "full"): ChatMessageInput[] => {
    const parts = buildSystemPromptParts(intent, memoryText, options.lang ?? "es", toolsLevel);
    const built: ChatMessageInput[] = [
      { role: "system", content: parts.full },
      { role: "user", content: userText },
    ];
    publicPrefixOf.set(built, parts.publicPrefix);
    return built;
  };

  // Presupuesto de contexto con degradación elegante: si el prompt completo
  // (con memoria) no cabe, se reintenta sin el texto de memoria antes de
  // fallar con un error claro. Sin esto, llama.cpp fallaba en el primer
  // generate con "Context is full" (T-contexto-2026-10-06).
  // 2026-11-11 (carga cuando se necesita): primer punto del turno que necesita el modelo. Todo lo de
  // arriba (vías deterministas) retorna sin pasar por aquí.
  const preparedNCtx = options.prepareEngine ? await options.prepareEngine() : undefined;
  const nCtx = preparedNCtx ?? options.nCtx ?? 4096;
  // P-16 (T-10, 0.1.99): la memoria se GRADÚA al arranque. Hasta la
  // 0.1.98 era todo o nada: si el texto completo no cabía, se entraba
  // con la memoria vacía aunque sobrara sitio para casi todo (un
  // diario enorme tumbaba también las preferencias). Ahora se prueba
  // de mayor a menor y se entra con la graduación más rica que cabe;
  // si ni la vacía cabe, el error se propaga como siempre.
  let messages: ChatMessageInput[] | null = null;
  for (const memoryText of graduatedMemoryTexts(mem, options.lang ?? "es")) {
    const candidate = buildMessages(memoryText);
    try {
      assertPromptBudget(candidate, nCtx, adaptiveNPredict(candidate, nCtx, maxNPredict), "inicio");
      messages = candidate;
      break;
    } catch {
      // No cabe: siguiente graduación.
    }
  }
  // 0.1.106 (Defecto E): si ni con la memoria vacía cabe, el CATÁLOGO
  // también gradúa antes de que la guarda mate el turno (la memoria
  // ya graduaba desde P-16; el catálogo era el último bloque fijo que
  // no cedía, y en «actuar» es el más grande del prompt). El orden es
  // el de coste: primero cede la memoria entera, luego las
  // descripciones del catálogo, luego el catálogo. El sistema base
  // (461–590 tokens) cabe en el peldaño de 1024 siempre: un mensaje
  // corto jamás muere por memoria.
  if (!messages) {
    for (const level of ["minimal", "none"] as const) {
      const candidate = buildMessages("", level);
      try {
        assertPromptBudget(candidate, nCtx, adaptiveNPredict(candidate, nCtx, maxNPredict), "inicio");
        messages = candidate;
        break;
      } catch {
        // No cabe: siguiente nivel del catálogo.
      }
    }
  }
  if (!messages) {
    messages = buildMessages("", "none");
    assertPromptBudget(messages, nCtx, adaptiveNPredict(messages, nCtx, maxNPredict), "inicio (sin memoria)");
  }

  const toolUses: AgentToolUse[] = [];
  let lastText = "";

  // Contenido no confiable acumulado: resultados de herramientas y
  // cualquier dato externo que el modelo haya visto. El Policy Engine
  // lo usa para detectar inyección de prompts.
  const untrustedContext: LabeledContent[] = [];

  const dispatchOptions: DispatchOptions = {
    policyContext: untrustedContext,
    onConfirm: options.onConfirmTool,
    // M-20 (T-10, 0.1.99): la señal del turno llega también al
    // despacho (plazo M-15 por defecto del propio dispatcher).
    signal: options.signal,
    // C-3 (0.1.128): la lengua del turno, para la letra de
    // «desactivada» del despachador.
    lang: options.lang,
  };

  // ROMPER F7-4: ¿trae la última generación llamadas que ya no se
  // despachan? Solo puede pasar en las generaciones FINALES (la de
  // M-18 tras agotar los pasos y la que cierra la reparación de
  // eco): finalizeResponse retira sus bloques del texto visible,
  // pero sus afirmaciones de cumplimiento quedarían servidas a
  // secas — la auditoría reprodujo un «Listo, ya creé tu
  // recordatorio» con el handler ejecutado 0 veces. El cierre lo
  // registra aquí y añade la nota determinista de incompleto
  // (stepsExhausted), la misma vara que la nota de corte por
  // tokens de la ruta fija.
  let lastGenDiscardedCalls = false;

  // Cierre estándar del turno cuando ya no se genera más (pasos
  // agotados, desborde de presupuesto tras ejecutar, aborto): lo
  // último limpio que haya, con la confirmación de mutaciones.
  // T-10 (0.1.99).
  const closeTurn = (): AgentLoopResult => {
    const base = appendMutationConfirmation(
      gateActionClaims(finalizeResponse(lastText) ?? safeFallback(), userText, toolUses, options.lang),
      toolUses,
      options.lang ?? "es",
    );
    return {
      response: lastGenDiscardedCalls
        ? `${base}\n\n${agentFallbackText("stepsExhausted", options.lang ?? "es")}`
        : base,
      intent,
      toolUses,
    };
  };

  // T-10 (0.1.99, M-16): despacho de UNA generación dentro del turno,
  // compartido por la vía principal, la de reintento y la reparación
  // de eco — ninguna vía despacha por su cuenta. Aplica el tope por
  // generación y la deduplicación del turno: la misma llamada exacta
  // (nombre + argumentos canónicos) no se re-ejecuta; su observación
  // devuelve el resultado anterior, marcado como ya ejecutado.
  // toolUses registra solo ejecuciones; trace.modelTools sigue
  // apuntando TODA llamada parseada.
  const executedThisTurn = new Map<string, string>();
  const dispatchGeneration = async (genCalls: ParsedToolCall[]): Promise<string[]> => {
    const observations: string[] = [];
    let dispatched = 0;
    // ROMPER F7-5: las llamadas de una generación nacen preescritas
    // por el modelo antes de ejecutar ninguna; despacharlas todas a
    // ciegas ejecutaba la 2ª aunque la 1ª hubiera fallado, con sus
    // argumentos intactos. Ahora el despacho lee el ESTADO
    // (dispatchToolCallDetailed): ante failed/blocked/cancelled el
    // resto de la cola preescrita de ESTA generación no se ejecuta
    // — la siguiente generación ya decide con el resultado real.
    // Un error de validación (invalid) o una herramienta
    // desactivada (disabled) no detienen la cola: son hechos que la
    // siguiente generación corrige sin coste de ejecución.
    let haltedByFailure = false;
    for (const call of genCalls) {
      trace.modelTools.push(call.name);
      if (haltedByFailure) {
        observations.push(wrapUntrusted({
          source: "tool_result",
          content: `[${call.name}] No ejecutada: una llamada anterior de esta generación no se completó y el resto de la cola se detuvo.`,
          origin: call.name,
        }));
        continue;
      }
      const key = `${call.name}\n${canonicalArgsKey(call.arguments)}`;
      const cached = executedThisTurn.get(key);
      if (cached !== undefined) {
        observations.push(wrapUntrusted({
          source: "tool_result",
          content: `[${call.name}] (ya ejecutada en este turno; no se repitió) ${truncateObservation(cached)}`,
          origin: call.name,
        }));
        continue;
      }
      if (dispatched >= MAX_TOOL_CALLS_PER_GENERATION) {
        observations.push(wrapUntrusted({
          source: "tool_result",
          content: `[${call.name}] No ejecutada: esta generación superó el tope de ${MAX_TOOL_CALLS_PER_GENERATION} llamadas por generación.`,
          origin: call.name,
        }));
        continue;
      }
      dispatched++;
      const outcome = await dispatchToolCallDetailed(call, handlers, dispatchOptions);
      const result = outcome.text;
      if (outcome.status === "failed" || outcome.status === "blocked" || outcome.status === "cancelled") {
        haltedByFailure = true;
      }
      executedThisTurn.set(key, result);
      toolUses.push({ name: call.name, result, ok: outcome.status === "executed" });
      // Wrap tool results as untrusted content (defense in depth).
      // The system prompt instructs the model to treat <untrusted> blocks as DATA ONLY.
      observations.push(wrapUntrusted({
        source: "tool_result",
        content: `[${call.name}] ${truncateObservation(result)}`,
        origin: call.name,
      }));
      // El resultado es contenido no confiable: al contexto de política
      // va con el tope del helper (m-27), no entero como hasta la 0.1.98.
      pushPolicyContext(untrustedContext, result, call.name);
    }
    return observations;
  };

  // Generación con el error ya envuelto para la UI (reutilizada en el
  // reintento de reparación T-echo).
  // P1.2-2026-10-08: preset de muestreo por intent cuando el llamador no
  // fija temperatura explícita — recordar/actuar son turnos factuales o
  // con herramientas (más fiables casi-greedy), conversar conserva el 0.7
  // anterior más control de repetición.
  const intentPreset = intent === "actuar" ? "structured" : intent === "recordar" ? "factual" : "chat";
  const generateOnce = async (): Promise<string> => {
    trace.modelCalled = true;
    // H5: nPredict adaptativo por paso (el prompt crece con observaciones).
    const nPredict = adaptiveNPredict(messages, nCtx, maxNPredict);
    try {
      return await engine.generate({
        messages,
        // 0.1.122: el tramo público del prompt del sistema (sin memoria
        // ni fecha), el único que el motor puede guardar en disco.
        publicPrefix: publicPrefixOf.get(messages),
        nPredict,
        temperature: options.temperature,
        samplingPreset: options.temperature === undefined ? intentPreset : undefined,
        // M-14 (T-10, 0.1.99): ningún llamador fijaba plazo y una
        // generación colgada no moría nunca — la maquinaria existía
        // entera (esta opción llega al temporizador del motor) sin que
        // nadie la alimentara. Si el llamador no fija timeoutMs, el
        // bucle deriva uno del nPredict de ESTA llamada; ChatScreen y
        // las tareas programadas lo heredan sin cableado nuevo.
        timeoutMs: options.timeoutMs ?? agentGenerationTimeoutMs(nPredict),
        // M-20 (T-10, 0.1.99): la señal del turno llega al motor.
        signal: options.signal,
        // P2.4: label for on-device telemetry.
        telemetryContext: { taskType: "agent-loop" },
        // Nota: los pasos intermedios también stremean (incluyen los
        // bloques ```tool); la UI puede ocultar esos bloques en vivo.
        onToken: options.onToken,
      });
    } catch (e: unknown) {
      throw new Error(`NIDO: el modelo no pudo generar (${e instanceof Error ? e.message : String(e)})`);
    }
  };

  // M-18 (T-10, 0.1.99): el último paso puede dejar observaciones que
  // nadie ha respondido todavía; el cierre tras el bucle las atiende.
  let observationsPending = false;

  for (let step = 0; step < maxSteps; step++) {
    // M-20 (T-10, 0.1.99): parada pedida entre pasos: ni una
    // generación más; el turno cierra con lo último limpio.
    if (options.signal?.aborted) return closeTurn();
    // El loop acumula texto del asistente + observaciones en cada paso;
    // verificar el presupuesto antes de cada generate para fallar con un
    // error claro en vez del "Context is full" nativo (T-contexto-2026-10-06).
    // H5: con nPredict adaptativo.
    try {
      assertPromptBudget(messages, nCtx, adaptiveNPredict(messages, nCtx, maxNPredict), `paso ${step + 1}`);
    } catch (e) {
      // M-18 (T-10, 0.1.99): si algo ya se ejecutó en este turno, el
      // desborde no puede tirar el turno entero (las mutaciones ya
      // están hechas y el usuario merece saberlo): se cierra con lo
      // hecho. Si nada ha corrido, el error de arranque sigue siendo
      // el honesto: no hay nada que salvar.
      if (step === 0 && toolUses.length === 0) throw e;
      return closeTurn();
    }
    const text = await generateOnce();
    lastText = text;
    // Las llamadas de esta generación SÍ se despachan abajo (o el
    // turno sale por la vía de finalización directa): nada queda
    // descartado. ROMPER F7-4.
    lastGenDiscardedCalls = false;
    observationsPending = false;

    // m-23 (T-10, 0.1.99): parseo con conteo de malformados.
    const parsed = parseToolCallsDetailed(text);
    if (parsed.malformed > 0) trace.malformed += parsed.malformed;
    const calls = parsed.calls;
    if (calls.length === 0) {
      // BUG-4-2026-10-06: el modelo 0.5B a veces responde "Listo" sin generar
      // ningún tool call. Si la intención requiere herramientas (recordar/actuar)
      // pero no se llamó ninguna, es una alucinación: no aceptar la respuesta.
      const needsTools = intent === "recordar" || intent === "actuar";
      if (needsTools && toolUses.length === 0) {
        // P2.5-2026-10-08: primero la vía constrained (json_schema +
        // validación en código). Si produce un tool call válido, se
        // procesa igual que el retry legacy. Si falla, el retry legacy
        // sigue como backstop — el comportamiento anterior se conserva.
        let retryCalls: ParsedToolCall[] = [];
        let retryText: string;
        trace.modelCalled = true;
        const constrained = await generateToolCallJson(engine, {
          userText,
          toolNames: Object.keys(handlers),
          signal: options.signal,
        }).catch(() => null);
        // M-20 (T-10, 0.1.99): parada pedida durante la vía
        // constrained: no se cae al empujón legacy, que generaría otra
        // vez contra la parada del usuario.
        if (options.signal?.aborted) return closeTurn();
        if (constrained) {
          trace.retry = "constrained";
          retryCalls = [constrained];
          retryText = JSON.stringify({ name: constrained.name, arguments: constrained.arguments });
        } else {
          trace.retry = "nudge";
          // Reintento legacy con instrucción explícita de usar la herramienta.
          messages.push({
            role: "user",
            content:
              "No has usado ninguna herramienta. Debes emitir el bloque ```tool " +
              "con la llamada correspondiente. No respondas solo con texto.",
          });
          const retry = await generateOnce();
          retryText = retry;
          const retryParsed = parseToolCallsDetailed(retry);
          if (retryParsed.malformed > 0) trace.malformed += retryParsed.malformed;
          retryCalls = retryParsed.calls;
        }
        if (retryCalls.length === 0) {
          trace.fallback = intent === "recordar" ? "memoryFailed" : "actionFailed";
          // El modelo sigue sin generar tool calls: fallo explícito en vez
          // de fingir éxito con un "Listo".
          // TOOLS-AUDIT 2026-10-11: antes este texto hablaba de "guardar"
          // para CUALQUIER acción ("Call" → "No pude guardar eso…").
          return {
            response: agentFallbackText(intent === "recordar" ? "memoryFailed" : "actionFailed", uiLang),
            intent,
            toolUses,
          };
        }
        // Si el reintento sí trajo calls, procesarlos abajo.
        // (Caer al flujo normal: asignar text y continuar el loop.)
        // T-10 (0.1.99): el despacho pasa por el helper del turno, el
        // mismo de la vía principal (tope, dedup, política con tope).
        lastText = retryText;
        const retryObservations = await dispatchGeneration(retryCalls);
        messages.push({ role: "assistant", content: retryText });
        messages.push({
          role: "user",
          content: `Observación de herramientas:\n${retryObservations.join("\n")}\n\n${continuationDirective(reminderLang)}`,
        });
        observationsPending = true;
        continue;
      }
      const final = finalizeResponse(text);
      if (final !== null) return { response: appendMutationConfirmation(gateActionClaims(final, userText, toolUses, options.lang), toolUses, options.lang ?? "es"), intent, toolUses };
      // T-echo-2026-10-06: el modelo solo repitió la directiva interna.
      // Un único reintento con instrucción mínima; si falla, respuesta segura.
      // m-28 (T-10, 0.1.99): la regeneración puede traer la llamada que
      // el modelo no emitió a la primera (obedeció tarde). Hasta la
      // 0.1.98 se finalizaba a ciegas y la llamada se PERDÍA: ahora
      // pasa por el proceso normal (parseo con conteo, despacho por el
      // helper del turno, observaciones y UNA generación final). La
      // reparación sigue siendo UNA: esta rama no vuelve a reparar.
      messages.push({ role: "user", content: repairDirective(reminderLang) });
      const retry = await generateOnce();
      lastText = retry;
      const retryParsed = parseToolCallsDetailed(retry);
      if (retryParsed.malformed > 0) trace.malformed += retryParsed.malformed;
      if (retryParsed.calls.length === 0 || options.signal?.aborted) return closeTurn();
      messages.push({ role: "assistant", content: retry });
      const repairObservations = await dispatchGeneration(retryParsed.calls);
      messages.push({
        role: "user",
        content: `Observación de herramientas:\n${repairObservations.join("\n")}\n\n${continuationDirective(reminderLang)}`,
      });
      try {
        assertPromptBudget(messages, nCtx, adaptiveNPredict(messages, nCtx, maxNPredict), "respuesta final");
        lastText = await generateOnce();
        // Esta generación ya no se despacha: si trae llamadas,
        // quedan descartadas y el cierre lo dice (ROMPER F7-4).
        lastGenDiscardedCalls = parseToolCallsDetailed(lastText).calls.length > 0;
      } catch {
        // Sin sitio para la respuesta final: se cierra con lo hecho.
      }
      return closeTurn();
    }

    const observations = await dispatchGeneration(calls);

    messages.push({ role: "assistant", content: text });
    messages.push({
      role: "user",
      content: `Observación de herramientas:\n${observations.join("\n")}\n\n${continuationDirective(reminderLang)}`,
    });
    observationsPending = true;
  }

  // M-18 (T-10, 0.1.99): si el último paso dejó observaciones sin
  // responder (los pasos se agotaron justo tras despachar), el modelo
  // merece UNA generación final que las vea: hasta la 0.1.98 esas
  // observaciones no llegaban nunca al modelo y la respuesta salía de
  // lo que hubiera antes. Si la generación final emite llamadas, no se
  // despachan (finalizeResponse las retira del texto visible). Si no
  // cabe o el motor falla, se cierra con lo último limpio, como antes.
  if (observationsPending && !options.signal?.aborted) {
    try {
      assertPromptBudget(messages, nCtx, adaptiveNPredict(messages, nCtx, maxNPredict), "respuesta final");
      lastText = await generateOnce();
      // La generación final no se despacha: si trae llamadas,
      // quedan descartadas y el cierre lo dice (ROMPER F7-4).
      lastGenDiscardedCalls = parseToolCallsDetailed(lastText).calls.length > 0;
    } catch {
      // Sin sitio (o motor caído) tras ejecutar: cierre con lo hecho.
    }
  }

  // Se agotaron los pasos: devolver lo último limpio.
  return closeTurn();
}
