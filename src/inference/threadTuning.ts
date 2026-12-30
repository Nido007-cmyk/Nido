/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Con cuántos hilos contesta antes este modelo en este teléfono.
 *
 * defaultThreadsForCores (ramBudget.ts) lo decide contando núcleos, y un
 * procesador de teléfono mezcla dos rápidos con seis lentos: a veces dos hilos
 * ganan a cuatro y a veces al revés. Eso no se adivina, se mide. Aquí está lo
 * puro: qué se prueba y cómo se elige; la medida la corre LlamaEngine.tuneThreads.
 */

/** Lo que mide cada prueba: leer un trozo y escribir una frase. */
export const TUNE_BENCH = { pp: 128, tg: 24, reps: 2 } as const;

/** Un turno corriente, para pesar lectura y escritura: una pregunta con sus fuentes y una respuesta corta. */
const TURN_READ = 300;
const TURN_WRITE = 120;

/** Más hilos gastan más batería: solo se suben si se gana al menos esto. */
export const TUNE_MIN_GAIN = 0.05;

export interface ThreadTrial {
  threads: number;
  /** Símbolos por segundo leyendo y escribiendo. */
  read: number;
  write: number;
}

/** Qué cantidades se prueban, de menos a más. */
export function threadCandidates(cores: number | null): number[] {
  return [2, 4, 6].filter((n) => n === 2 || (cores === null ? n === 4 : n < cores));
}

/** Segundos de un turno corriente a esa velocidad. */
export function turnSeconds(t: ThreadTrial): number {
  return t.read > 0 && t.write > 0 ? TURN_READ / t.read + TURN_WRITE / t.write : Infinity;
}

/** El que contesta antes; a igualdad (menos de TUNE_MIN_GAIN), el de menos hilos. null si no se midió nada. */
export function pickThreads(trials: readonly ThreadTrial[]): number | null {
  let best: ThreadTrial | null = null;
  for (const t of [...trials].sort((a, b) => a.threads - b.threads)) {
    if (!Number.isFinite(turnSeconds(t))) continue;
    if (!best || turnSeconds(t) < turnSeconds(best) * (1 - TUNE_MIN_GAIN)) best = t;
  }
  return best?.threads ?? null;
}

/** La medida vale para este fichero y este procesador: una copia restaurada en otro teléfono no la hereda. */
export function tuningKey(modelFilename: string, cores: number | null): string {
  return `${modelFilename}|${cores ?? "?"}`;
}
