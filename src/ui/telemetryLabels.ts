/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría de UI 2026-12-15: Telemetría y Evaluación enseñaban los
// valores internos tal cual («summarize», «resident», «n/a», «adaptive»)
// a quien usa la app en español o portugués. Aquí viven las etiquetas
// legibles; telemetryLabels.test.ts exige las tres lenguas para cada valor.
import type { TaskType } from "../routing/types";
import type { ModelResidency } from "../routing/executor";

type T = (key: string) => string;

/** Todos los tipos de tarea: el compilador avisa si falta o sobra uno. */
export const TASK_TYPE_KEYS = {
  greeting: true,
  conversation: true,
  chat: true,
  lookup: true,
  research: true,
  summarize: true,
  compare: true,
  calculate: true,
  extract: true,
  translate: true,
  code: true,
  photo: true,
  unknown: true,
} as const satisfies Record<TaskType, true>;

export const RESIDENCY_KEYS = {
  cold: true,
  switched: true,
  resident: true,
} as const satisfies Record<ModelResidency, true>;

/** Nombre legible del tipo de tarea; «—» si no hay dato. */
export function taskTypeLabel(t: T, taskType: string | undefined | null): string {
  if (!taskType) return "—";
  return taskType in TASK_TYPE_KEYS
    ? t(`telemetryLabels.taskType.${taskType}`)
    : t("telemetryLabels.taskType.unknown");
}

/** Cómo estaba el modelo al empezar: cargado, en frío o cambiado. */
export function residencyLabel(t: T, residency: string | undefined | null): string {
  if (!residency || !(residency in RESIDENCY_KEYS)) return t("telemetryLabels.residency.none");
  return t(`telemetryLabels.residency.${residency}`);
}
