/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Cada arranque vuelve a programar lo que tiene que sonar: recordatorios y
 * tareas. En la 0.1.96, porque las alarmas de expo-notifications apuntaban a un
 * receptor que ya no existe; desde la 0.1.157, siempre: de la 0.1.99 a la 0.1.156
 * el teléfono no llegó a guardar ninguno, y al abrir la versión nueva se ponen
 * todos otra vez.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  migrated: false,
  reminders: [] as Array<{ id: string; text: string; due_at: string | null; repeat: string | null; done: number }>,
  tasks: [] as Array<{ id: string; name: string; enabled: boolean; nextRunAt: number | null }>,
  scheduledReminders: [] as Array<[string, string, number, string | null | undefined, unknown]>,
  scheduledTasks: [] as Array<[string, string, string, number]>,
}));

vi.mock("../notify/notifications", () => ({
  initNotifications: async () => true,
  notifyNow: async () => {},
  refreshBriefingNotifications: async () => {},
  nextBriefingTimes: () => [new Date(2026, 11, 16, 8, 0)],
  cancelBriefingNotification: async () => {},
  cancelReminderNotification: async () => {},
  scheduleReminderNotification: async (id: string, text: string, at: Date, repeat?: string | null, opts?: unknown) => {
    state.scheduledReminders.push([id, text, at.getTime(), repeat, opts]);
    return true;
  },
  scheduleTaskNotification: async (id: string, title: string, body: string, at: Date) => {
    state.scheduledTasks.push([id, title, body, at.getTime()]);
    return true;
  },
  reminderNotificationTitle: () => "",
  consumeEngineMigration: async () => state.migrated,
}));
vi.mock("../agent/memory/memoryStore", () => ({
  getDueReminders: async () => [],
  completeReminder: async () => {},
  listReminders: async () => state.reminders,
  snapshot: async () => ({ facts: [] }),
}));
vi.mock("../agent/scheduled/taskStore", () => ({ listTasks: async () => state.tasks }));
vi.mock("../agent/tools/handlers", () => ({ upcomingEventsForBriefing: async () => null }));
vi.mock("../models/settings", () => ({
  getDailySummaryEnabled: async () => false,
  getDisabledToolNames: async () => [],
  getLanguageId: async () => "en",
}));

import { resyncTasks, runStartupRoutines } from "./startup";

const HOUR = 3_600_000;
const now = Date.now();
const iso = (ms: number) => new Date(ms).toISOString();

beforeEach(() => {
  state.migrated = false;
  state.scheduledReminders = [];
  state.scheduledTasks = [];
  state.reminders = [
    { id: "futuro", text: "Llamar al médico", due_at: iso(now + 2 * HOUR), repeat: null, done: 0 },
    { id: "pasado", text: "Ya vencido", due_at: iso(now - 2 * HOUR), repeat: null, done: 0 },
    { id: "sin-fecha", text: "Algún día", due_at: null, repeat: null, done: 0 },
    { id: "diario", text: "Pastilla", due_at: iso(now + HOUR), repeat: "day", done: 0 },
  ];
  state.tasks = [
    { id: "t-activa", name: "Resumen", enabled: true, nextRunAt: now + 3 * HOUR },
    { id: "t-apagada", name: "Apagada", enabled: false, nextRunAt: now + 3 * HOUR },
    { id: "t-sin-hora", name: "Sin hora", enabled: true, nextRunAt: null },
  ];
});

describe("resyncTasks (parte pura)", () => {
  it("solo las tareas activas con hora por llegar", async () => {
    const tasks: string[] = [];
    const past = { id: "t-pasada", name: "Pasada", enabled: true, nextRunAt: now - HOUR };
    const out = await resyncTasks({ tasks: [...state.tasks, past], now, scheduleTask: async (t) => tasks.push(t.id) });
    expect(tasks).toEqual(["t-activa"]);
    expect(out).toBe(1);
  });

  it("un fallo al programar una no corta las demás", async () => {
    const seen: string[] = [];
    await resyncTasks({
      tasks: ["a", "b"].map((id) => ({ id, name: id, enabled: true, nextRunAt: now + HOUR })),
      now,
      scheduleTask: async (t) => {
        seen.push(t.id);
        if (t.id === "a") throw new Error("sin permiso");
      },
    });
    expect(seen).toEqual(["a", "b"]);
  });
});

describe("runStartupRoutines", () => {
  it.each([false, true])("pone lo que tiene que sonar, venga o no de una versión con expo (%s), sin ofrecer nada", async (migrated) => {
    state.migrated = migrated;
    await runStartupRoutines();
    expect(state.scheduledReminders).toEqual([
      ["futuro", "Llamar al médico", new Date(state.reminders[0].due_at as string).getTime(), null, { restoring: true }],
      ["diario", "Pastilla", new Date(state.reminders[3].due_at as string).getTime(), "day", { restoring: true }],
    ]);
    expect(state.scheduledTasks).toHaveLength(1);
    const [id, title, body, at] = state.scheduledTasks[0];
    expect(id).toBe("t-activa");
    // Los mismos textos que la pantalla de tareas (aquí, el inglés de respaldo).
    expect(title).toBe("NIDO · Resumen");
    expect(body).toMatch(/scheduled task/i);
    expect(at).toBe(now + 3 * HOUR);
  });
});
