/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * 0.1.93 — la capa por significado de la puerta de salud y emergencia,
 * con el motor de búsqueda del teléfono (routing/semanticGate.ts tiene
 * la regla y las medidas).
 *
 * Nunca lanza y nunca abre la puerta: ante cualquier fallo (motor sin
 * cargar, modelo sin pesos, paridad que no cuadra) responde «no lo sé»
 * (false) y la decisión queda en la lista de palabras, como antes.
 */
import { embeddingEngine } from "../rag/embed";
import { meaningOf, type Meaning } from "../routing/guideByMeaning";
import { hasSemanticGate, semanticDangerScore, semanticGateParity } from "../routing/semanticGate";
import { SEMANTIC_GATE_PROBE_TEXT } from "../routing/semanticGateWeights";

export interface SemanticEmbedder {
  embedQueryTagged(text: string): Promise<{ vector: ArrayLike<number>; modelSha256: string | null }>;
}

export interface SemanticDangerChecker {
  /** ¿La pregunta es de salud o emergencia, por significado? */
  check(query: string): Promise<boolean>;
  /**
   * Las guías que pueden hacer falta, por significado (guideByMeaning.ts). null si
   * no se sabe: motor sin cargar, modelo sin pesos o paridad que no cuadra.
   */
  meaning(query: string): Promise<Meaning | null>;
}

export function createSemanticDangerChecker(embedder: SemanticEmbedder): SemanticDangerChecker {
  // Paridad comprobada una vez por modelo cargado.
  const parity = new Map<string, boolean>();
  // La misma pregunta se consulta dos veces en un turno (antes y después
  // de generar): la segunda no vuelve al motor.
  let last: { query: string; verdict: boolean; meaning: Meaning | null } | null = null;

  const look = async (query: string): Promise<{ verdict: boolean; meaning: Meaning | null }> => {
    const nothing = { verdict: false, meaning: null };
    const q = query.trim();
    if (q.length === 0) return nothing;
    if (last && last.query === q) return last;
    try {
      const { vector, modelSha256 } = await embedder.embedQueryTagged(q);
      if (!modelSha256 || !hasSemanticGate(modelSha256)) return nothing;
      let ok = parity.get(modelSha256);
      if (ok === undefined) {
        const probe = await embedder.embedQueryTagged(SEMANTIC_GATE_PROBE_TEXT);
        // Un cambio de modelo entre las dos llamadas: no se decide nada.
        if (probe.modelSha256 !== modelSha256) return nothing;
        ok = semanticGateParity(probe.vector, modelSha256);
        parity.set(modelSha256, ok);
      }
      if (!ok) return nothing;
      const score = semanticDangerScore(vector, modelSha256);
      last = { query: q, verdict: score !== null && score >= 0, meaning: meaningOf(vector, modelSha256) };
      return last;
    } catch {
      return nothing;
    }
  };

  return {
    check: async (query) => (await look(query)).verdict,
    meaning: async (query) => (await look(query)).meaning,
  };
}

let shared: SemanticDangerChecker | null = null;

const checker = (): SemanticDangerChecker => (shared ??= createSemanticDangerChecker(embeddingEngine));

/** La de la app, sobre el motor de búsqueda cargado. */
export const semanticDanger = (query: string): Promise<boolean> => checker().check(query);

/** Las guías que pueden hacer falta, sobre el mismo motor y con la misma paridad. */
export const semanticMeaning = (query: string): Promise<Meaning | null> => checker().meaning(query);
