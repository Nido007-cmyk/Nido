/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** La medida rápida: por defecto, con los modelos instalados, y al final uno al lado del otro. */
import { describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import type { RunEvaluationOptions } from "../eval/evalHarness";
import type { EvalResultRow } from "../eval/evalHarness.pure";

const mockRun = jest.fn<(o: RunEvaluationOptions) => Promise<unknown>>();
jest.mock("../eval/evalHarness", () => ({
  listInstalledEvalModels: async () => [{ id: "uno", label: "Uno" }, { id: "dos", label: "Dos" }],
  runEvaluation: (o: RunEvaluationOptions) => mockRun(o),
  exportEvalResults: jest.fn(),
}));
jest.mock("../eval/deviceEvalRequest", () => ({ runDeviceEvalRequest: jest.fn() }));
jest.mock("../eval/pbkdf2Bench", () => ({ runPbkdf2Benchmark: jest.fn(), abortPbkdf2Benchmark: jest.fn(), Pbkdf2BenchAborted: class extends Error {} }));
jest.mock("../inference/LlamaEngine", () => ({ llamaEngine: { stop: jest.fn() } }));
jest.mock("../models/settings", () => ({ getRoutingPreset: async () => "balanced" }));
jest.mock("../services/haptics", () => ({ impact: jest.fn(), ImpactFeedbackStyle: { Light: "l", Medium: "m" } }));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string, v?: Record<string, unknown>) => (v ? `${k} ${Object.values(v).join("|")}` : k), i18n: { language: "es" } }),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("./theme", () => {
  const { daylightTheme } = jest.requireActual("./theme/colors") as typeof import("./theme/colors");
  const { getTypography } = jest.requireActual("./theme/typography") as typeof import("./theme/typography");
  return { useTheme: () => ({ themeId: "daylight", fontScale: "standard", colors: daylightTheme, typography: getTypography("standard") }) };
});
jest.mock("./theme/ThemeContext", () => {
  const { daylightTheme } = jest.requireActual("./theme/colors") as typeof import("./theme/colors");
  return { useTheme: () => ({ themeId: "daylight", fontScale: "standard", colors: daylightTheme }) };
});

import { EvaluationScreen } from "./EvaluationScreen";

describe("medida rápida", () => {
  it("pregunta en español a los modelos instalados y los compara", async () => {
    mockRun.mockImplementation(async ({ configs, queries, onRow }) => {
      const rows = configs.map((c, i) => ({
        configId: c.kind === "model" ? `model:${c.modelId}` : "adaptive",
        configLabel: c.label,
        queryId: queries![0]!.id,
        outcome: "success",
        answer: `respuesta ${i}`,
        retrievedTitles: [],
        ttftMs: 1000 * (i + 1),
        totalLatencyMs: 9000,
        tokPerSec: 6.2,
      })) as unknown as EvalResultRow[];
      rows.forEach((r) => onRow?.(r));
      return { runId: "r", rows, savedPath: "x", stopped: false };
    });
    await render(<EvaluationScreen />);
    await act(async () => void fireEvent.press(await screen.findByRole("button", { name: "evaluation.run" })));
    const { configs, queries } = mockRun.mock.calls[0]![0];
    expect(configs.map((c) => c.kind)).toEqual(["model", "model"]);
    expect(queries).toHaveLength(5);
    expect(queries![0]!.query).toMatch(/oxida/);
    expect(screen.getByTestId("eval-summary-model:uno")).toBeTruthy();
    expect(screen.getByTestId("eval-summary-model:dos")).toBeTruthy();
    expect(screen.getByText("respuesta 1")).toBeTruthy();
  });

  it("la completa sigue ahí", async () => {
    await render(<EvaluationScreen />);
    await fireEvent.press(await screen.findByTestId("eval-full"));
    expect(screen.getByText("evaluation.fullBody")).toBeTruthy();
  });
});
