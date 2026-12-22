/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * M-113 (la brújula): el oyente de rumbo no fija estado si el
 * rumbo suavizado se movió menos de 0,5° desde el último pintado;
 * la cadencia nativa no se toca. El doble de nido-geo captura el
 * oyente y el test lo alimenta a mano.
 */
import { jest, describe, it, expect } from "@jest/globals";
import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";

const mockGeo = {
  headingCb: null as null | ((r: { magneticDeg: number; accuracy: "high" }) => void),
  locationCb: null as null | ((f: Record<string, unknown>) => void),
  declination: 0,
  startHeadingCalls: 0,
};
jest.mock("nido-geo", () => ({
  isAvailable: () => true,
  hasCompass: () => true,
  addHeadingListener: (cb: never) => {
    mockGeo.headingCb = cb as never;
    return { remove: () => {} };
  },
  startHeading: () => {
    mockGeo.startHeadingCalls += 1;
  },
  stopHeading: () => {},
  addLocationListener: (cb: never) => {
    mockGeo.locationCb = cb as never;
    return { remove: () => {} };
  },
  addGpsStatusListener: () => ({ remove: () => {} }),
  startLocation: () => "started",
  stopLocation: () => {},
  isGpsEnabled: () => true,
  declination: () => mockGeo.declination,
  openLocationSettings: () => {},
}));

const { useGeo } = require("./useGeo");

describe("useGeo · M-113 (suelo de la brújula)", () => {
  it("los eventos que no mueven el rumbo suavizado 0,5° no fijan estado; uno grande sí", async () => {
    (AppState as { currentState: string }).currentState = "active";
    const hook = await renderHook(() => useGeo(true));
    expect(mockGeo.headingCb).toBeTruthy();
    const fire = async (deg: number) => {
      await act(async () => {
        mockGeo.headingCb?.({ magneticDeg: deg, accuracy: "high" });
      });
    };
    await fire(100);
    const { heading } = hook.result.current;
    const primero = heading.get();
    expect(primero?.magneticDeg).toBeCloseTo(100, 5);
    // Ruido: el suavizado (alfa 0,25) se mueve ~0,025°: sin estado nuevo.
    await fire(100.1);
    await fire(99.9);
    expect(heading.get()).toBe(primero);
    // Un giro de verdad supera el suelo y pinta.
    await fire(140);
    expect(heading.get()).not.toBe(primero);
    expect(heading.get()?.magneticDeg).toBeGreaterThan(105);
    await hook.unmount();
  });

  it("con el teléfono quieto, el norte se corrige en cuanto llega la posición (tablet emulada, 2026-12-21)", async () => {
    const { PermissionsAndroid, Platform } = require("react-native");
    (AppState as { currentState: string }).currentState = "active";
    const os = Platform.OS;
    Platform.OS = "android";
    const check = jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(true as never);
    try {
      const hook = await renderHook(() => useGeo(true));
      await act(async () => {
        await Promise.resolve();
      });
      const fire = () => act(async () => {
        mockGeo.headingCb?.({ magneticDeg: 100, accuracy: "high" });
      });
      await fire();
      const { heading } = hook.result.current;
      expect(heading.get()?.declinationDeg).toBeNaN(); // aún sin posición
      expect(mockGeo.locationCb).toBeTruthy();
      mockGeo.declination = 11.4;
      await act(async () => {
        mockGeo.locationCb?.({ latitude: 32.7157, longitude: -117.1611, ellipsoidAltitudeM: 10, timeMs: Date.now(), accuracyM: 5, live: true });
      });
      // El rumbo no se ha movido ni medio grado, y aun así se vuelve a decir.
      await fire();
      expect(heading.get()?.declinationDeg).toBe(11.4);
      expect(heading.get()?.trueDeg).toBeCloseTo(111.4, 1);
      await hook.unmount();
    } finally {
      mockGeo.declination = 0;
      check.mockRestore();
      Platform.OS = os;
    }
  });

  it("la brújula avisa a quien la lee, sin repintar a quien usa el GPS", async () => {
    (AppState as { currentState: string }).currentState = "active";
    let paints = 0;
    const hook = await renderHook(() => {
      paints++;
      return useGeo(true);
    });
    const settled = paints;
    const heard = jest.fn();
    const off = hook.result.current.heading.subscribe(heard);
    for (let deg = 0; deg < 360; deg += 20) {
      await act(async () => {
        mockGeo.headingCb?.({ magneticDeg: deg, accuracy: "high" });
      });
    }
    expect(heard.mock.calls.length).toBeGreaterThan(10);
    expect(paints).toBe(settled);
    off();
    await hook.unmount();
  });
});
