/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NIDO descansa entre respiración y respiración. Sin esa pausa la app no se
 * quedaba quieta nunca: dibujaba sin parar y avisaba ocho veces por segundo a
 * los servicios de accesibilidad (tablet emulada, 2026-12-23).
 */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render } from "@testing-library/react-native";
import { AccessibilityInfo, Animated } from "react-native";
import { OFFICIAL_LOOK } from "../../mascot/look";
import { MascotFigure, TEMPO } from "./MascotFigure";

const reader = (on: boolean) => jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(on);

async function moves(): Promise<number> {
  const timing = jest.spyOn(Animated, "timing");
  const view = await render(<MascotFigure look={OFFICIAL_LOOK} size={200} />);
  await act(async () => { await Promise.resolve(); });
  timing.mockClear();
  await act(async () => { jest.advanceTimersByTime(12_000); });
  const calls = timing.mock.calls.length;
  await view.unmount();
  return calls;
}

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("NIDO se queda quieto a ratos", () => {
  it("en cada estado la pausa deja ver la app parada", () => {
    // Android espera un segundo sin cambios para darla por quieta; en la tablet emulada se van 400 ms en el último cuadro.
    for (const [mood, t] of Object.entries(TEMPO)) expect({ mood, pausa: t.rest >= 1500 }).toEqual({ mood, pausa: true });
  });

  it("lo que hace en una respiración termina dentro de ella", () => {
    // Lo más tarde que empieza cada cosa, y lo que dura (dos parpadeos; una mirada).
    for (const { move } of Object.values(TEMPO)) {
      expect(move * 0.75 + 420).toBeLessThanOrEqual(move);
      expect(move * 0.65 + 360).toBeLessThanOrEqual(move);
    }
  });

  it("sin lector de pantalla se mueve; con él, nada", async () => {
    reader(false);
    expect(await moves()).toBeGreaterThan(0);
    reader(true);
    expect(await moves()).toBe(0);
  });
});
