/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * accelGuard.ts — 0.1.140, frente A (comparación con las apps líderes).
 *
 * El backend OpenCL de llama.cpp compila sus kernels al reservar el primer
 * búfer del modelo, dentro de initLlama. Si un kernel no compila en el
 * driver del teléfono, `build_program_from_source` llama a `exit(1)`: el
 * proceso muere sin error que JS pueda capturar, así que la cascada de
 * perfiles nunca llega a probar la CPU. PocketPal lo vio en Adreno 730
 * (#1049, #1117) y lo parcheó en su copia de llama.rn; el motor de NIDO
 * (llama.rn 0.13.0-rc.13, llama.cpp b12910) aún trae ese camino sin la
 * guarda.
 *
 * Esta guarda hace que un cierre así ocurra como mucho una vez por
 * dispositivo y teléfono:
 *  - antes de una carga acelerada se anota el dispositivo «en vuelo»;
 *  - si initLlama vuelve (bien o con error de JS), se borra la anotación;
 *  - si la app arranca y la anotación sigue ahí, el proceso murió dentro
 *    de esa carga: el dispositivo queda vetado en este teléfono y la
 *    próxima carga va por la CPU.
 *
 * Pura: la lectura y escritura del fichero las hace LlamaEngine. Sin datos
 * del usuario: solo nombres de dispositivo y una hora.
 */

export const ACCEL_GUARD_FILE = "nido-accel-guard.json";

/** Tope de higiene de la lista de vetados (un teléfono tiene uno o dos aceleradores). */
export const ACCEL_GUARD_MAX_BARRED = 8;

export interface AccelGuardRecord {
  /** La carga acelerada en vuelo, si el proceso murió dentro de ella. */
  pending: { device: string; at: number } | null;
  /** Dispositivos que ya tumbaron el proceso en este teléfono. */
  barred: string[];
}

export const EMPTY_ACCEL_GUARD: AccelGuardRecord = { pending: null, barred: [] };

const validName = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200;

/** Lectura tolerante: lo ilegible es un registro vacío; nunca lanza. */
export function parseAccelGuard(raw: string | null | undefined): AccelGuardRecord {
  if (!raw) return { pending: null, barred: [] };
  try {
    const p = JSON.parse(raw) as Partial<AccelGuardRecord> | null;
    if (!p || typeof p !== "object" || Array.isArray(p)) return { pending: null, barred: [] };
    const pending =
      p.pending &&
      typeof p.pending === "object" &&
      validName((p.pending as { device?: unknown }).device) &&
      typeof (p.pending as { at?: unknown }).at === "number" &&
      Number.isFinite((p.pending as { at: number }).at)
        ? { device: (p.pending as { device: string }).device, at: (p.pending as { at: number }).at }
        : null;
    const barred = Array.isArray(p.barred)
      ? [...new Set(p.barred.filter(validName))].slice(0, ACCEL_GUARD_MAX_BARRED)
      : [];
    return { pending, barred };
  } catch {
    return { pending: null, barred: [] };
  }
}

/**
 * Al abrir una carga: una anotación que sigue en vuelo es una carga
 * acelerada que no volvió — el dispositivo pasa a vetado. Devuelve el
 * mismo objeto si no hay nada que asentar (el llamador no escribe).
 */
export function settleAccelGuard(record: AccelGuardRecord): {
  record: AccelGuardRecord;
  newlyBarred: string | null;
} {
  if (!record.pending) return { record, newlyBarred: null };
  const device = record.pending.device;
  const barred = record.barred.includes(device)
    ? record.barred
    : [...record.barred, device].slice(-ACCEL_GUARD_MAX_BARRED);
  return { record: { pending: null, barred }, newlyBarred: device };
}

/** Anota la carga acelerada en vuelo (antes de initLlama). */
export function markAccelPending(record: AccelGuardRecord, device: string, now: number): AccelGuardRecord {
  return { pending: { device, at: now }, barred: record.barred };
}

/** initLlama volvió (con contexto o con error de JS): ya no hay nada en vuelo. */
export function clearAccelPending(record: AccelGuardRecord): AccelGuardRecord {
  return record.pending ? { pending: null, barred: record.barred } : record;
}
