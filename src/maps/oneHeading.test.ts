/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * BR-1 (auditoría del móvil, 2026-12-29): si la primera lectura llegaba
 * después de 1,2 segundos, la respuesta esperaba hasta los 4.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Reading = { magneticDeg: number; accuracy: string };
const h = vi.hoisted(() => ({ emit: undefined as ((r: Reading) => void) | undefined, stopped: 0 }));
vi.mock("nido-geo", () => ({
  isAvailable: () => true,
  hasCompass: () => true,
  locationPermission: () => "none",
  isGpsEnabled: () => false,
  declination: () => Number.NaN,
  startHeading: () => "started",
  stopHeading: () => void h.stopped++,
  addHeadingListener: (f: (r: Reading) => void) => {
    h.emit = f;
    return { remove: () => void (h.emit = undefined) };
  },
}));
vi.mock("./oneFix", () => ({ oneFix: async () => null }));

import { oneHeading } from "./oneHeading";

beforeEach(() => {
  vi.useFakeTimers();
  h.stopped = 0;
});
afterEach(() => vi.useRealTimers());

const run = async (first: number | null) => {
  const t0 = Date.now();
  let at = -1;
  const p = oneHeading().then((r) => {
    at = Date.now() - t0;
    return r;
  });
  await vi.advanceTimersByTimeAsync(first ?? 4000);
  if (first !== null) {
    for (let k = 0; k < 60 && h.emit; k++) {
      h.emit({ magneticDeg: 90, accuracy: "high" });
      await vi.advanceTimersByTimeAsync(50);
    }
  }
  await vi.advanceTimersByTimeAsync(4000);
  return { r: await p, at };
};

describe("cuánto tarda la brújula en contestar", () => {
  it("con lecturas desde el principio, 1,2 segundos", async () => {
    const { r, at } = await run(0);
    expect(r).toMatchObject({ ok: true, deg: 90 });
    expect(at).toBe(1200);
  });
  it("si la primera llega tarde, no espera a los 4", async () => {
    const { r, at } = await run(1500);
    expect(r).toMatchObject({ ok: true, deg: 90 });
    expect(at).toBe(1800);
    expect(h.stopped).toBe(1);
  });
  it("sin ninguna lectura, se rinde a los 4", async () => {
    const { r, at } = await run(null);
    expect(r).toEqual({ ok: false, why: "timeout" });
    expect(at).toBe(4000);
  });
});
