/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * scheduledCheck.ts — la revisión de tareas programadas del chat,
 * sacada de ChatScreen para poder probarla sin renderizar la pantalla.
 *
 * Auditoría profesional 2026-12-15:
 * - MF1: desde la carga del modelo «cuando se necesita» (2026-11-11) el
 *   LLM no está residente al abrir la app, y la revisión salía con
 *   `if (!llamaEngine.isLoaded) return;`. Una tarea vencida no corría
 *   nunca salvo que la persona hubiera escrito en el chat en los
 *   últimos tres minutos. Ahora, con tareas vencidas, se carga el
 *   modelo con el mismo camino del chat (pre-vuelo de memoria incluido).
 * - MF8: al terminar, la marca «deteniendo» no se limpiaba y el botón
 *   de parar no cortaba el bucle de la tarea. Ahora la pasada lleva su
 *   propia señal de aborto y la marca se limpia siempre.
 */

export interface ScheduledCheckDeps {
  /** ¿Hay una respuesta del chat en curso? */
  isGenerating(): boolean;
  /** Candado compartido con send(): nunca dos generaciones a la vez. */
  tryAcquire(): boolean;
  release(): void;
  hasDueTasks(): Promise<boolean>;
  /** Carga el LLM si hace falta. false = no cupo o falló. */
  ensureModel(): Promise<boolean>;
  setBusy(busy: boolean): void;
  /** Publica el controlador para que el botón de parar lo aborte. */
  setAbortController(ctrl: AbortController | null): void;
  /** Limpia la marca «deteniendo» de la interfaz. */
  clearStopping(): void;
  run(signal: AbortSignal): Promise<unknown>;
}

/** true si llegó a ejecutar la pasada. Nunca lanza. */
export async function runScheduledCheck(deps: ScheduledCheckDeps): Promise<boolean> {
  if (deps.isGenerating()) return false;
  if (!deps.tryAcquire()) return false;
  let busy = false;
  let ctrl: AbortController | null = null;
  try {
    if (!(await deps.hasDueTasks())) return false;
    if (!(await deps.ensureModel())) return false;
    busy = true;
    deps.setBusy(true);
    ctrl = new AbortController();
    deps.setAbortController(ctrl);
    await deps.run(ctrl.signal);
    return true;
  } catch {
    // Una pasada fallida se reintenta en la siguiente revisión.
    return false;
  } finally {
    if (ctrl) deps.setAbortController(null);
    if (busy) {
      deps.setBusy(false);
      deps.clearStopping();
    }
    deps.release();
  }
}
