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
let pendingList: Array<{
  id: string;
  text: string;
  due_at: string | null;
  repeat?: string | null;
  minute_of_day?: number | null;
  req_weekday?: number | null;
  req_month_day?: number | null;
  req_month?: number | null;
}> = [];
const backfilled: Array<{ id: string; at: Date }> = [];
const scheduled: Array<{ id: string; at: Date; repeat?: string | null }> = [];

vi.mock("../notify/notifications", () => ({
  initNotifications: async () => notifyOk,
  notifyNow: async (_title: string, text: string) => { calls.push(`notifyNow:${text}`); },
  refreshBriefingNotifications: async () => {},
  nextBriefingTimes: () => [new Date(2026, 11, 16, 8, 0)],
  cancelBriefingNotification: async () => {},
  cancelReminderAlarm: async (id: string) => { calls.push(`cancelNotif:${id}`); },
  scheduleReminderNotification: async (id: string, _text: string, at: Date, repeat?: string | null) => {
    scheduled.push({ id, at, repeat });
  },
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
  listReminders: async () => pendingList,
  backfillReminderDay: async (id: string, at: Date) => {
    backfilled.push({ id, at });
  },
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
  pendingList = [];
  scheduled.length = 0;
});

describe("S8 · el repetido se reprograma con la hora pedida, no con la de la zona actual", () => {
  it("due_at a las 2:00 locales con minute_of_day 480 se programa a las 8:00", async () => {
    pendingList = [{
      id: "r8",
      text: "pastilla",
      due_at: new Date(2026, 5, 15, 2, 0).toISOString(),
      repeat: "day",
      minute_of_day: 480,
    }];
    await runStartupRoutines();
    const got = scheduled.find((s) => s.id === "r8");
    expect(got).toBeDefined();
    expect([got!.at.getHours(), got!.at.getMinutes()]).toEqual([8, 0]);
    expect(got!.at.getDate()).toBe(15);
  });
});

describe("SN-5 · el repetido conserva su día pedido tras un cambio de zona", () => {
  const inTz = async <T,>(tz: string, fn: () => Promise<T>): Promise<T> => {
    const prev = process.env.TZ;
    process.env.TZ = tz;
    try {
      return await fn();
    } finally {
      if (prev === undefined) delete process.env.TZ;
      else process.env.TZ = prev;
    }
  };

  it("«cada lunes 00:30» de Madrid se reprograma en Nueva York para el lunes, no el domingo", async () => {
    const iso = await inTz("Europe/Madrid", async () => new Date(2026, 11, 21, 0, 30).toISOString());
    pendingList = [{ id: "w1", text: "basura", due_at: iso, repeat: "week", minute_of_day: 30, req_weekday: 1, req_month_day: 21, req_month: 11 }];
    await inTz("America/New_York", async () => {
      await runStartupRoutines();
      const got = scheduled.find((x) => x.id === "w1");
      expect(got).toBeDefined();
      expect([got!.at.getDay(), got!.at.getHours(), got!.at.getMinutes()]).toEqual([1, 0, 30]);
    });
  });

  it("uno de antes de esta versión, sin día guardado, lo recibe con la lectura local de hoy", async () => {
    backfilled.length = 0;
    pendingList = [{ id: "w2", text: "riego", due_at: new Date(2026, 11, 21, 7, 10).toISOString(), repeat: "month", minute_of_day: 480 }];
    await runStartupRoutines();
    expect(backfilled.map((b) => b.id)).toEqual(["w2"]);
    expect([backfilled[0].at.getDate(), backfilled[0].at.getHours()]).toEqual([21, 8]);
  });
});

describe("S7 · el de una sola vez con fecha futura también se reprograma al arrancar", () => {
  it("uno futuro entra; uno ya vencido no (lo trata el bloque de vencidos)", async () => {
    const future = new Date(Date.now() + 3_600_000);
    const past = new Date(Date.now() - 3_600_000);
    pendingList = [
      { id: "once-future", text: "cita", due_at: future.toISOString(), repeat: null, minute_of_day: null },
      { id: "once-past", text: "tarde", due_at: past.toISOString(), repeat: null, minute_of_day: null },
    ];
    await runStartupRoutines();
    const ids = scheduled.map((s) => s.id);
    expect(ids).toContain("once-future");
    expect(ids).not.toContain("once-past");
  });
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
