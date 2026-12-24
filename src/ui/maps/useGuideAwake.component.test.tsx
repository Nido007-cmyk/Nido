/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GUIDE_AWAKE_TAG, GUIDE_IDLE_MS, useGuideAwake } from "./useGuideAwake";

let mockAwake = false;
jest.mock("expo-keep-awake", () => ({
  activateKeepAwake: jest.fn(() => {
    mockAwake = true;
  }),
  deactivateKeepAwake: jest.fn(() => {
    mockAwake = false;
  }),
}));

type Fix = { latitude: number; longitude: number } | null;
const HOME = { latitude: 32.22, longitude: -110.97 };
const north = (m: number) => ({ latitude: HOME.latitude + m / 111_195, longitude: HOME.longitude });

describe("N-10: la pantalla sigue encendida mientras se guía", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockAwake = false;
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("se enciende al guiar y se suelta al terminar y al salir", async () => {
    const h = await renderHook(({ on, fix }: { on: boolean; fix: Fix }) => useGuideAwake(on, fix), { initialProps: { on: false, fix: HOME as Fix } });
    expect(mockAwake).toBe(false);
    await h.rerender({ on: true, fix: HOME });
    expect(mockAwake).toBe(true);
    await h.rerender({ on: false, fix: HOME });
    expect(mockAwake).toBe(false);
    await h.rerender({ on: true, fix: null });
    expect(mockAwake).toBe(true);
    await h.unmount();
    expect(mockAwake).toBe(false);
  });

  it("quieto, se suelta sola; el temblor del GPS no cuenta y andar la recupera", async () => {
    const h = await renderHook(({ fix }: { fix: Fix }) => useGuideAwake(true, fix), { initialProps: { fix: HOME as Fix } });
    await act(async () => {
      jest.advanceTimersByTime(GUIDE_IDLE_MS - 1000);
    });
    expect(mockAwake).toBe(true);
    await h.rerender({ fix: north(8) });
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(mockAwake).toBe(false);
    await h.rerender({ fix: north(60) });
    expect(mockAwake).toBe(true);
  });

  it("la pantalla de mapas la usa, y al llegar (o fuera del mapa, MN-5) la suelta", () => {
    const src = readFileSync(join(__dirname, "../MapScreen.tsx"), "utf8");
    expect(src).toContain("useGuideAwake(target !== null && !start && !reached && !outside, fix)");
    expect(GUIDE_AWAKE_TAG).not.toBe("nido-model-download");
  });
});
