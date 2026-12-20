/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// D-07: resolveActiveModel must not hand the chat a catalog model whose
// file is no longer on disk; it falls back to the kind's default.

import { describe, it, expect, vi, beforeEach } from "vitest";

const getInfoMock = vi.fn(async (_path: string) => ({ exists: true }) as { exists: boolean });
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  getInfoAsync: (p: string) => getInfoMock(p),
}));

const activeIdMock = vi.fn(async (_kind: string) => null as string | null);
vi.mock("../../models/settings", () => ({
  getActiveModelId: (k: string) => activeIdMock(k),
}));

vi.mock("../../models/modelTrust", () => ({
  assetPath: (a: { filename: string }) => `file:///docs/${a.filename}`,
}));

vi.mock("../../models/defaultModel", () => ({
  defaultLlmForDevice: () => ({ id: "fallback-llm", kind: "llm", filename: "fallback.gguf" }),
}));

vi.mock("ram-monitor", () => ({ getCrashReport: () => null }));

import { resolveActiveModel } from "./chatScreenModel";
import { MODEL_CATALOG } from "../../models/manifest";

const optionalLlm = MODEL_CATALOG.find((m) => m.kind === "llm" && !m.required)!;

beforeEach(() => {
  getInfoMock.mockClear();
  getInfoMock.mockImplementation(async () => ({ exists: true }));
  activeIdMock.mockClear();
  activeIdMock.mockImplementation(async () => null);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("resolveActiveModel (D-07)", () => {
  it("returns the active model when its file is on disk", async () => {
    activeIdMock.mockImplementation(async () => optionalLlm.id);
    const got = await resolveActiveModel("llm");
    expect(got.id).toBe(optionalLlm.id);
    expect(getInfoMock).toHaveBeenCalledWith(`file:///docs/${optionalLlm.filename}`);
  });

  it("falls back to the default when the active model's file is gone", async () => {
    activeIdMock.mockImplementation(async () => optionalLlm.id);
    getInfoMock.mockImplementation(async () => ({ exists: false }));
    const got = await resolveActiveModel("llm");
    expect(got.id).toBe("fallback-llm");
  });

  it("falls back when the existence check itself fails", async () => {
    activeIdMock.mockImplementation(async () => optionalLlm.id);
    getInfoMock.mockImplementation(async () => {
      throw new Error("fs unavailable");
    });
    const got = await resolveActiveModel("llm");
    expect(got.id).toBe("fallback-llm");
  });

  it("keeps the no-active-id behavior (default, no disk check)", async () => {
    const got = await resolveActiveModel("llm");
    expect(got.id).toBe("fallback-llm");
    expect(getInfoMock).not.toHaveBeenCalled();
  });
});
