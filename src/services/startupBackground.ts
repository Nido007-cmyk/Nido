/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * startupBackground.ts — CM-2 (auditoría completa 2026-12-06): los dos
 * arranques en segundo plano de App.tsx ya no tragan sus fallos en
 * silencio.
 *
 * Antes: `startActionLogPersistence` y la carga de herramientas
 * deshabilitadas corrían tras `.catch(() => {})`. Si la persistencia del
 * registro de acciones fallaba al arrancar, la sesión quedaba sin
 * registro y sin aviso; si los ajustes no se leían, se arrancaba con
 * todas las herramientas activas sin dejar rastro de por qué.
 *
 * Ahora, con el patrón de diagnóstico local de la casa (console.warn con
 * etiqueta `[startup]`, solo el mensaje del error, nunca datos del
 * usuario — el mismo que usan installFirstRunPacks y la recuperación de
 * rekey en App.tsx):
 * - La persistencia del registro se REINTENTA una vez; si el reintento
 *   también falla, el estado queda marcado como "failed" en
 *   `getActionLogPersistenceState()` y el fallo queda en el diagnóstico.
 * - La carga de herramientas deshabilitadas registra el fallo y conserva
 *   el comportamiento deliberado: arrancar con todas activas (las
 *   confirmaciones y la política de seguridad siguen aplicando igual).
 *
 * Las cargas reales (imports dinámicos) las inyecta App.tsx; aquí vive la
 * política, testeable sin renderizar la app.
 */

type WarnFn = (message: string, detail: string) => void;

const defaultWarn: WarnFn = (message, detail) => {
  console.warn(`[startup] ${message}:`, detail);
};

function detailOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export type ActionLogPersistenceState = "pending" | "started" | "failed";

let actionLogPersistenceState: ActionLogPersistenceState = "pending";

/** Estado de la persistencia del registro de acciones en esta sesión. */
export function getActionLogPersistenceState(): ActionLogPersistenceState {
  return actionLogPersistenceState;
}

/** Solo para tests: restablece el estado entre casos. */
export function resetActionLogPersistenceStateForTests(): void {
  actionLogPersistenceState = "pending";
}

/**
 * Arranca la persistencia del registro de acciones con un reintento.
 * Devuelve true si arrancó (a la primera o al reintento). Nunca lanza:
 * un fallo aquí no debe tumbar el arranque, pero tampoco debe ser
 * silencioso — queda en el diagnóstico local y marcado en el estado.
 */
export async function startActionLogPersistenceWithRetry(
  load: () => Promise<void> | void,
  warn: WarnFn = defaultWarn,
): Promise<boolean> {
  try {
    await load();
    actionLogPersistenceState = "started";
    return true;
  } catch (first) {
    warn("persistencia del registro de acciones falló; reintentando", detailOf(first));
    try {
      await load();
      actionLogPersistenceState = "started";
      return true;
    } catch (second) {
      actionLogPersistenceState = "failed";
      warn(
        "persistencia del registro de acciones no arrancó; esta sesión queda sin registro guardado",
        detailOf(second),
      );
      return false;
    }
  }
}

/**
 * Carga las herramientas que el usuario apagó y las aplica. Si los
 * ajustes no se pueden leer, se registra el fallo en el diagnóstico
 * local y se arranca con todas activas (comportamiento deliberado: las
 * confirmaciones y la política de seguridad siguen aplicando igual).
 * Devuelve true si los ajustes se leyeron y aplicaron. Nunca lanza.
 */
export async function loadDisabledToolsWithDiagnostic(
  load: () => Promise<readonly string[]>,
  apply: (names: readonly string[]) => void,
  warn: WarnFn = defaultWarn,
): Promise<boolean> {
  try {
    apply(await load());
    return true;
  } catch (e) {
    warn(
      "herramientas deshabilitadas no se pudieron leer; se arranca con todas activas",
      detailOf(e),
    );
    return false;
  }
}
