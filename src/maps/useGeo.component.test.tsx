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
  startHeadingResult: "started" as string,
  gpsEnabledCalls: 0,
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
    return mockGeo.startHeadingResult;
  },
  stopHeading: () => {},
  addLocationListener: (cb: never) => {
    mockGeo.locationCb = cb as never;
    return { remove: () => {} };
  },
  addGpsStatusListener: () => ({ remove: () => {} }),
  startLocation: () => "started",
  stopLocation: () => {},
  isGpsEnabled: () => {
    mockGeo.gpsEnabledCalls += 1;
    return true;
  },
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
      // Sin que el sensor diga nada más: quieto del todo no avisa.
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

describe("useGeo · auditoría del 19 dic (B-2, B-5, B-6)", () => {
  it("B-2: lo que devuelve startHeading llega a la pantalla: esperando, sin sensor o sin arrancar", async () => {
    (AppState as { currentState: string }).currentState = "active";
    for (const [result, want] of [["started", "waiting"], ["no-sensor", "none"], ["error", "failed"], ["unavailable", "none"]] as const) {
      mockGeo.startHeadingResult = result;
      const hook = await renderHook(() => useGeo(true));
      await act(async () => {
        await Promise.resolve();
      });
      expect(hook.result.current.compass).toBe(want);
      await hook.unmount();
    }
    mockGeo.startHeadingResult = "started";
  });

  it("B-5: el GPS encendido se pregunta al módulo al arrancar, no en cada repintado", async () => {
    const { PermissionsAndroid, Platform } = require("react-native");
    (AppState as { currentState: string }).currentState = "active";
    const os = Platform.OS;
    Platform.OS = "android";
    const check = jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(true as never);
    mockGeo.gpsEnabledCalls = 0;
    try {
      const hook = await renderHook(() => useGeo(true));
      await act(async () => {
        await Promise.resolve();
      });
      expect(hook.result.current.status).toBe("searching");
      const asked = mockGeo.gpsEnabledCalls;
      for (let i = 0; i < 10; i++) {
        await act(async () => {
          mockGeo.locationCb?.({ latitude: 32.2, longitude: -110.9, timeMs: Date.now(), accuracyM: 5, live: true });
        });
      }
      expect(hook.result.current.status).toBe("live");
      expect(mockGeo.gpsEnabledCalls).toBe(asked);
      expect(asked).toBeLessThanOrEqual(1);
      await hook.unmount();
    } finally {
      check.mockRestore();
      Platform.OS = os;
    }
  });

  it("B-6: volver a primer plano no convierte «bloqueado» en «pedir permiso»", async () => {
    const { PermissionsAndroid, Platform } = require("react-native");
    (AppState as { currentState: string }).currentState = "active";
    const os = Platform.OS;
    Platform.OS = "android";
    const handlers: Array<(s: string) => void> = [];
    const listen = jest.spyOn(AppState, "addEventListener").mockImplementation(((_t: string, h: (s: string) => void) => {
      handlers.push(h);
      return { remove: () => {} };
    }) as never);
    const check = jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(false as never);
    const ask = jest
      .spyOn(PermissionsAndroid, "requestMultiple")
      .mockResolvedValue({ "android.permission.ACCESS_FINE_LOCATION": "never_ask_again", "android.permission.ACCESS_COARSE_LOCATION": "never_ask_again" } as never);
    try {
      const hook = await renderHook(() => useGeo(true));
      await act(async () => {
        await Promise.resolve();
      });
      expect(hook.result.current.status).toBe("need-permission");
      await act(async () => {
        await hook.result.current.requestPermission();
      });
      expect(hook.result.current.status).toBe("blocked");
      // La persona va a Ajustes, no toca nada y vuelve.
      await act(async () => {
        handlers.forEach((h) => h("background"));
      });
      await act(async () => {
        handlers.forEach((h) => h("active"));
        await Promise.resolve();
      });
      await act(async () => {
        await Promise.resolve();
      });
      expect(check).toHaveBeenCalled();
      expect(hook.result.current.status).toBe("blocked");
      // Si lo activó en Ajustes, sí cambia.
      check.mockResolvedValue(true as never);
      await act(async () => {
        handlers.forEach((h) => h("background"));
      });
      await act(async () => {
        handlers.forEach((h) => h("active"));
        await Promise.resolve();
      });
      await act(async () => {
        await Promise.resolve();
      });
      expect(hook.result.current.permission).toBe("granted");
      await hook.unmount();
    } finally {
      ask.mockRestore();
      check.mockRestore();
      listen.mockRestore();
      Platform.OS = os;
    }
  });
});
