/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it, vi } from "vitest";
import {
  dateWithReminderClock,
  dateWithReminderSchedule,
  isReminderRepeat,
  nextOccurrence,
  reminderDayFromRow,
  reminderDayOf,
} from "./reminderRepeat";
import { reminderTrigger } from "../../notify/notifications";

vi.mock("nido-notify", () => ({
  SchedulableTriggerInputTypes: { DATE: "date", DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" },
}));

describe("dateWithReminderClock (S8)", () => {
  it("pone la hora pedida sobre la fecha del instante, sin tocar el día", () => {
    // El instante cae a las 2:00 en la zona actual (p. ej. tras un
    // cambio de zona); la hora pedida era las 8:00 (480).
    const at = new Date(2026, 5, 15, 2, 0);
    const out = dateWithReminderClock(at, 480);
    expect([out.getFullYear(), out.getMonth(), out.getDate(), out.getHours(), out.getMinutes()]).toEqual([2026, 5, 15, 8, 0]);
  });

  it("sin hora pedida válida, la fecha vuelve tal cual", () => {
    const at = new Date(2026, 5, 15, 2, 0);
    expect(dateWithReminderClock(at, null)).toBe(at);
    expect(dateWithReminderClock(at, undefined)).toBe(at);
    expect(dateWithReminderClock(at, 1440)).toBe(at);
    expect(dateWithReminderClock(at, -1)).toBe(at);
  });
});

describe("nextOccurrence", () => {
  const base = new Date(2026, 9, 13, 9, 0); // martes 9:00

  it("diaria: la siguiente tras `after`, a la misma hora", () => {
    const n = nextOccurrence(base, "day", new Date(2026, 9, 13, 9, 0));
    expect(n).toEqual(new Date(2026, 9, 14, 9, 0));
  });

  it("diaria: varios días perdidos saltan a la próxima futura", () => {
    const n = nextOccurrence(base, "day", new Date(2026, 9, 20, 12, 0));
    expect(n).toEqual(new Date(2026, 9, 21, 9, 0));
  });

  it("semanal: mismo día de la semana y hora", () => {
    const n = nextOccurrence(base, "week", new Date(2026, 9, 15, 0, 0));
    expect(n).toEqual(new Date(2026, 9, 20, 9, 0));
    expect(n.getDay()).toBe(2);
  });

  it("base muy futura retrocede hasta la primera tras `after`", () => {
    const n = nextOccurrence(new Date(2026, 9, 30, 9, 0), "day", new Date(2026, 9, 13, 10, 0));
    expect(n).toEqual(new Date(2026, 9, 14, 9, 0));
  });

  it("isReminderRepeat solo acepta day/week", () => {
    expect(isReminderRepeat("day")).toBe(true);
    expect(isReminderRepeat("week")).toBe(true);
    expect(isReminderRepeat(null)).toBe(false);
  });
});

describe("0.1.35: cada mes / cada año", () => {
  it("anual: el próximo aniversario, conservando día y hora", () => {
    const n = nextOccurrence(new Date(2026, 2, 15, 9, 0), "year", new Date(2026, 9, 13, 18, 0));
    expect(n).toEqual(new Date(2027, 2, 15, 9, 0));
  });
  it("anual 29 de febrero: el próximo año bisiesto", () => {
    const n = nextOccurrence(new Date(2024, 1, 29, 9, 0), "year", new Date(2026, 9, 13, 18, 0));
    expect(n).toEqual(new Date(2028, 1, 29, 9, 0));
  });
  it("mensual: el mismo día del mes siguiente", () => {
    const n = nextOccurrence(new Date(2026, 9, 5, 9, 0), "month", new Date(2026, 9, 13, 18, 0));
    expect(n).toEqual(new Date(2026, 10, 5, 9, 0));
  });
  it("mensual día 31: salta los meses que no lo tienen", () => {
    const n = nextOccurrence(new Date(2026, 0, 31, 9, 0), "month", new Date(2026, 1, 1, 0, 0));
    expect(n).toEqual(new Date(2026, 2, 31, 9, 0));
  });
  it("base muy futura vuelve a la primera tras `after`", () => {
    const n = nextOccurrence(new Date(2030, 2, 15, 9, 0), "year", new Date(2026, 9, 13, 18, 0));
    expect(n).toEqual(new Date(2027, 2, 15, 9, 0));
  });
  it("isReminderRepeat acepta month/year", () => {
    expect(isReminderRepeat("month")).toBe(true);
    expect(isReminderRepeat("year")).toBe(true);
    expect(isReminderRepeat("fortnight")).toBe(false);
  });
});

/**
 * SN-5 (auditoría 2026-12-23): tras cambiar de zona, un semanal o mensual
 * cerca de medianoche conserva su día local pedido, no solo la hora.
 */
function withTz<T>(tz: string, fn: () => T): T {
  const prev = process.env.TZ;
  process.env.TZ = tz;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.TZ;
    else process.env.TZ = prev;
  }
}

describe("dateWithReminderSchedule (SN-5)", () => {
  it("«cada lunes a las 00:30» creado en Madrid sigue siendo lunes en Nueva York", () => {
    const { iso, day } = withTz("Europe/Madrid", () => {
      const at = new Date(2026, 11, 21, 0, 30); // lunes
      return { iso: at.toISOString(), day: reminderDayOf(at) };
    });
    const t = withTz("America/New_York", () => {
      const at = dateWithReminderSchedule(new Date(iso), "week", 30, day);
      expect(at.getDay()).toBe(1);
      expect([at.getHours(), at.getMinutes()]).toEqual([0, 30]);
      return reminderTrigger(at, "week") as { weekday: number; hour: number; minute: number };
    });
    expect(t.weekday).toBe(2); // 1 = domingo en el formato de nido-notify: 2 = lunes
    expect([t.hour, t.minute]).toEqual([0, 30]);
  });

  it("«cada día 1 a las 00:30» sigue siendo el día 1", () => {
    const { iso, day } = withTz("Europe/Madrid", () => {
      const at = new Date(2027, 0, 1, 0, 30);
      return { iso: at.toISOString(), day: reminderDayOf(at) };
    });
    const t = withTz("America/New_York", () => reminderTrigger(dateWithReminderSchedule(new Date(iso), "month", 30, day), "month")) as {
      day: number;
    };
    expect(t.day).toBe(1);
  });

  it("anual: el 1 de enero no pasa al 31 de diciembre; hacia el este tampoco se adelanta", () => {
    const { iso, day } = withTz("America/Los_Angeles", () => {
      const at = new Date(2027, 0, 1, 23, 30);
      return { iso: at.toISOString(), day: reminderDayOf(at) };
    });
    const t = withTz("Asia/Tokyo", () => reminderTrigger(dateWithReminderSchedule(new Date(iso), "year", 23 * 60 + 30, day), "year")) as {
      month: number;
      day: number;
      hour: number;
    };
    expect([t.month, t.day, t.hour]).toEqual([0, 1, 23]);
  });

  it("sin día guardado, o diario, se comporta como dateWithReminderClock", () => {
    const at = new Date(2026, 5, 15, 2, 0);
    expect(dateWithReminderSchedule(at, "week", 480, undefined)).toEqual(dateWithReminderClock(at, 480));
    expect(dateWithReminderSchedule(at, "day", 480, { weekday: 3, monthDay: 1, month: 0 })).toEqual(dateWithReminderClock(at, 480));
  });

  it("reminderDayFromRow solo acepta valores en rango", () => {
    expect(reminderDayFromRow(1, 21, 11)).toEqual({ weekday: 1, monthDay: 21, month: 11 });
    expect(reminderDayFromRow(null, 21, 11)).toBeUndefined();
    expect(reminderDayFromRow(7, 21, 11)).toBeUndefined();
    expect(reminderDayFromRow(1, 0, 11)).toBeUndefined();
    expect(reminderDayFromRow(1, 21, 12)).toBeUndefined();
  });
});
