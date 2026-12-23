/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
// 0.1.118: «Pico de la sesión» usa el pico que guarda el kernel (VmHWM)
// cuando el build lo trae, no solo lo que pillaba el muestreo.
import { describe, expect, it, vi } from "vitest";

const mem = { rssBytes: 200, totalPssBytes: 180, peakRssBytes: 900 as number | undefined };
vi.mock("ram-monitor", () => ({ getMemoryInfo: () => ({ ...mem }) }));

describe("pico de RSS de la sesión", () => {
  it("toma el pico del kernel aunque el RSS de ahora sea menor", async () => {
    const { getAppPeakRssBytes } = await import("./telemetry");
    expect(getAppPeakRssBytes()).toBe(900);
    mem.peakRssBytes = 500; // nunca baja: es un máximo
    expect(getAppPeakRssBytes()).toBe(900);
  });

  it("sin VmHWM manda el RSS de ahora, y el pico tampoco baja", async () => {
    vi.resetModules();
    mem.peakRssBytes = undefined;
    const { getAppPeakRssBytes } = await import("./telemetry");
    expect(getAppPeakRssBytes()).toBe(200);
    mem.rssBytes = 150;
    expect(getAppPeakRssBytes()).toBe(200);
  });

  it("2026-12-21: nadie consulta la memoria mientras no se pide", async () => {
    vi.resetModules();
    vi.useFakeTimers();
    try {
      await import("./telemetry");
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
