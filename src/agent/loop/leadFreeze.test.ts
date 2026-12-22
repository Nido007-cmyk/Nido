/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo-sqlite", () => ({}));

import { extractReminderAction, isOrderLead } from "./actionRouter";

describe("muletillas repetidas no congelan la app (auditoría 2026-12-21)", () => {
  it("«você pode» cuarenta veces antes de un recordatorio", () => {
    const t = performance.now();
    expect(isOrderLead(`${"você pode ".repeat(40)}x`)).toBe(false);
    extractReminderAction(`${"você pode ".repeat(300)}x, recuérdame comprar pan mañana a las 5`);
    expect(performance.now() - t).toBeLessThan(2_000);
  });

  it("las muletillas de siempre siguen valiendo", () => {
    for (const lead of ["você pode", "voce pode, por favor", "oye nido,", "can you please", "me puedes", "ok, mejor"]) {
      expect(isOrderLead(lead)).toBe(true);
    }
    expect(isOrderLead("você poderia")).toBe(false);
  });
});
