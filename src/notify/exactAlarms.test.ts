/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({ exact: false as boolean | null, offered: false, answer: true, asked: 0, opened: 0 }));
vi.mock("exact-alarm", () => ({
  canScheduleExactAlarms: async () => world.exact,
  openExactAlarmSettings: async () => {
    world.opened++;
    return true;
  },
}));
vi.mock("nido-secure-dialog", () => ({
  showSecureAlert: async () => {
    world.asked++;
    return world.answer;
  },
}));
vi.mock("../i18n", () => ({ default: { t: (k: string) => k } }));
vi.mock("../models/settings", () => ({
  getExactAlarmsOffered: async () => world.offered,
  setExactAlarmsOffered: async (v: boolean) => {
    world.offered = v;
  },
}));
vi.mock("../utils/systemDialogs", () => ({ openAndExpectReturn: async (open: () => Promise<unknown>) => open() }));

import { offerExactAlarms } from "./exactAlarms";

describe("offerExactAlarms: que el recordatorio suene a su hora", () => {
  beforeEach(() => Object.assign(world, { exact: false, offered: false, answer: true, asked: 0, opened: 0 }));

  it("con las alarmas exactas apagadas, lo ofrece y abre el ajuste", async () => {
    await offerExactAlarms();
    expect([world.asked, world.opened]).toEqual([1, 1]);
  });

  it("una sola vez, se conteste lo que se conteste", async () => {
    world.answer = false;
    await offerExactAlarms();
    await offerExactAlarms();
    expect([world.asked, world.opened]).toEqual([1, 0]);
  });

  it("si ya se puede, o no se sabe, no pregunta", async () => {
    for (const exact of [true, null]) {
      world.exact = exact;
      await offerExactAlarms();
    }
    expect(world.asked).toBe(0);
    expect(world.offered).toBe(false);
  });
});
