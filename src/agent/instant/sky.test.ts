/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Sol y luna contra PyEphem (minutos UTC desde la medianoche UTC del día, y fases en UTC). */
import { describe, expect, it } from "vitest";
import { moonNow, nextPhase, sunDay } from "./sky";

const SUN: Array<[string, number, number, [number, number, number], number, number]> = [
  ["Tucson", 32.2, -110.9, [2026, 3, 20], 807, 1535], ["Tucson", 32.2, -110.9, [2026, 6, 21], 738, 1593], ["Tucson", 32.2, -110.9, [2026, 12, 22], 861, 1463],
  ["Madrid", 40.4, -3.7, [2026, 3, 20], 378, 1107], ["Madrid", 40.4, -3.7, [2026, 6, 21], 285, 1188], ["Madrid", 40.4, -3.7, [2026, 12, 22], 455, 1012],
  ["Buenos Aires", -34.6, -58.4, [2026, 6, 21], 660, 1250], ["Buenos Aires", -34.6, -58.4, [2026, 12, 22], 518, 1387], ["Buenos Aires", -34.6, -58.4, [2027, 9, 5], 607, 1298],
  ["Tromsø", 69.6, 18.9, [2026, 3, 20], 284, 1022], ["Tromsø", 69.6, 18.9, [2027, 9, 5], 197, 1087],
  ["Quito", -0.2, -78.5, [2026, 6, 21], 673, 1399], ["Quito", -0.2, -78.5, [2026, 12, 22], 669, 1397],
  ["Tokio", 35.7, 139.7, [2026, 6, 21], -274, 600], ["Tokio", 35.7, 139.7, [2026, 12, 22], -133, 452],
  ["Londres", 51.5, -0.1, [2026, 6, 21], 223, 1221], ["Londres", 51.5, -0.1, [2026, 12, 22], 484, 954],
  ["Sídney", -33.9, 151.2, [2026, 6, 21], -180, 414], ["Sídney", -33.9, 151.2, [2026, 12, 22], -319, 546],
];
const FULL_2026 = ["2026-01-03T10:02Z", "2026-02-01T22:09Z", "2026-03-03T11:37Z", "2026-04-02T02:11Z", "2026-05-01T17:23Z", "2026-05-31T08:45Z", "2026-06-29T23:56Z", "2026-07-29T14:35Z", "2026-08-28T04:18Z", "2026-09-26T16:48Z", "2026-10-26T04:11Z", "2026-11-24T14:53Z", "2026-12-24T01:28Z"];

describe("el sol", () => {
  it.each(SUN)("%s (%f, %f) el %j", (_n, lat, lon, [y, m, d], rise, set) => {
    const s = sunDay(y, m - 1, d, lat, lon);
    expect(Math.abs((s.rise ?? 1e9) - rise)).toBeLessThanOrEqual(3);
    expect(Math.abs((s.set ?? 1e9) - set)).toBeLessThanOrEqual(3);
  });
  it("más allá del círculo polar dice que no sale o que no se pone", () => {
    expect(sunDay(2026, 5, 21, 69.6, 18.9).polar).toBe("day");
    expect(sunDay(2026, 11, 22, 69.6, 18.9).polar).toBe("night");
  });
});

describe("la luna", () => {
  it("las lunas llenas de 2026, al minuto", () => {
    let from = Date.UTC(2026, 0, 1);
    for (const iso of FULL_2026) {
      const t = nextPhase(2, from);
      expect(Math.abs(t - Date.parse(iso)) / 60_000).toBeLessThan(4);
      from = t + 86_400_000;
    }
  });
  it("las cuatro fases de enero de 2030", () => {
    const from = Date.UTC(2030, 0, 1);
    for (const [q, iso] of [[0, "2030-01-04T02:49Z"], [1, "2030-01-11T14:05Z"], [2, "2030-01-19T15:54Z"], [3, "2030-01-26T18:14Z"]] as const) {
      expect(Math.abs(nextPhase(q, from) - Date.parse(iso)) / 60_000).toBeLessThan(5);
    }
  });
  it("la luz crece hasta la llena y mengua después", () => {
    const full = Date.parse("2026-12-24T01:28Z");
    expect(moonNow(full - 6 * 86_400_000).waxing).toBe(true);
    expect(moonNow(full).lit).toBeGreaterThan(0.99);
    expect(moonNow(full + 6 * 86_400_000).waxing).toBe(false);
    expect(moonNow(nextPhase(0, full)).lit).toBeLessThan(0.01);
  });
});
