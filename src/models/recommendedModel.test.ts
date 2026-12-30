/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("ram-monitor", () => ({ getMemoryInfo: () => null, getDeviceTotalRamBytes: () => 0 }));

import { MODEL_CATALOG } from "./manifest";
import { defaultLlmForRam, PREFERRED_LLM_ID, setupLlmChoices } from "./defaultModel";
import { hasEightGb, RECOMMENDED_LLM_ID, recommendedLlm } from "./recommendedModel";

const GiB = 1024 ** 3;
const MiB = 1024 ** 2;

describe("Gemma 4 E2B, desde 8 GB", () => {
  // Lo que Android deja usar en teléfonos de 8 GB, sin la cifra de la caja (antes de Android 14).
  it.each([7.0, 7.27, 7.43, 7.65, 8])("uno de 8 GB que informa %s GiB: sí", (g) => {
    expect(recommendedLlm({ totalBytes: g * GiB }, "es")?.id).toBe(RECOMMENDED_LLM_ID);
  });
  it.each([5.3, 5.6, 5.9, 6])("uno de 6 GB que informa %s GiB: no", (g) => {
    expect(recommendedLlm({ totalBytes: g * GiB }, "es")).toBeNull();
  });
  it("con la cifra de la caja, manda ella", () => {
    expect(hasEightGb({ totalBytes: 6.7 * GiB, advertisedBytes: 8e9 })).toBe(true);
    expect(hasEightGb({ totalBytes: 7.4 * GiB, advertisedBytes: 8 * GiB })).toBe(true);
    expect(hasEightGb({ totalBytes: 5.7 * GiB, advertisedBytes: 6 * GiB })).toBe(false);
  });
  it("12 GB también; 4 GB, 3416 MiB y sin lectura, no", () => {
    expect(recommendedLlm({ totalBytes: 11.2 * GiB, advertisedBytes: 12e9 }, "es")?.id).toBe(RECOMMENDED_LLM_ID);
    for (const totalBytes of [3.7 * GiB, 3416 * MiB, 0, -1, Number.NaN]) expect(recommendedLlm({ totalBytes }, "es")).toBeNull();
  });
  it("pesa casi el triple que el normal, como dice el texto", () => {
    const size = (id: string): number => MODEL_CATALOG.find((m) => m.id === id)!.sizeBytes;
    const times = size(RECOMMENDED_LLM_ID) / size(PREFERRED_LLM_ID);
    expect(times).toBeGreaterThan(2.7);
    expect(times).toBeLessThan(3);
  });
  it("solo en español: en inglés y portugués no acierta más que el de serie", () => {
    for (const lang of ["en", "pt"] as const) expect(recommendedLlm({ totalBytes: 11.2 * GiB, advertisedBytes: 12e9 }, lang)).toBeNull();
  });
  it("el de serie no cambia: con 8 GB sigue siendo el normal", () => {
    expect(defaultLlmForRam(8 * GiB).id).toBe(PREFERRED_LLM_ID);
    expect(setupLlmChoices().map((m) => m.id)).not.toContain(RECOMMENDED_LLM_ID);
  });
});
