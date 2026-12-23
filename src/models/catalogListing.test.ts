/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi } from "vitest";

// defaultModel.ts reads the native ram-monitor; the guard below only
// needs its pure choice list (same mock as defaultModel.test.ts).
vi.mock("ram-monitor", () => ({
  getDeviceTotalRamBytes: () => 0,
  getMemoryInfo: () => ({ rssBytes: 0, totalPssBytes: 0 }),
}));

import { MODEL_CATALOG, REQUIRED_MODELS, isListedModel } from "./manifest";
import { setupLlmChoices } from "./defaultModel";

describe("isListedModel — retired models leave the lists, not the phones that have them", () => {
  it("a normal entry is always listed", () => {
    expect(isListedModel({}, false)).toBe(true);
    expect(isListedModel({}, true)).toBe(true);
    expect(isListedModel({ hidden: false }, false)).toBe(true);
  });

  it("a hidden entry is listed only when the phone already has it", () => {
    expect(isListedModel({ hidden: true }, false)).toBe(false);
    expect(isListedModel({ hidden: true }, true)).toBe(true);
  });

  it("a hidden entry with orphan bytes is listed, so they can be managed (auditoría 0.1.143)", () => {
    // An outdated file (statusOf never deletes it) or a paused partial
    // download: without the card there is no way to resume or delete
    // those gigabytes from the app.
    expect(isListedModel({ hidden: true }, false, true)).toBe(true);
    expect(isListedModel({ hidden: true }, false, false)).toBe(false);
    expect(isListedModel({}, false, true)).toBe(true);
  });

  it("Phi-3.5-mini is the retired entry, and it stays in the catalog", () => {
    const phi = MODEL_CATALOG.find((m) => m.id === "phi-3.5-mini-instruct-q4km");
    expect(phi).toBeDefined();
    expect(phi?.hidden).toBe(true);
    expect(isListedModel(phi!, false)).toBe(false);
    expect(isListedModel(phi!, true)).toBe(true);
    expect(isListedModel(phi!, false, true)).toBe(true);
  });

  it("guardrail: nothing required and nothing the setup offers is hidden", () => {
    for (const m of REQUIRED_MODELS) {
      expect(m.hidden, m.id).toBeFalsy();
    }
    for (const m of setupLlmChoices()) {
      expect(m.hidden, m.id).toBeFalsy();
    }
    // The hidden set is exactly the retired one — hiding anything else
    // is a deliberate act that must update this test, not a side effect.
    expect(MODEL_CATALOG.filter((m) => m.hidden).map((m) => m.id)).toEqual(["phi-3.5-mini-instruct-q4km"]);
  });
});
