/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · auditoría profesional n.º 2, frente E,
 * partidas E-1 (MEDIA) y E-5 (BAJA-MEDIA), sobre el arranque:
 *
 * - E-1: el recordatorio de una vez que venció con el proceso
 *   muerto lo muestra el sistema a su hora (NotifyEngine) y al
 *   abrir la app volvía a salir por notifyNow: dos avisos del
 *   mismo hecho. Con la constancia nativa de entrega, el
 *   arranque lo completa SIN re-avisar.
 * - E-5: sin permiso de notificaciones, el vencido se marcaba
 *   cumplido al abrir sin haberse mostrado en ninguna
 *   superficie: desaparecía en silencio. Ahora no se completa:
 *   queda pendiente y visible hasta que haya permiso o se
 *   toque.
 *
 * Arnés: el patrón de dailySummary.test.ts (módulos simulados).
 */
import { describe, expect, it, vi, beforeEach } from "vitest";

const calls: string[] = [];
let notifyOk = true;
let delivered: string[] = [];
let memoryNotReady = false;
let dueList: Array<{ id: string; text: string; repeat?: string | null }> = [];

vi.mock("../notify/notifications", () => ({
  initNotifications: async () => notifyOk,
  notifyNow: async (_title: string, text: string) => { calls.push(`notifyNow:${text}`); },
  refreshBriefingNotifications: async () => {},
  nextBriefingTimes: () => [new Date(2026, 11, 16, 8, 0)],
  cancelBriefingNotification: async () => {},
  cancelReminderNotification: async (id: string) => { calls.push(`cancelNotif:${id}`); },
  scheduleReminderNotification: async () => {},
  scheduleTaskNotification: async () => true,
  reminderNotificationTitle: () => "NIDO · Reminder",
  consumeEngineMigration: async () => false,
  consumeDeliveredReminderIds: async () => {
    calls.push("consume");
    return new Set(delivered);
  },
}));
vi.mock("../agent/memory/memoryStore", () => ({
  getDueReminders: async () => {
    if (memoryNotReady) throw new Error("memoria sin abrir");
    return dueList;
  },
  completeReminder: async (id: string) => { calls.push(`complete:${id}`); },
  listReminders: async () => [],
  snapshot: async () => ({ facts: [] }),
}));
vi.mock("../agent/tools/handlers", () => ({ upcomingEventsForBriefing: async () => null }));
const sweepSpy = vi.hoisted(() => ({ sweep: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../voice/VoiceInput", () => ({ sweepDictationWavs: sweepSpy.sweep }));
vi.mock("../models/settings", () => ({
  getDailySummaryEnabled: async () => false,
  getDisabledToolNames: async () => [],
  getLanguageId: async () => "es",
}));

import { runStartupRoutines } from "./startup";

beforeEach(() => {
  calls.length = 0;
  notifyOk = true;
  delivered = [];
  memoryNotReady = false;
  dueList = [{ id: "r1", text: "tomar la pastilla", repeat: null }];
});

describe("S15 (V-13) · el arranque barre los WAV de dictado", () => {
  it("runStartupRoutines llama al barrido", async () => {
    sweepSpy.sweep.mockClear();
    await runStartupRoutines();
    expect(sweepSpy.sweep).toHaveBeenCalledTimes(1);
  });
});

describe("0.1.132 E-1 · el vencido ya entregado por el sistema no se re-avisa", () => {
  it("con constancia de entrega: se completa sin notifyNow", async () => {
    delivered = ["r1"];
    await runStartupRoutines();
    expect(calls).toContain("complete:r1");
    expect(calls.filter((c) => c.startsWith("notifyNow"))).toEqual([]);
  });
  it("sin constancia: se avisa una vez y se completa (el camino de siempre)", async () => {
    await runStartupRoutines();
    expect(calls).toContain("notifyNow:tomar la pastilla");
    expect(calls).toContain("complete:r1");
  });
});

describe("0.1.132 E-5 · sin permiso, el vencido no se completa en silencio", () => {
  it("notifyOk=false: ni aviso ni cumplido; queda pendiente", async () => {
    notifyOk = false;
    await runStartupRoutines();
    expect(calls.filter((c) => c.startsWith("notifyNow"))).toEqual([]);
    expect(calls).not.toContain("complete:r1");
  });
  it("el repetido sigue avanzando su fecha aunque no haya permiso (no es un vencido que desaparece)", async () => {
    notifyOk = false;
    dueList = [{ id: "r2", text: "regar las plantas", repeat: "week" }];
    await runStartupRoutines();
    expect(calls).toContain("complete:r2");
  });
});

describe("auditoría 2026-12-15 (MF15): la constancia de entrega no se pierde si la memoria no está lista", () => {
  it("sin memoria, no se consume la constancia", async () => {
    memoryNotReady = true;
    await runStartupRoutines();
    expect(calls).not.toContain("consume");
  });
  it("con memoria, se consume después de leer los vencidos", async () => {
    await runStartupRoutines();
    expect(calls).toContain("consume");
  });
});
