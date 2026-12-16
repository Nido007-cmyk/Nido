/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría de UI 2026-12-15: los permisos del agente y su historial
// enseñaban el nombre interno de cada herramienta («save_note») y la
// descripción que lee el modelo, escrita solo en español, también a quien
// usa la app en inglés o portugués. Aquí se resuelve el nombre y la
// descripción para personas; agentToolLabels.test.ts exige las tres
// lenguas para cada herramienta de LOCAL_TOOLS.
type T = (key: string, options: { defaultValue: string }) => string;

/** Nombre legible de una herramienta; el interno solo si ya no existe. */
export function agentToolLabel(t: T, name: string): string {
  return t(`agentPermissions.tools.${name}.label`, { defaultValue: name });
}

/** Qué hace la herramienta, dicho para la persona y no para el modelo. */
export function agentToolDescription(t: T, name: string): string {
  return t(`agentPermissions.tools.${name}.description`, { defaultValue: "" });
}
