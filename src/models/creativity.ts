/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Creatividad de las respuestas (idea de BOAR #169, escrita a nuestra
 * manera). En Ajustes se elige cuánto se suelta NIDO al charlar: Precisa,
 * Equilibrada (la de siempre) o Creativa. Solo toca la charla sin fuentes:
 * con fuentes, o con el nombre que la biblioteca no trae, la respuesta
 * sigue siendo siempre precisa (el preset «factual», 0,3), porque ahí
 * soltarse es inventar alrededor de la fuente.
 */
/**
 * Los nombres de SamplingPresetName (inference/LlamaEngine.ts), repetidos
 * aquí a propósito: settings.ts importa este archivo y la Biblioteca no debe
 * alcanzar el motor por el grafo de imports (guideLibraryImportGraph.test.ts).
 */
type SamplingPresetName = "structured" | "factual" | "chat";

export type Creativity = "precise" | "balanced" | "creative";

export const CREATIVITIES: readonly Creativity[] = ["precise", "balanced", "creative"];
export const DEFAULT_CREATIVITY: Creativity = "balanced";

/** Equilibrada es el 0,7 del preset de charla de siempre: elegirla no cambia nada. */
export const CREATIVITY_TEMPERATURE: Record<Creativity, number> = {
  precise: 0.3,
  balanced: 0.7,
  creative: 0.9,
};

export function isCreativity(v: unknown): v is Creativity {
  return typeof v === "string" && (CREATIVITIES as readonly string[]).includes(v);
}

/** El muestreo de una respuesta: la creatividad solo entra en la charla. */
export function answerSampling(preset: SamplingPresetName, creativity: Creativity): { samplingPreset: SamplingPresetName; temperature?: number } {
  if (preset !== "chat") return { samplingPreset: preset };
  return { samplingPreset: preset, temperature: CREATIVITY_TEMPERATURE[creativity] };
}
