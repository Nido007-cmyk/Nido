/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MF5): scheduleTaskReminder dice si el aviso quedó
 * programado, para que la tarjeta de tareas pueda avisar cuando no.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({ ok: true, calls: [] as Array<Date | null> }));
vi.mock("../../notify/notifications", () => ({
  scheduleTaskNotification: vi.fn(async (_id: string, _t: string, _b: string, at: Date | null) => {
    state.calls.push(at);
    return at ? state.ok : false;
  }),
}));

import { scheduleTaskReminder } from "./runScheduled";

const strings = { dueTitle: (n: string) => n, dueBody: "b" };

beforeEach(() => {
  state.ok = true;
  state.calls = [];
});

describe("scheduleTaskReminder", () => {
  it("activa y programada: true", async () => {
    expect(await scheduleTaskReminder({ id: "t", name: "n", enabled: true }, Date.now() + 60_000, strings)).toBe(true);
  });
  it("activa y el sistema no la programó: false", async () => {
    state.ok = false;
    expect(await scheduleTaskReminder({ id: "t", name: "n", enabled: true }, Date.now() + 60_000, strings)).toBe(false);
  });
  it("apagada: quita el aviso y cuenta como bien", async () => {
    state.ok = false;
    expect(await scheduleTaskReminder({ id: "t", name: "n", enabled: false }, Date.now() + 60_000, strings)).toBe(true);
    expect(state.calls).toEqual([null]);
  });
});
