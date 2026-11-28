/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Adaptive routing domain model - Phase 1 of docs/ADAPTIVE_ROUTING.md's build
 * plan. Pure types only, no behavior: the routing service (Phase 3) and
 * execution engine (Phase 4) build on these, but nothing here executes
 * anything. Intentionally scoped to just the domain vocabulary the plan asks
 * for in Phase 1 - RoutingContext/RoutingPlan/RoutingStep (Phase 3) and
 * ModelProfile (Phase 2) are defined alongside the systems that consume them,
 * not here.
 */

/**
 * What kind of task a query is, as classified before routing.
 * "greeting" is deliberately distinct from "chat" - pure social small talk
 * ("hi", "wake up!") vs. the broader chat fallback, which also catches real
 * informational requests phrased as commands ("Tell me about black holes")
 * that should still retrieve. "conversation" covers chit-chat that isn't
 * a greeting: jokes, questions about the assistant itself, the time, etc.
 * Both "greeting" and "conversation" are retrieval-irrelevant.
 */
export type TaskType =
  | "greeting"
  | "conversation"
  | "chat"
  | "lookup"
  | "research"
  | "summarize"
  | "compare"
  | "calculate"
  | "extract"
  | "translate"
  | "code"
  /** 0.1.126: una pregunta sobre una foto (src/vision/photoQuestion.ts). */
  | "photo"
  | "unknown";

/**
 * A conceptual role in a routing plan, not a specific model. Per
 * docs/ADAPTIVE_ROUTING.md §3/§13: this app can only hold one generation
 * context resident at a time, so a plan using multiple roles executes them
 * sequentially (load model for role A, run, unload, load model for role B),
 * paying a real model-switch cost each time - roles are a planning
 * abstraction, not a claim that multiple models run concurrently.
 */
export type ModelRole = "fast" | "general" | "reasoning" | "verifier" | "embedding";

/**
 * A named routing configuration for the routing engine. Production
 * runs the constant from `settings.ts`'s `getRoutingPreset()`; the
 * persisted field a picker would have written was retired in 0.1.111
 * (audit §2.1: it had readers but no writer anywhere). The engine
 * still takes any preset as an input, and its tests exercise them.
 */
export type RoutingPreset = "simple" | "balanced" | "research" | "custom";

/** One stage in an execution plan (Phase 3's RoutingStep.type). */
export type RoutingStepType = "classify" | "retrieve" | "generate" | "verify" | "synthesize";

/**
 * Outcome of an optional verification step. Deliberately distinct from "the
 * answer is correct" - per the build plan, the router/verifier chooses and
 * checks an execution plan, it doesn't adjudicate truth. "uncertain" is a
 * real, expected outcome, not a bug - evidence-grounded verification on a
 * small on-device model often can't confirm or deny cleanly.
 */
export type VerificationStatus = "not_run" | "passed" | "failed" | "uncertain" | "not_applicable";

/**
 * What a specific model is actually good for - explicit, curated data, not
 * inferred from the model's filename or label. Per docs/ADAPTIVE_ROUTING.md
 * §1/§11: MODEL_CATALOG entries can have this hand-curated (same spirit as
 * CatalogItemCard's existing RAM-compatibility heuristic). All fields but
 * `roles` are optional and the type must stay resilient to a model with
 * none of them set - never claim a capability without a source for it.
 */
export interface ModelCapabilities {
  /** Which roles this model is curated/suitable for. Empty = not yet assessed, not "no roles". */
  roles: ModelRole[];
  supportsStructuredOutput?: boolean;
  supportsLongContext?: boolean;
  supportsToolLikeTasks?: boolean;
  /**
   * Set true only for models confirmed to need (and whose GGUF embeds) a
   * real chat/instruction template - the executor then builds a proper
   * role-separated messages array (assembleChatMessages, src/rag/pure.ts)
   * and lets llama.rn/llama.cpp apply the model's own jinja chat_template,
   * instead of the app's hand-built "Question: ...\n\nAnswer:" completion
   * shape (assemblePrompt). Absent/false is the safe default - it means
   * "use the existing, long-standing prompt shape," so nothing changes for
   * a model unless this is explicitly set. Never set for a model whose
   * actual behavior under this hasn't been checked.
   */
  usesChatTemplate?: boolean;
  /**
   * Set true for models whose embedded chat template THINKS by default
   * (the Qwen3 family emits <think> blocks before answering). The engine
   * (LlamaEngine) then passes llama.rn's `enable_thinking: false` on the
   * messages/jinja path so the template injects an empty think block and
   * the model answers directly, and strips any think block that still
   * leaks into the final text. Absent/false = legacy behavior, byte
   * identical native params. Only meaningful with usesChatTemplate.
   */
  noThink?: boolean;
  /**
   * Manufacturer sampling recipe for this model (its official
   * generation_config / model card), applied by LlamaEngine as the
   * layer UNDER the per-task presets: explicit caller values win,
   * then the task preset, then these defaults. Exists because no task
   * preset sets topK/topP at all, so without this layer the published
   * recipes (Qwen top_p 0.8/top_k 20, LiquidAI temp 0.2/top_k 80,
   * Google top_p 0.95/top_k 64) never reached the native call.
   */
  sampling?: ModelSamplingDefaults;
  /**
   * Set true for reasoning models whose chain-of-thought must NOT be
   * disabled (noThink's opposite case): the engine strips the
   * <think> block from the final settled text so history/memory and
   * parsers see the answer, while the model keeps reasoning.
   * (LFM2.5-8B-A1B: every answer opens with <think>, and its template
   * has no off switch.)
   */
  stripReasoning?: boolean;
  /**
   * Floor for the generation budget on final-answer paths (executor
   * generate step, direct chat): reasoning models can spend the whole
   * default 512 tokens thinking and leave no answer (measured by
   * BOAR's device eval of LFM2.5: 4 of 17 answers never appeared).
   * Deliberately-small structured budgets are unaffected — the floor
   * only applies where a full answer is being produced.
   */
  minGenerationTokens?: number;
  /** Rough working-set estimate, same approximation basis as LlamaEngine's own pre-flight RAM check. */
  estimatedMemoryMb?: number;
  /**
   * Rough throughput estimate. Per the build plan: never invented - only
   * set once there's real telemetry (src/services/telemetry.ts) or an
   * explicit benchmark backing the number, absent otherwise.
   */
  estimatedTokensPerSecond?: number;
}

/** Manufacturer sampling defaults declared per catalog model. */
export interface ModelSamplingDefaults {
  temperature?: number;
  topK?: number;
  topP?: number;
  repeatPenalty?: number;
}
