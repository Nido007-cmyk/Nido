/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MF7): una tarea de las 2:30 no se queda en las 3:30
 * después del cambio de hora. Corre en Europe/Madrid (29-3-2026: las 2:00
 * pasan a 3:00).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getNextRunTime } from "./scheduledTasks";

let prevTz: string | undefined;
beforeAll(() => {
  prevTz = process.env.TZ;
  process.env.TZ = "Europe/Madrid";
});
afterAll(() => {
  if (prevTz === undefined) delete process.env.TZ;
  else process.env.TZ = prevTz;
});

describe("getNextRunTime y el cambio de hora", () => {
  it("una tarea de lunes a las 2:30 calculada el domingo del cambio sale el lunes a las 2:30", () => {
    // Domingo 29-3-2026 a la 1:00 (antes del salto). Solo lunes (1).
    const from = new Date(2026, 2, 29, 1, 0).getTime();
    const next = new Date(getNextRunTime("30 2 * * 1", from)!);
    expect(next.getDay()).toBe(1);
    expect(next.getDate()).toBe(30);
    expect([next.getHours(), next.getMinutes()]).toEqual([2, 30]);
  });

  it("una tarea diaria de las 2:30 calculada el sábado previo sale el lunes otra vez a las 2:30", () => {
    const sundayRun = getNextRunTime("30 2 * * *", new Date(2026, 2, 28, 23, 0).getTime())!;
    const monday = new Date(getNextRunTime("30 2 * * *", sundayRun)!);
    expect([monday.getDate(), monday.getHours(), monday.getMinutes()]).toEqual([30, 2, 30]);
  });
});
