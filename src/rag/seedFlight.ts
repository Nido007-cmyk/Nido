/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El vuelo de siembra en curso, compartido entre quien siembra
 * (seedCorpus) y quien no debe responder con la base a medio sembrar
 * (retrieve, SP3-ARR-M1-N1). Vive en globalThis: un hot reload de
 * desarrollo re-ejecuta los módulos mientras la corrida anterior
 * sigue insertando, y el vuelo tiene que seguir siendo el mismo.
 */
const slot = globalThis as { __nidoSeeding?: Promise<void> | null };

/** El vuelo de siembra en curso, o null si no se está sembrando. */
export function seedingInFlight(): Promise<void> | null {
  return slot.__nidoSeeding ?? null;
}

/** Lo llama solo seedCorpus: registra el vuelo al arrancar y lo libera al asentarse. */
export function setSeedingInFlight(flight: Promise<void> | null): void {
  slot.__nidoSeeding = flight;
}
