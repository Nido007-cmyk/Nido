/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Los avisos de un papel: solo los que llegan a tiempo. */
import { describe, expect, it } from "vitest";
import { dayLabel, onDayLabel, reminderChoices } from "./paperReminders";
import type { PaperDate } from "./readPaper";

const NOW = new Date(2026, 11, 29, 10);
const due: PaperDate = { role: "due", days: [], minutes: null, line: 0 };
const ids = (d: PaperDate, y: number, m: number, day: number) => reminderChoices(d, { y, m, d: day }, NOW).map((c) => c.id);

describe("avisos", () => {
  it("con tiempo, los tres; con poco, los que quedan; pasada, ninguno", () => {
    expect(ids(due, 2027, 1, 8)).toEqual(["weekBefore", "dayBefore", "sameDay"]);
    expect(ids(due, 2026, 12, 31)).toEqual(["dayBefore", "sameDay"]);
    expect(ids(due, 2026, 12, 29)).toEqual([]);
    expect(ids(due, 2026, 12, 1)).toEqual([]);
  });
  it("una cita con hora avisa dos horas antes", () => {
    const c = reminderChoices({ ...due, role: "appointment", minutes: 630 }, { y: 2027, m: 1, d: 12 }, NOW).at(-1)!;
    expect(c.id).toBe("hoursBefore");
    expect([c.at.getHours(), c.at.getMinutes()]).toEqual([8, 30]);
  });
  it("si vence a las 8, el aviso de ese día es antes de las 8", () => {
    const c = reminderChoices({ ...due, minutes: 480 }, { y: 2027, m: 1, d: 12 }, NOW).at(-1)!;
    expect(c.at.getHours()).toBe(7);
  });
  it("el año siempre se dice", () => {
    expect(dayLabel({ y: 2027, m: 1, d: 15 }, "es")).toBe("viernes, 15 de enero de 2027");
    expect(dayLabel({ y: 2027, m: 1, d: 15 }, "en")).toBe("Friday, January 15, 2027");
    expect(dayLabel({ y: 2027, m: 1, d: 15 }, "pt")).toBe("sexta-feira, 15 de janeiro de 2027");
    // «lida em domingo» se veía en pantalla: el artículo cambia con el día.
    expect(onDayLabel({ y: 2027, m: 1, d: 15 }, "pt")).toBe("na sexta-feira, 15 de janeiro de 2027");
    expect(onDayLabel({ y: 2026, m: 12, d: 27 }, "pt")).toBe("no domingo, 27 de dezembro de 2026");
    expect(onDayLabel({ y: 2026, m: 12, d: 27 }, "es")).toBe("el domingo, 27 de diciembre de 2026");
    expect(onDayLabel({ y: 2026, m: 12, d: 27 }, "en")).toBe("on Sunday, December 27, 2026");
  });
});
