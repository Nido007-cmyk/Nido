/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const setBackgroundColorAsync = vi.fn(async (_c: string) => {});
vi.mock("expo-system-ui", () => ({ setBackgroundColorAsync: (c: string) => setBackgroundColorAsync(c) }));

import { syncWindowBackground, resetWindowBackgroundForTests } from "./systemUi";

describe("syncWindowBackground", () => {
  beforeEach(() => {
    setBackgroundColorAsync.mockReset();
    setBackgroundColorAsync.mockImplementation(async () => {});
    resetWindowBackgroundForTests();
  });

  it("solo llama a la parte nativa cuando el color cambia", () => {
    syncWindowBackground("#F6F4EF");
    syncWindowBackground("#F6F4EF");
    syncWindowBackground("#0E1411");
    expect(setBackgroundColorAsync.mock.calls).toEqual([["#F6F4EF"], ["#0E1411"]]);
  });

  it("si falla, no rompe nada y el mismo color se vuelve a intentar", async () => {
    setBackgroundColorAsync.mockImplementationOnce(async () => {
      throw new Error("sin ventana");
    });
    expect(() => syncWindowBackground("#0E1411")).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
    syncWindowBackground("#0E1411");
    expect(setBackgroundColorAsync).toHaveBeenCalledTimes(2);
  });
});
