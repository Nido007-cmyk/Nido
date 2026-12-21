/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Tipos públicos del bucle del agente (antes en agentLoop.ts, que los reexporta).
 */

import type { ChatMessageInput, SamplingPresetName } from "../../inference/LlamaEngine";
import { type ToolHandler } from "../tools/dispatcher";
import { type ContactSearchResult } from "./contactRouter";
import { type ChoiceStore, type NoteSummary } from "./toolRouter";
import { type AgentIntent } from "./intent";
import type { PolicyDecision } from "../policy/policyEngine";

/** Motor de generación inyectado (en producción: llamaEngine). */
export interface AgentEngine {
  generate(args: {
    messages: ChatMessageInput[];
    nPredict?: number;
    temperature?: number;
    /** P1.2-2026-10-08: preset de muestreo; solo se usa si temperature no viene fijada. */
    samplingPreset?: SamplingPresetName;
    timeoutMs?: number;
    /** T-10 (0.1.99, M-20): señal de aborto del turno (ver AgentLoopOptions.signal). */
    signal?: AbortSignal;
    onToken?: (token: string) => void;
    /** P2.4-2026-10-08: etiqueta para telemetría on-device (no bloquea, nunca lanza). */
    telemetryContext?: { taskType?: string };
    /**
     * P2.5-2026-10-08: constrained decoding para tool calls (json_schema).
     * Solo lo usa la vía constrained; el resto del loop no lo toca.
     */
    responseFormat?: { type: "json_object" | "json_schema"; json_schema?: { schema: object } };
    /**
     * 0.1.122: tramo público del prompt del sistema (texto fijo de la app,
     * prefijo de messages[0].content). El motor solo guarda en disco el
     * estado de ESTE texto (promptDiskCache.ts); nunca la memoria.
     */
    publicPrefix?: string;
  }): Promise<string>;
}

export interface MemoryFactsLike {
  facts: { content: string; category: string }[];
  preferences: { key: string; value: string }[];
  people: { name: string; relationship?: string; notes?: string }[];
  recentLog: { day: string; entry: string }[];
}

export interface AgentLoopOptions {
  /** Motor local inyectado por la app (requerido). */
  engine: AgentEngine;
  /** Handlers reales de cada herramienta (los inyecta la app). */
  handlers: Record<string, ToolHandler>;
  /**
   * FIX 2026-10-09: idioma vigente de la UI ("es" | "en"). El system prompt
   * y las respuestas deterministas lo usan. Si no se pasa, default "es".
   */
  lang?: "es" | "en" | "pt";
  /**
   * Carga el snapshot de memoria. Opcional: si no se da, el loop corre
   * sin memoria (útil en tests). En producción se pasa `snapshot` de
   * `../memory/memoryStore`.
   */
  loadMemory?: () => Promise<MemoryFactsLike | null>;
  /**
   * Callback para confirmación humana de acciones irreversibles.
   * El Policy Engine lo invoca vía el dispatcher cuando una herramienta
   * crítica (enviar, borrar, comprar) requiere aprobación explícita.
   * Debe devolver true si el usuario confirma. Si no se provee, esas
   * acciones se bloquean por defecto (fail-closed).
   */
  onConfirmTool?: (
    decision: PolicyDecision,
    action?: { tool: string; args: Record<string, unknown> }
  ) => Promise<boolean>;
  /**
   * TOOLS-AUDIT 2026-10-11: búsqueda estructurada en la agenda del teléfono
   * (permiso incluido). Si se da, "busca el contacto X" / "llama a X" /
   * "mándale un SMS a X que…" se resuelven sin depender de que el modelo
   * escriba la llamada de herramienta. Sin ella (tests, tareas
   * programadas) esas frases siguen el flujo de siempre.
   */
  contactSearch?: (query: string) => Promise<ContactSearchResult>;
  /**
   * 0.1.8: notas guardadas (id + título) para "lee la nota X" por título.
   * Opcional: sin ella, "lee la nota" no se resuelve por código.
   */
  listNoteTitles?: () => Promise<NoteSummary[]>;
  /** 0.1.20 (P3-10): notas con cuerpo para buscar dentro de ellas. */
  listNotesFull?: () => Promise<Array<{ id: string; title: string; body: string }>>;
  /** «olvida …»: recuerdos guardados (hechos y personas) con su id. */
  listMemories?: () => Promise<Array<{ id: string; kind: "fact" | "person"; label: string }>>;
  /** 0.1.14: recordatorios pendientes para "qué recordatorios tengo". */
  listReminders?: () => Promise<Array<{ id: string; text: string; dueAt: string | null; repeat?: "day" | "week" | "month" | "year" | null }>>;
  /**
   * 0.1.25: almacén de la elección pendiente («¿cuál nota?») entre
   * turnos. La app lo crea una vez y lo pasa en cada envío; el loop
   * consume la respuesta (título, ordinal o cancelación) antes de
   * rutear el turno. Sin él, la pregunta «¿cuál?» queda sin estado,
   * como hasta la 0.1.24.
   */
  choiceStore?: ChoiceStore;
  /**
   * Tareas programadas: los atajos deterministas (recordatorio, persona,
   * hecho) solo se usan si la herramienta correspondiente está entre los
   * `handlers`. En el chat no se pasa y los atajos funcionan como siempre.
   */
  restrictFastPathsToHandlers?: boolean;
  maxSteps?: number;
  nPredict?: number;
  temperature?: number;
  onToken?: (token: string) => void;
  timeoutMs?: number;
  /**
   * Tamaño de contexto del modelo cargado (n_ctx). La app lo pasa desde
   * `engine.getModelInfo()?.nCtx`; por defecto 4096. Se usa para el
   * presupuesto de prompt (T-contexto-2026-10-06): sin esto, un system
   * prompt grande + n_ctx pequeño hacía que llama.cpp fallara con
   * "Context is full" en el primer generate.
   */
  nCtx?: number;
  /**
   * 2026-11-11 (carga cuando se necesita): carga perezosa del motor. Se llama UNA vez, justo antes
   * del primer uso del modelo en el turno (nunca en las vías
   * deterministas, que responden sin él). Devuelve el n_ctx del modelo
   * que quedó cargado; si no devuelve nada, vale `nCtx`. Si rechaza
   * (el modelo no cabe), el error sube al llamador tal cual.
   */
  prepareEngine?: () => Promise<number | undefined>;
  /**
   * T-10 (0.1.99, M-20): señal de aborto del turno. La deriva quien
   * atiende el gesto de parada del usuario (ChatScreen) del MISMO
   * gesto que ya marcaba su ref de parada: el bucle la comprueba entre
   * pasos, el despacho la honra en vuelo y el motor para la generación
   * en curso. Sin señal (tareas programadas: no hay gesto de parada),
   * el turno corre como siempre.
   */
  signal?: AbortSignal;
}

export interface AgentToolUse {
  name: string;
  result: string;
  /** false: la herramienta falló, se bloqueó o se canceló (N-03). */
  ok?: boolean;
}

export interface AgentLoopResult {
  response: string;
  intent: AgentIntent;
  toolUses: AgentToolUse[];
  /**
   * P2.2: true when the response was served from a deterministic template
   * (cannedResponses) instead of a model generation. Telemetry and evals
   * must distinguish the two. Absent/false = model-generated.
   */
  deterministic?: boolean;
  /**
   * 0.1.39: por dónde salió el turno, para medir lo que el router deja
   * pasar al modelo (r/AI_Agents: «cada frase que se cuela se lee después
   * como un error del modelo, no del router, y se afina la capa que no
   * es»). Solo etiquetas: nunca el texto del mensaje ni la respuesta.
   */
  routing?: AgentRouting;
}

/** Cómo salió un turno del loop (ver AgentLoopResult.routing). */
export interface AgentRouting {
  /**
   * La vía determinista que lo resolvió (el nombre de su herramienta:
   * «calc», «create_reminder», «memory_query»… o «fixed» para plantillas
   * y preguntas de elección), o «model» si llegó al modelo.
   */
  route: string;
  /**
   * Herramientas que pidió EL MODELO. Cada una es un fallo del router por
   * definición: era una orden con forma de herramienta y el código
   * determinista no la reconoció.
   */
  modelTools: string[];
  /** El modelo no llamó a nada y hubo que reintentar: JSON forzado o empujón. */
  retry: "constrained" | "nudge" | null;
  /** Acabó en un texto de respaldo («no pude…», «no entendí»). */
  fallback: "actionFailed" | "memoryFailed" | "notUnderstood" | null;
  /**
   * m-23 (T-10, 0.1.99): bloques con forma de llamada que el modelo
   * emitió y no se pudieron parsear (JSON roto, arguments inválidos).
   * Ausente cuando fueron cero: hasta la 0.1.98 se descartaban en
   * silencio y el turno parecía «sin llamadas» sin dejar rastro.
   */
  malformedToolBlocks?: number;
  /**
   * Auditoría 0.1.146 (A-02): la memoria guardada no se pudo leer y el
   * turno siguió sin ella. Hasta la 0.1.146 el fallo se tragaba en
   * silencio (los de escritura sí se informaban).
   */
  memoryUnreadable?: true;
}

/** Lo que el núcleo del loop va apuntando para AgentRouting. */
export interface RoutingTrace {
  modelCalled: boolean;
  modelTools: string[];
  retry: AgentRouting["retry"];
  fallback: AgentRouting["fallback"];
  /** m-23 (T-10, 0.1.99): bloques de llamada malformados en el turno. */
  malformed: number;
  /** Auditoría 0.1.146 (A-02): la memoria no se pudo leer en este turno. */
  memoryUnreadable?: boolean;
}
