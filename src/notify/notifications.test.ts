/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  requestPermissionsAsync: vi.fn(),
  setLanguageAsync: vi.fn(),
  setNotificationChannelAsync: vi.fn(),
  scheduleNotificationAsync: vi.fn(),
  cancelScheduledNotificationAsync: vi.fn(),
  getAllScheduledNotificationsAsync: vi.fn(),
  addNotificationReceivedListener: vi.fn(),
  consumeLegacyStoreAsync: vi.fn(),
  toNativeTrigger: vi.fn(),
}));

vi.mock("nido-notify", () => ({
  requestPermissionsAsync: mocks.requestPermissionsAsync,
  setLanguageAsync: mocks.setLanguageAsync,
  setNotificationChannelAsync: mocks.setNotificationChannelAsync,
  scheduleNotificationAsync: mocks.scheduleNotificationAsync,
  cancelScheduledNotificationAsync: mocks.cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync: mocks.getAllScheduledNotificationsAsync,
  addNotificationReceivedListener: mocks.addNotificationReceivedListener,
  consumeLegacyStoreAsync: mocks.consumeLegacyStoreAsync,
  toNativeTrigger: mocks.toNativeTrigger,
  SchedulableTriggerInputTypes: { DATE: "date", DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" },
  AndroidImportance: { HIGH: 6, DEFAULT: 5 },
  AndroidNotificationVisibility: { UNKNOWN: 0, PUBLIC: 1, PRIVATE: 2, SECRET: 3 },
}));

const memMocks = vi.hoisted(() => ({
  completeReminder: vi.fn(),
}));

vi.mock("../agent/memory/memoryStore", () => ({
  completeReminder: memMocks.completeReminder,
}));

import {
  initNotifications,
  scheduleReminderNotification,
  cancelReminderNotification,
  cancelAllReminderNotifications,
  cancelAllTaskNotifications,
  refreshBriefingNotifications,
  nextBriefingTimes,
  cancelBriefingNotification,
  __resetNotificationsForTests,
} from "./notifications";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.scheduleNotificationAsync.mockReset();
  __resetNotificationsForTests();
  mocks.requestPermissionsAsync.mockResolvedValue({ status: "granted" });
});

describe("initNotifications", () => {
  it("pide permiso y crea los canales cuando se concede", async () => {
    const ok = await initNotifications();
    expect(ok).toBe(true);
    expect(mocks.setNotificationChannelAsync).toHaveBeenCalledWith(
      "nido-reminders",
      // Unit tests can't load the i18n chain: notifications fall back to
      // English, the app default.
      expect.objectContaining({ name: "NIDO Reminders" })
    );
    expect(mocks.setNotificationChannelAsync).toHaveBeenCalledWith(
      "nido-briefing",
      expect.objectContaining({ name: "NIDO Daily Briefing" })
    );
    // M-1: el contenido de recordatorios y resumen no se lee en la
    // pantalla de bloqueo sin pasar la puerta biométrica.
    expect(mocks.setNotificationChannelAsync).toHaveBeenCalledWith(
      "nido-reminders",
      expect.objectContaining({ lockscreenVisibility: 3 })
    );
    expect(mocks.setNotificationChannelAsync).toHaveBeenCalledWith(
      "nido-briefing",
      expect.objectContaining({ lockscreenVisibility: 3 })
    );
  });

  it("devuelve false si no hay permiso", async () => {
    mocks.requestPermissionsAsync.mockResolvedValue({ status: "denied" });
    expect(await initNotifications()).toBe(false);
  });

  it("los canales existen aunque el permiso se dé más tarde, desde Ajustes", async () => {
    mocks.requestPermissionsAsync.mockResolvedValue({ status: "denied" });
    await initNotifications();
    expect(mocks.setNotificationChannelAsync.mock.calls.map(([id]) => id)).toEqual(["nido-reminders", "nido-briefing", "nido-messages"]);
    expect(mocks.setLanguageAsync).toHaveBeenCalledWith("en");
  });
});

// Tablet emulada, 2026-12-22: con el teléfono en inglés y NIDO en español, el
// recordatorio salía en español con los botones «Snooze» y «Done».
describe("los textos del aviso van en el idioma de NIDO", () => {
  it("el lado nativo no toma ningún texto con el idioma del teléfono", () => {
    const engine = readFileSync(join(__dirname, "../../modules/nido-notify/android/src/main/java/expo/modules/nidonotify/NotifyEngine.kt"), "utf8");
    expect(engine).not.toMatch(/\bctx\.getString\(/);
    expect(engine).toMatch(/words\.getString\(R\.string\.nido_notify_snooze/);
  });
});

describe("scheduleReminderNotification", () => {
  it("programa con identificador único por recordatorio", async () => {
    mocks.scheduleNotificationAsync.mockResolvedValue("abc");
    const ok = await scheduleReminderNotification("r1", "Comprar pan", new Date(Date.now() + 60000));
    expect(ok).toBe(true);
    expect(mocks.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: "nido-reminder-r1",
        content: expect.objectContaining({ body: "Comprar pan" }),
      })
    );
  });

  it("devuelve false si falla el programado", async () => {
    mocks.scheduleNotificationAsync.mockRejectedValue(new Error("nope"));
    const ok = await scheduleReminderNotification("r1", "x", new Date());
    expect(ok).toBe(false);
  });
});

describe("auditoría 2026-12-15 (MF3): un disparador que no vale no borra el aviso anterior", () => {
  it("si la validación falla, no cancela ni programa", async () => {
    mocks.toNativeTrigger.mockImplementationOnce(() => {
      throw new RangeError("día fuera de rango");
    });
    const ok = await scheduleReminderNotification("r1", "pagar", new Date(Date.now() + 3_600_000), "month");
    expect(ok).toBe(false);
    expect(mocks.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(mocks.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});

describe("S11: una fecha inválida no se programa ni cancela el aviso anterior", () => {
  it("con una Date inválida devuelve false sin tocar el lado nativo", async () => {
    const ok = await scheduleReminderNotification("r1", "pagar", new Date(NaN));
    expect(ok).toBe(false);
    expect(mocks.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(mocks.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
  it("también con repetición: la hora de una fecha inválida es NaN", async () => {
    const ok = await scheduleReminderNotification("r1", "pagar", new Date("no es una fecha"), "day");
    expect(ok).toBe(false);
    expect(mocks.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});

describe("cancelAllReminderNotifications (S7)", () => {
  it("cancela solo los avisos con el prefijo de recordatorio", async () => {
    mocks.getAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: "nido-reminder-a" },
      { identifier: "nido-daily-briefing" },
      { identifier: "nido-reminder-b" },
      { identifier: "nido-task-t1" },
    ]);
    mocks.cancelScheduledNotificationAsync.mockResolvedValue(undefined);
    await cancelAllReminderNotifications();
    const cancelled = mocks.cancelScheduledNotificationAsync.mock.calls.map((c) => c[0]);
    expect(cancelled).toEqual(["nido-reminder-a", "nido-reminder-b"]);
  });

  it("si el módulo no responde, vuelve sin lanzar", async () => {
    mocks.getAllScheduledNotificationsAsync.mockRejectedValue(new Error("sin módulo"));
    await expect(cancelAllReminderNotifications()).resolves.toBeUndefined();
  });
});

describe("cancelAllTaskNotifications (S7, resto)", () => {
  it("cancela solo los avisos de tareas programadas", async () => {
    mocks.getAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: "nido-reminder-a" },
      { identifier: "nido-task-t1" },
      { identifier: "nido-daily-briefing" },
      { identifier: "nido-task-t2" },
    ]);
    mocks.cancelScheduledNotificationAsync.mockResolvedValue(undefined);
    await cancelAllTaskNotifications();
    const cancelled = mocks.cancelScheduledNotificationAsync.mock.calls.map((c) => c[0]);
    expect(cancelled).toEqual(["nido-task-t1", "nido-task-t2"]);
  });

  it("si el módulo no responde, vuelve sin lanzar", async () => {
    mocks.getAllScheduledNotificationsAsync.mockRejectedValue(new Error("sin módulo"));
    await expect(cancelAllTaskNotifications()).resolves.toBeUndefined();
  });
});

describe("cancelReminderNotification", () => {
  it("cancela por identificador", async () => {
    await cancelReminderNotification("r9");
    expect(mocks.cancelScheduledNotificationAsync).toHaveBeenCalledWith("nido-reminder-r9");
  });

  // 2026-12-22: el botón «Posponer» deja otro aviso, con su propio nombre.
  it("al borrarlo se va también el pospuesto", async () => {
    await cancelReminderNotification("r9");
    expect(mocks.cancelScheduledNotificationAsync).toHaveBeenCalledWith("nido-snooze-r9");
  });

  it("volver a programarlo no quita el pospuesto", async () => {
    await scheduleReminderNotification("r9", "Pagar la luz", new Date(Date.now() + 3_600_000));
    expect(mocks.cancelScheduledNotificationAsync).toHaveBeenCalledWith("nido-reminder-r9");
    expect(mocks.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith("nido-snooze-r9");
  });
});

describe("refreshBriefingNotifications (auditoría 2026-12-15, MF4)", () => {
  it("quita el aviso DAILY antiguo y programa un aviso de fecha fija por día, cada uno con su texto", async () => {
    const a = new Date(2026, 11, 16, 8, 0);
    const b = new Date(2026, 11, 17, 8, 0);
    await refreshBriefingNotifications([
      { at: a, body: "Hoy es miércoles." },
      { at: b, body: "Hoy es jueves." },
    ]);
    expect(mocks.cancelScheduledNotificationAsync).toHaveBeenCalledWith("nido-daily-briefing");
    expect(mocks.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: "nido-daily-briefing-0",
        content: expect.objectContaining({ body: "Hoy es miércoles." }),
        trigger: expect.objectContaining({ date: a }),
      })
    );
    expect(mocks.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: "nido-daily-briefing-1",
        content: expect.objectContaining({ body: "Hoy es jueves." }),
        trigger: expect.objectContaining({ date: b }),
      })
    );
  });

  it("apagar el resumen quita todos los días programados", async () => {
    await cancelBriefingNotification();
    for (let k = 0; k < 7; k++) expect(mocks.cancelScheduledNotificationAsync).toHaveBeenCalledWith(`nido-daily-briefing-${k}`);
  });

  it("las horas: hoy a las 8:00 si aún no son, y si no desde mañana", () => {
    const early = nextBriefingTimes(new Date(2026, 11, 15, 7, 59), 2);
    expect(early.map((d) => [d.getDate(), d.getHours()])).toEqual([[15, 8], [16, 8]]);
    const late = nextBriefingTimes(new Date(2026, 11, 15, 8, 0), 3);
    expect(late.map((d) => d.getDate())).toEqual([16, 17, 18]);
    expect(late.every((d) => d.getHours() === 8 && d.getMinutes() === 0)).toBe(true);
  });
});

describe("FIX 2026-10-08: notificación entregada marca el recordatorio", () => {
  it("registra un listener que completa el reminder al entregarse", async () => {
    const ok = await initNotifications();
    expect(ok).toBe(true);
    expect(mocks.addNotificationReceivedListener).toHaveBeenCalledTimes(1);
    const listener = mocks.addNotificationReceivedListener.mock.calls[0][0];
    expect(typeof listener).toBe("function");
  });

  it("el listener ignora notificaciones que no son de recordatorio", async () => {
    await initNotifications();
    const listener = mocks.addNotificationReceivedListener.mock.calls[0][0];
    // No debe lanzar aunque el identificador sea de otro tipo.
    await expect(
      listener({ request: { identifier: "nido-daily-briefing" } })
    ).resolves.toBeUndefined();
    await expect(
      listener({ request: { identifier: "otro" } })
    ).resolves.toBeUndefined();
    expect(memMocks.completeReminder).not.toHaveBeenCalled();
  });

  it("el listener completa el recordatorio cuando se entrega su aviso", async () => {
    await initNotifications();
    const listener = mocks.addNotificationReceivedListener.mock.calls[0][0];
    await listener({ request: { identifier: "nido-reminder-abc123" } });
    expect(memMocks.completeReminder).toHaveBeenCalledWith("abc123");
  });
});

describe("withTimeout (CRASH-2026-10-10)", () => {
  it("devuelve el resultado si llega a tiempo", async () => {
    const { withTimeout } = await import("./notifications");
    await expect(withTimeout(Promise.resolve(true), 50, false)).resolves.toBe(true);
  });

  it("devuelve el valor de reserva si el nativo nunca responde", async () => {
    const { withTimeout } = await import("./notifications");
    await expect(withTimeout(new Promise<boolean>(() => {}), 20, false)).resolves.toBe(false);
  });

  it("un rechazo se convierte en el valor de reserva (nunca lanza)", async () => {
    const { withTimeout } = await import("./notifications");
    await expect(withTimeout(Promise.reject(new Error("x")), 50, false)).resolves.toBe(false);
  });
});

describe("notifyNow (0.1.29)", () => {
  it("va por el canal de recordatorios (oculto en la pantalla de bloqueo), no por el canal por defecto", async () => {
    const { notifyNow } = await import("./notifications");
    mocks.scheduleNotificationAsync.mockClear();
    mocks.scheduleNotificationAsync.mockResolvedValue("x");
    await notifyNow("Tarea lista", "Tus notas dicen…");
    const call = mocks.scheduleNotificationAsync.mock.calls[0][0];
    expect(call.trigger).toEqual({ channelId: "nido-reminders" });
    expect(call.content.body).toBe("Tus notas dicen…");
  });
});

describe("0.1.32: recordatorios que se repiten", () => {
  it("cada día → DAILY a esa hora, mismo identificador", async () => {
    mocks.scheduleNotificationAsync.mockResolvedValue("id");
    const at = new Date(2026, 9, 14, 8, 30);
    const ok = await scheduleReminderNotification("r1", "pastilla", at, "day");
    expect(ok).toBe(true);
    const arg = mocks.scheduleNotificationAsync.mock.calls[0][0];
    expect(arg.identifier).toBe("nido-reminder-r1");
    expect(arg.trigger).toEqual({ type: "daily", hour: 8, minute: 30, channelId: "nido-reminders" });
  });

  it("cada semana → WEEKLY con el día de expo (1 = domingo)", async () => {
    mocks.scheduleNotificationAsync.mockResolvedValue("id");
    const at = new Date(2026, 9, 19, 9, 0); // lunes
    await scheduleReminderNotification("r2", "basura", at, "week");
    const arg = mocks.scheduleNotificationAsync.mock.calls[0][0];
    expect(arg.trigger).toEqual({ type: "weekly", weekday: 2, hour: 9, minute: 0, channelId: "nido-reminders" });
  });

  it("uno repetido con base pasada se programa igual (no tiene «pasado»)", async () => {
    mocks.scheduleNotificationAsync.mockResolvedValue("id");
    const ok = await scheduleReminderNotification("r3", "x", new Date(2020, 0, 1, 9, 0), "day");
    expect(ok).toBe(true);
  });

  it("sin repetición sigue siendo DATE y rechaza el pasado", async () => {
    const ok = await scheduleReminderNotification("r4", "x", new Date(2020, 0, 1, 9, 0));
    expect(ok).toBe(false);
    expect(mocks.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});

describe("0.1.35: cada mes / cada año", () => {
  it("mensual → MONTHLY con el día; anual → YEARLY con mes base 0", async () => {
    mocks.scheduleNotificationAsync.mockResolvedValue("id");
    await scheduleReminderNotification("m1", "alquiler", new Date(2026, 10, 1, 9, 30), "month");
    expect(mocks.scheduleNotificationAsync.mock.calls[0][0].trigger).toEqual({ type: "monthly", day: 1, hour: 9, minute: 30, channelId: "nido-reminders" });
    await scheduleReminderNotification("y1", "cumpleaños", new Date(2027, 2, 15, 9, 0), "year");
    expect(mocks.scheduleNotificationAsync.mock.calls[1][0].trigger).toEqual({ type: "yearly", month: 2, day: 15, hour: 9, minute: 0, channelId: "nido-reminders" });
  });
});

describe("0.1.47: aviso de mensaje NIDO", () => {
  it("canal propio oculto en la pantalla de bloqueo", async () => {
    await initNotifications();
    expect(mocks.setNotificationChannelAsync).toHaveBeenCalledWith(
      "nido-messages",
      expect.objectContaining({ lockscreenVisibility: 3 }),
    );
  });

  it("un solo aviso, sin remitente ni texto del mensaje", async () => {
    const { notifyIncomingP2P } = await import("./notifications");
    await notifyIncomingP2P();
    await notifyIncomingP2P();
    expect(mocks.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    for (const [arg] of mocks.scheduleNotificationAsync.mock.calls) {
      expect(arg.identifier).toBe("nido-p2p-message");
      expect(arg.content).toEqual({ title: "NIDO", body: "New NIDO message", sound: "default" });
      expect(arg.trigger).toEqual({ channelId: "nido-messages" });
    }
  });
});

describe("motor propio (0.1.96, sin expo-notifications)", () => {
  it("los canales llevan la importancia de siempre: alta para avisos, normal para el resumen", async () => {
    await initNotifications();
    const byId = Object.fromEntries(mocks.setNotificationChannelAsync.mock.calls.map(([id, ch]) => [id, ch]));
    expect(byId["nido-reminders"]).toMatchObject({ importance: 6, sound: "default", vibrationPattern: [0, 250, 250, 250] });
    expect(byId["nido-briefing"]).toMatchObject({ importance: 5 });
    expect(byId["nido-briefing"]).not.toHaveProperty("sound");
    expect(byId["nido-messages"]).toMatchObject({ importance: 6, sound: "default" });
  });

  it("consumeEngineMigration dice true una vez tras actualizar, y false si el módulo falla", async () => {
    const { consumeEngineMigration } = await import("./notifications");
    mocks.consumeLegacyStoreAsync.mockResolvedValueOnce(true);
    expect(await consumeEngineMigration()).toBe(true);
    mocks.consumeLegacyStoreAsync.mockResolvedValueOnce(false);
    expect(await consumeEngineMigration()).toBe(false);
    mocks.consumeLegacyStoreAsync.mockRejectedValueOnce(new Error("sin módulo"));
    expect(await consumeEngineMigration()).toBe(false);
  });
});
