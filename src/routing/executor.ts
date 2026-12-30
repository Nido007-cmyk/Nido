/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Adaptive routing Phase 4 — the execution engine. Runs a RoutingPlan
 * (Phase 3's output) step by step against the real inference/retrieval
 * services. Orchestration only — no low-level llama.cpp logic lives here,
 * everything actually touching the model goes through the existing
 * LlamaEngine, same as every other caller in this app.
 *
 * Sequential by design, not a limitation to fix later: this app can only
 * hold one generation context resident at a time (docs/ADAPTIVE_ROUTING.md
 * §3/§13), so a plan spanning multiple roles genuinely does pay a real
 * unload+reload cost each time it switches — tracked here as
 * `modelSwitches` rather than hidden.
 *
 * Generalizes the same step-loop shape src/services/orchestrator.ts already
 * uses for Deep Research Mode (shouldStop checked between steps, a generous
 * per-step timeout, no new cancellation mechanism) rather than inventing a
 * different one — orchestrator.ts is untouched by this file and keeps
 * working exactly as before; this is new, separate infrastructure existing
 * alongside it, not a replacement.
 */
import { answerSampling, DEFAULT_CREATIVITY } from "../models/creativity";
import { llamaEngine } from "../inference/LlamaEngine";
import { withBoundedRepair } from "../agent/loop/structuredOutput";
import { retrieve } from "../rag/retrieve";
import { noteTurnShape } from "../rag/turnShape";
import { assemblePrompt, assembleChatMessages, contextualizeQuery, ConversationHistory, ANSWER_CONTEXT_CHUNKS } from "../rag/pure";
import type { RetrievedChunk } from "../rag/retrieve.types";
import type { EssentialsLang } from "../rag/essentialIds";
import { RoutingPlan, RoutingStep } from "./router";
import { VerificationStatus } from "./types";

/**
 * "cold" — nothing was resident in LlamaEngine at all before this request.
 * "switched" — something else was resident, now a different model.
 * "resident" — the target model was already the resident one; no load()
 * call was even made. Classified once, for the primary generate step only
 * (the model whose output the user actually reads) — see
 * PipelineResult.modelResidency's own doc comment.
 */
export type ModelResidency = "cold" | "switched" | "resident";

/** The bits of a CatalogModel the executor actually needs — kept minimal and injected (resolveModel) rather than importing MODEL_CATALOG directly, so this stays testable without a real catalog and doesn't silently ignore discovered/custom models the router might reference. */
export interface ExecutableModel {
  id: string;
  filename: string;
  /**
   * Prompt format for the generate step. true/false mirror
   * ModelCapabilities.usesChatTemplate (src/routing/types.ts); absent/false
   * means "use assemblePrompt, unchanged". "if-embedded" uses the model's own
   * chat template whenever the loaded GGUF ships one, and assemblePrompt only
   * when it doesn't — used by the evaluation harness so each model is
   * measured in its own instruction format.
   */
  usesChatTemplate?: boolean | "if-embedded";
  /**
   * P2.3: the model's context window, for the context budget manager.
   * Absent → callers fall back to 4096.
   */
  defaultNCtx?: number;
  /**
   * Estudio de modelos (2026-10-12): piso de presupuesto de generación
   * para la respuesta final (ModelCapabilities.minGenerationTokens) —
   * un modelo que razona no debe quedarse sin tokens antes de responder.
   */
  minGenerationTokens?: number;
}

export type PromptFormat = "chat-template" | "plain";

export interface PipelineInput {
  query: string;
  systemPrompt?: string;
  /** El principio de systemPrompt que es texto fijo de la app (chatPublicPrefix); solo él puede guardarse en disco. */
  publicPrefix?: string;
  /** Personality.styleReminder of the selected tone. */
  styleReminder?: string;
  history?: ConversationHistory;
  /** Idioma de la app: manda cuando la pregunta vale en dos. */
  uiLang?: EssentialsLang;
  /** Lo que la vía de la guía ya encontró para esta misma pregunta: no se busca dos veces. */
  retrieved?: RetrievedChunk[] | null;
}

export interface PipelineCallbacks {
  onToken?: (piece: string) => void;
  onStepStart?: (step: RoutingStep) => void;
  /** Checked between every step, same contract as orchestrator.ts's shouldStop — llamaEngine.stop() alone only halts whichever single completion is in flight right now, not a multi-step plan. */
  shouldStop?: () => boolean;
}

export interface PipelineResult {
  answer: string;
  plan: RoutingPlan;
  citations: RetrievedChunk[];
  verification: { status: VerificationStatus; note?: string };
  warnings: string[];
  stepsExecuted: number;
  /**
   * How many times THIS plan's own execution needed to swap the resident
   * model (a plan spanning multiple roles, e.g. retrieve+generate+verify
   * with a distinct verifier) — plan-local, deliberately NOT "did the
   * model differ from whatever the previous, separate request left
   * loaded." Each executeRoutingPlan() call starts counting from a fresh
   * `loadedModelId = null`, so a single-generate-step plan always reports
   * 0 here regardless of what was resident before this call began — see
   * `crossMessageModelSwitch` for that question instead.
   */
  modelSwitches: number;
  /**
   * Whether the model actually resident in LlamaEngine (via
   * llamaEngine.getModelInfo(), the real source of truth — never an
   * assumption about what the previous request supposedly left loaded)
   * changed between the start and end of THIS execution. False for a cold
   * start (nothing was resident before this call — there's nothing to
   * have switched FROM), false when nothing loaded successfully (a failed
   * or skipped load leaves residency unchanged, so no false positive),
   * true for a genuine Qwen->Phi or Phi->Qwen transition either within
   * this plan or carried over from a previous, separate request.
   */
  crossMessageModelSwitch: boolean;
  /**
   * Timing/residency for the primary generate step specifically — verify
   * step timing isn't captured here (it's a much smaller, secondary cost;
   * see docs/ADAPTIVE_ROUTING.md if that's ever needed). All undefined if
   * no generate step ran at all (e.g. no model available — see `warnings`).
   *
   * Deliberately NOT the previous, ill-defined "generationLatencyMs =
   * whole executeRoutingPlan() duration" — see adaptiveChat.ts, which used
   * to compute that separately; it's superseded by these, scoped
   * precisely, per an explicit request not to just rename the old field
   * while keeping its timing boundaries.
   */
  modelResidency?: ModelResidency;
  /** Time spent inside llamaEngine.load() for the generate step's model — 0 when modelResidency is "resident" (no load() call was made at all). */
  modelLoadMs?: number;
  /** From the moment llamaEngine.generate() was called (model already loaded/ready — load time is NOT included) to the first streamed token. */
  ttftMs?: number;
  /** From the first streamed token to the generate() call resolving — i.e. the whole generate() call's duration MINUS ttftMs, matching the existing tokPerSec convention (tokensGenerated / time-after-first-token) already used elsewhere in this app. */
  generationLatencyMs?: number;
  /** Which prompt format the generate step actually used: the model's own chat template, or assemblePrompt's plain text. */
  promptFormat?: PromptFormat;
  /**
   * Whether any "retrieve" step actually executed during this run — the
   * honest no-result signal (2026-09-28). true only when retrieve() ran;
   * the UI pairs it with citations.length === 0 to render the
   * "no relevant offline sources" note, never for plans that never
   * attempted retrieval.
   */
  retrievalAttempted: boolean;
  timedOut: boolean;
  stopped: boolean;
}

// Same generous safety-net used for orchestrator.ts's Deep Research stages —
// not a performance target, see docs/ADAPTIVE_ROUTING.md §14.
const STEP_TIMEOUT_MS = 120_000;

export async function executeRoutingPlan(
  plan: RoutingPlan,
  input: PipelineInput,
  resolveModel: (modelId: string) => ExecutableModel | undefined,
  callbacks: PipelineCallbacks = {}
): Promise<PipelineResult> {
  const warnings: string[] = [];
  let answer = "";
  let citations: RetrievedChunk[] = [];
  let verification: { status: VerificationStatus; note?: string } = { status: "not_applicable" };
  let stepsExecuted = 0;
  let timedOut = false;
  let loadedModelId: string | null = null;
  let modelSwitches = 0;
  // Read once, before anything in this execution can touch it — the real
  // resident state at the moment this request started, not an assumption.
  const residentFilenameBefore = llamaEngine.getModelInfo()?.filename ?? null;

  // Captured once, on the FIRST successful ensureModelLoaded call — per
  // plan step ordering (retrieve, generate, verify) that's always the
  // generate step's, so verify's own (separate, smaller) load cost never
  // overwrites it.
  let modelResidency: ModelResidency | undefined;
  let modelLoadMs: number | undefined;
  let ttftMs: number | undefined;
  let generationLatencyMs: number | undefined;
  let promptFormat: PromptFormat | undefined;
  let genLoadCaptured = false;
  // Honest no-result signal (2026-09-28): set the moment a retrieve step
  // actually runs. "Retrieval attempted and found nothing" is different
  // from "retrieval never ran" — only the former earns the UI note.
  let retrievalAttempted = false;

  const markTimedOut = () => {
    timedOut = true;
  };

  // Re-reads llamaEngine's actual current state (never the filename
  // ensureModelLoaded merely *intended* to load) at whichever point the
  // function is about to return, so a failed/skipped load that never
  // actually changed residency can't produce a false positive.
  const crossMessageModelSwitch = (): boolean => {
    if (residentFilenameBefore === null) return false; // cold start — nothing to have switched from
    const residentFilenameAfter = llamaEngine.getModelInfo()?.filename ?? null;
    return residentFilenameAfter !== residentFilenameBefore;
  };

  const ensureModelLoaded = async (modelId: string | undefined): Promise<boolean> => {
    if (!modelId) return false;
    const model = resolveModel(modelId);
    if (!model) {
      warnings.push(`model-unavailable:${modelId}`);
      return false;
    }
    // Compares against the REAL engine state (residentFilenameBefore), not
    // just this execution's own loadedModelId tracker — loadedModelId
    // starts null every call, so without this a model that's genuinely
    // already resident (warm from a previous, separate request) would
    // still trigger a redundant load() call. LlamaEngine.load() itself
    // already no-ops when nothing changed, so this doesn't change
    // observable engine behavior — it only avoids mismeasuring a warm
    // execution as having a nonzero load cost.
    const alreadyResident = loadedModelId === modelId || (loadedModelId === null && residentFilenameBefore === model.filename);
    if (!alreadyResident) {
      const loadStart = performance.now();
      await llamaEngine.load(model.filename);
      const loadMs = performance.now() - loadStart;
      if (loadedModelId !== null) modelSwitches++;
      if (!genLoadCaptured) {
        modelResidency = residentFilenameBefore === null ? "cold" : "switched";
        modelLoadMs = loadMs;
        genLoadCaptured = true;
      }
    } else if (!genLoadCaptured) {
      modelResidency = "resident";
      modelLoadMs = 0;
      genLoadCaptured = true;
    }
    loadedModelId = modelId;
    return true;
  };

  for (const step of plan.steps) {
    if (callbacks.shouldStop?.()) {
      return { answer, plan, citations, verification, warnings, stepsExecuted, modelSwitches, timedOut, crossMessageModelSwitch: crossMessageModelSwitch(), modelResidency, modelLoadMs, ttftMs, generationLatencyMs, promptFormat, retrievalAttempted, stopped: true };
    }
    callbacks.onStepStart?.(step);

    switch (step.type) {
      case "retrieve": {
        // R-03: retrieval sees the conversation — a thin follow-up
        // ("¿En qué sala?") inherits the previous question's terms. The
        // generate step below still uses input.query verbatim: only the
        // search is contextualized, never what the user asked.
        citations = input.retrieved ?? (await retrieve(contextualizeQuery(input.query, input.history), ANSWER_CONTEXT_CHUNKS));
        retrievalAttempted = true;
        stepsExecuted++;
        break;
      }

      case "generate": {
        const ok = await ensureModelLoaded(step.modelId);
        if (!ok) {
          if (step.required) {
            warnings.push("generate-step-failed-no-model");
            return { answer, plan, citations, verification, warnings, stepsExecuted, modelSwitches, timedOut, crossMessageModelSwitch: crossMessageModelSwitch(), modelResidency, modelLoadMs, ttftMs, generationLatencyMs, promptFormat, retrievalAttempted, stopped: false };
          }
          break;
        }
        // resolveModel(step.modelId) is a second lookup (ensureModelLoaded
        // already called it once) — cheap (an injected map/find, not I/O),
        // and keeps ExecutableModel's capability data out of
        // ensureModelLoaded's own narrower "is something loaded" concern.
        const generateModel = resolveModel(step.modelId!);

        // Measured from the moment generate() is actually called — the
        // model is already loaded/ready by this point (ensureModelLoaded
        // above already resolved), so modelLoadMs is deliberately NOT
        // included here. firstTokenAt is captured via a wrapping callback
        // rather than trusting the caller's own onToken (which may not
        // even be provided) to tell us anything about timing.
        let firstTokenAt: number | null = null;
        const genStart = performance.now();
        const timedOnToken = (piece: string) => {
          if (firstTokenAt === null) firstTokenAt = performance.now();
          callbacks.onToken?.(piece);
        };

        const useTemplate =
          generateModel?.usesChatTemplate === "if-embedded"
            ? llamaEngine.hasEmbeddedChatTemplate()
            : !!generateModel?.usesChatTemplate;
        promptFormat = useTemplate ? "chat-template" : "plain";

        // Estudio de modelos: el piso del modelo (razonamiento) manda
        // sobre el default del paso tanto en la reserva de contexto
        // como en el nPredict real — deben coincidir o el prompt se
        // presupuesta para 512 y se genera con 2048.
        const genTokens = Math.max(step.maxTokens ?? 512, generateModel?.minGenerationTokens ?? 0);

        // Honest no-result: retrieval ran and returned zero chunks, so the
        // prompt tells the model to say so briefly rather than answering
        // from general knowledge as if local sources backed it. (The UI
        // renders a deterministic note too — this is the prompt half.)
        const noSourcesFoundNote =
          retrievalAttempted && citations.length === 0 && (await (await import("../rag/essentialsLookup")).noSourcesNote(input.query, input.uiLang ?? "es"));

        // Con fuentes, o con el nombre que la biblioteca no trae, el muestreo más
        // sobrio: de 40 nombres inventados, el 1.5B se inventó 1 en español (5 con el de charla).
        // BOAR #169: la creatividad de Ajustes solo entra en la charla sin fuentes.
        let creativity = DEFAULT_CREATIVITY;
        try {
          creativity = await (await import("../models/settings")).getChatCreativity();
        } catch {
          // silencio-justificado: sin ajustes legibles, la creatividad de fábrica
        }
        const sampling = answerSampling(citations.length > 0 || typeof noSourcesFoundNote === "string" ? "factual" : "chat", creativity);

        // 0.1.102 (turno desfondado): el presupuesto de ensamblado es la
        // ventana CARGADA, no la del catálogo. Con el modelo servido a
        // 1024 por la escalera de RAM y el catálogo diciendo 4096, el
        // prompt nacía imposible (~3354 tokens estimados contra 1024),
        // el motor lo rechazaba y el turno caía a la ruta fija o a la
        // burbuja de error cruda (foto del dueño 2026-11-15).
        const loadedNCtx = llamaEngine.getModelInfo()?.nCtx ?? generateModel?.defaultNCtx ?? 4096;

        const messages = useTemplate
          ? assembleChatMessages(
              input.query,
              citations,
              input.systemPrompt,
              input.history,
              input.styleReminder,
              noSourcesFoundNote,
              // P2.3: budget history against the model's context window instead
              // of hoping it fits; reserves the step's generation headroom.
              {
                nCtx: loadedNCtx,
                reserveGeneration: genTokens,
              }
            )
          : null;
        if (messages) noteTurnShape(citations.length > 0 ? "sources" : noSourcesFoundNote ? "none" : "plain", messages);

        answer = messages
          ? await llamaEngine.generate({
              messages,
              ...(input.publicPrefix ? { publicPrefix: input.publicPrefix } : {}),
              nPredict: genTokens,
              onToken: timedOnToken,
              timeoutMs: step.timeoutMs ?? STEP_TIMEOUT_MS,
              onTimeout: markTimedOut,
              // P2.4: label for on-device telemetry.
              telemetryContext: { taskType: "research-generate" },
              // RAG-GROUNDING 2026-10-11: con fuentes, muestreo factual
              // (0.3) en vez del 0.7 de charla: menos "creatividad" = menos
              // datos inventados alrededor de la fuente.
              ...sampling,
            })
          : await llamaEngine.generate({
              // La ruta sin plantilla tampoco ensamblaba con presupuesto:
              // mismo desborde, misma cura (ventana cargada).
              prompt: assemblePrompt(input.query, citations, input.systemPrompt, input.history, input.styleReminder, noSourcesFoundNote, {
                nCtx: loadedNCtx,
                reserveGeneration: genTokens,
              }),
              nPredict: genTokens,
              onToken: timedOnToken,
              timeoutMs: step.timeoutMs ?? STEP_TIMEOUT_MS,
              onTimeout: markTimedOut,
              // P2.4: label for on-device telemetry.
              telemetryContext: { taskType: "research-generate" },
              // RAG-GROUNDING 2026-10-11: con fuentes, muestreo factual
              // (0.3) en vez del 0.7 de charla: menos "creatividad" = menos
              // datos inventados alrededor de la fuente.
              ...sampling,
            });

        const genEnd = performance.now();
        // firstTokenAt can stay null for a genuinely empty response (e.g.
        // stopped/timed out before any token streamed) — treat the whole
        // call as "waiting," not as a divide-by-something-undefined case.
        ttftMs = (firstTokenAt ?? genEnd) - genStart;
        generationLatencyMs = genEnd - genStart - ttftMs;

        stepsExecuted++;
        break;
      }

      case "verify": {
        // Nothing to check claims against, or nothing was actually
        // generated — verification would just be asking a model to grade a
        // vacuum, not a meaningful check. "not_applicable" is the honest
        // status, not "uncertain" (that implies it tried and couldn't
        // decide).
        if (citations.length === 0 || !answer) {
          verification = { status: "not_applicable" };
          break;
        }
        const ok = await ensureModelLoaded(step.modelId);
        if (!ok) {
          verification = { status: "not_applicable" };
          break;
        }
        const verifyPrompt = buildVerificationPrompt(input.query, answer, citations);
        const verifyMessages = buildVerificationMessages(input.query, answer, citations);
        const useTemplate = llamaEngine.hasEmbeddedChatTemplate();
        // P1.5: one bounded repair retry on verdict *format* failure. A
        // legitimate PARTIAL verdict is not a failure — only retry when
        // the text doesn't start with any valid keyword.
        const isFormatFailure = (text: string): boolean => {
          const upper = text.trim().toUpperCase();
          return (
            !upper.startsWith("SUPPORTED") &&
            !upper.startsWith("UNSUPPORTED") &&
            !upper.startsWith("PARTIAL")
          );
        };
        const generateVerdict = (repairError?: string): Promise<string> => {
          const suffix = repairError
            ? `\n\nYour previous output failed validation: ${repairError}. Respond with exactly one word first: SUPPORTED, PARTIAL, or UNSUPPORTED, then a single sentence.`
            : "";
          const params = useTemplate
            ? {
                messages: [
                  verifyMessages[0],
                  { role: "user", content: verifyMessages[1].content + suffix },
                ],
              }
            : { prompt: verifyPrompt + suffix };
          return llamaEngine.generate({
            ...params,
            nPredict: step.maxTokens ?? 200,
            temperature: 0.2,
            timeoutMs: step.timeoutMs ?? STEP_TIMEOUT_MS,
            onTimeout: markTimedOut,
          });
        };
        verification = await withBoundedRepair({
          attempt: () => generateVerdict(),
          repair: (_bad, error) => generateVerdict(error),
          validate: (text) =>
            isFormatFailure(text)
              ? { ok: false as const, error: "verdict must start with SUPPORTED, PARTIAL, or UNSUPPORTED" }
              : { ok: true as const, value: parseVerificationVerdict(text) },
          fallback: { status: "uncertain" as const, note: "verifier output failed validation twice" },
        });
        stepsExecuted++;
        break;
      }

      default:
        // "classify"/"synthesize" aren't produced by planRoute yet — Phase 3
        // only builds single-pass retrieve/generate/verify plans. Reserved
        // for a future multi-step plan shape; not silently ignored so a
        // plan referencing one doesn't just look like it did nothing.
        warnings.push(`unhandled-step-type:${step.type}`);
    }
  }

  return { answer, plan, citations, verification, warnings, stepsExecuted, modelSwitches, timedOut, crossMessageModelSwitch: crossMessageModelSwitch(), modelResidency, modelLoadMs, ttftMs, generationLatencyMs, promptFormat, retrievalAttempted, stopped: false };
}

/**
 * Task-specific per the build plan ("should not simply ask another model
 * whether the first model was correct") — this asks whether the answer's
 * claims are actually supported by the retrieved evidence, a narrower and
 * more checkable question than open-ended correctness.
 */
function buildVerificationPrompt(query: string, answer: string, citations: RetrievedChunk[]): string {
  const evidence = citations.map((c, i) => `[${i + 1}] ${c.title}\n${c.body}`).join("\n\n");
  return (
    `You are checking whether an answer is actually supported by the evidence below, ` +
    `not whether it's well-written, not whether you personally agree with it. ` +
    `Respond with exactly one word first: SUPPORTED, PARTIAL, or UNSUPPORTED, then a ` +
    `single sentence explaining why.\n\n` +
    `Question: ${query}\n\nEvidence:\n${evidence}\n\nAnswer to check:\n${answer}\n\nVerdict:`
  );
}

/** P1.4: messages form of the verification prompt for models with a chat template. */
function buildVerificationMessages(
  query: string,
  answer: string,
  citations: RetrievedChunk[]
): { role: string; content: string }[] {
  const evidence = citations.map((c, i) => `[${i + 1}] ${c.title}\n${c.body}`).join("\n\n");
  return [
    {
      role: "system",
      content:
        `You are checking whether an answer is actually supported by the evidence below, ` +
        `not whether it's well-written, not whether you personally agree with it. ` +
        `Respond with exactly one word first: SUPPORTED, PARTIAL, or UNSUPPORTED, then a ` +
        `single sentence explaining why.`,
    },
    {
      role: "user",
      content: `Question: ${query}\n\nEvidence:\n${evidence}\n\nAnswer to check:\n${answer}\n\nVerdict:`,
    },
  ];
}

function parseVerificationVerdict(text: string): { status: VerificationStatus; note?: string } {
  const upper = text.trim().toUpperCase();
  const note = text.trim().slice(0, 200) || undefined;
  if (upper.startsWith("SUPPORTED")) return { status: "passed", note };
  if (upper.startsWith("UNSUPPORTED")) return { status: "failed", note };
  if (upper.startsWith("PARTIAL")) return { status: "uncertain", note };
  // The verifier didn't follow the requested format — genuinely uncertain,
  // not a crash: we asked for a specific answer shape and didn't get one.
  return { status: "uncertain", note };
}
