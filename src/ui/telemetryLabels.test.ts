/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría de UI 2026-12-15: Telemetría y Evaluación pintaban valores
// internos («summarize», «resident», «n/a», «adaptive») en vez de texto
// para personas. Cada valor tiene etiqueta en las tres lenguas y las dos
// pantallas pasan por telemetryLabels.ts.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { TASK_TYPE_KEYS, RESIDENCY_KEYS, taskTypeLabel, residencyLabel } from "./telemetryLabels";

const LOCALES = { en, es, pt } as const;
type Labels = { taskType: Record<string, string>; residency: Record<string, string>; adaptive: string };

describe("etiquetas de telemetría", () => {
  for (const [lang, loc] of Object.entries(LOCALES)) {
    const labels = (loc as unknown as { telemetryLabels: Labels }).telemetryLabels;
    it(`${lang}: cada tipo de tarea y cada estado del modelo tienen texto`, () => {
      for (const k of Object.keys(TASK_TYPE_KEYS)) {
        expect(typeof labels.taskType[k], `${lang} taskType.${k}`).toBe("string");
        expect(labels.taskType[k].trim().length).toBeGreaterThan(0);
      }
      for (const k of [...Object.keys(RESIDENCY_KEYS), "none"]) {
        expect(typeof labels.residency[k], `${lang} residency.${k}`).toBe("string");
      }
      expect(labels.adaptive.trim().length).toBeGreaterThan(0);
      expect(Object.keys(labels.taskType).sort()).toEqual(Object.keys(TASK_TYPE_KEYS).sort());
    });
  }

  it("las funciones nunca devuelven el valor interno ni «n/a»", () => {
    const t = (k: string) => k.split(".").reduce<any>((o, p) => o?.[p], es) ?? k;
    expect(taskTypeLabel(t, "summarize")).toBe("Resumen");
    expect(taskTypeLabel(t, undefined)).toBe("—");
    expect(taskTypeLabel(t, "algo-nuevo")).toBe("Sin clasificar");
    expect(residencyLabel(t, "resident")).toBe("Ya cargado");
    expect(residencyLabel(t, undefined)).toBe("Sin dato");
  });

  it("Telemetría y Evaluación no pintan los valores en crudo", () => {
    for (const file of ["ExecutionTelemetryScreen.tsx", "EvaluationScreen.tsx"]) {
      const src = fs.readFileSync(path.join(__dirname, file), "utf8");
      expect(src, file).not.toMatch(/\{r\.taskType \?\?/);
      expect(src, file).not.toMatch(/\{r\.modelResidency \?\?/);
      expect(src, file).not.toMatch(/>adaptive</);
      expect(src, file).not.toMatch(/"n\/a"/);
    }
  });
});
