/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * toolPermissions.ts — herramientas que el usuario desactivó.
 *
 * El usuario puede apagar cualquier herramienta del agente. Solo se puede
 * restringir: no existe un modo «permitir sin preguntar», así que este
 * ajuste nunca relaja la política de seguridad ni las confirmaciones.
 *
 * El conjunto vive en memoria (consulta síncrona desde el despachador) y la
 * capa de ajustes lo carga al arrancar y lo guarda al cambiar.
 *
 * Auditoría 0.1.138 (H-10), decisión del dueño: falla cerrado. Mientras la
 * lista del usuario no se ha leído («pending») o si no se pudo leer
 * («unreadable»), TODAS las herramientas cuentan como apagadas: no se puede
 * saber cuáles apagó el usuario, y encenderlas todas sería saltarse su
 * decisión. En ese estado tampoco se acepta cambiar un interruptor, porque
 * guardar la lista parcial pisaría la que el usuario tiene guardada.
 */

export type ToolPermissionsState = "pending" | "loaded" | "unreadable";

/** Por qué una herramienta cuenta como apagada (para el texto que se muestra). */
export type ToolOffReason = "user" | "pending" | "unreadable";

/**
 * H-3 (auditoría de Claude sobre la 0.1.141): el tipo de bloqueo
 * cuando la lista no se pudo leer. «damaged»: los ajustes están
 * dañados o la marca de «sin confirmar» quedó escrita en el fichero;
 * reintentar lee lo mismo, así que los textos no lo ofrecen y apuntan
 * a la única salida (empezar con todas apagadas). «transient»: la
 * lectura murió por un fallo pasajero de E/S sin juzgar el fichero;
 * un reintento sí puede salir del bloqueo. Lo anota
 * getDisabledToolNames (settings) en la lectura que falla, y este
 * módulo lo recoge cuando la lista se marca ilegible.
 */
export type ToolPermissionsUnreadableKind = "damaged" | "transient";

let disabled = new Set<string>();
let state: ToolPermissionsState = "pending";
let unreadableKind: ToolPermissionsUnreadableKind | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      // Un oyente roto (una pantalla) no debe impedir avisar a los demás.
    }
  }
}

/** Avisa cuando cambia el estado o la lista. Devuelve la baja. */
export function onToolPermissionsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToolPermissionsState(): ToolPermissionsState {
  return state;
}

export function isToolDisabled(name: string): boolean {
  return state !== "loaded" || disabled.has(name);
}

/** null si la herramienta está activa; si no, por qué está apagada. */
export function toolOffReason(name: string): ToolOffReason | null {
  if (state !== "loaded") return state;
  return disabled.has(name) ? "user" : null;
}

/** La lista del usuario (vacía mientras no se haya leído). */
export function getDisabledTools(): string[] {
  return [...disabled].sort();
}

/** Sustituye el conjunto completo con la lista leída (carga desde ajustes, tests). */
export function setDisabledTools(names: readonly string[]): void {
  disabled = new Set(names.filter((n) => typeof n === "string" && n.length > 0));
  state = "loaded";
  notify();
}

/** La lista del usuario no se pudo leer: todas apagadas hasta que se lea. */
export function markToolPermissionsUnreadable(): void {
  disabled = new Set();
  state = "unreadable";
  notify();
}

/**
 * Anota el tipo de bloqueo de la última lectura fallida de la lista
 * (lo llama getDisabledToolNames, en settings, justo antes de fallar).
 */
export function noteToolPermissionsBlockKind(kind: ToolPermissionsUnreadableKind): void {
  unreadableKind = kind;
}

/** El tipo de bloqueo vigente, o null si la lista se leyó o no se sabe. */
export function getToolPermissionsUnreadableKind(): ToolPermissionsUnreadableKind | null {
  return state === "unreadable" ? unreadableKind : null;
}

/** Solo para pruebas: vuelve al estado de arranque. */
export function resetToolPermissionsForTests(): void {
  disabled = new Set();
  state = "pending";
  unreadableKind = null;
  listeners.clear();
}

export function setToolDisabled(name: string, off: boolean): string[] {
  if (state !== "loaded") {
    throw new Error(
      "Los permisos del agente no se han leído; no se cambia ningún interruptor para no pisar la lista guardada.",
    );
  }
  const next = new Set(disabled);
  if (off) next.add(name);
  else next.delete(name);
  disabled = next;
  notify();
  return getDisabledTools();
}
