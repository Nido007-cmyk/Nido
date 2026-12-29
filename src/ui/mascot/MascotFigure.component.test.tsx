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
import { act, fireEvent, render } from "@testing-library/react-native";
import { AccessibilityInfo, Animated } from "react-native";
import { OFFICIAL_LOOK } from "../../mascot/look";
import { MASCOT_LAYERS } from "./layers.generated";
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

/**
 * En un Android lento NIDO saludaba con la manga a medio cargar: se le veía el
 * brazo de debajo, sin pintar (tablet emulada, 2026-12-23).
 */
describe("NIDO saluda cuando el brazo está entero", () => {
  const RAISED = /-(?:lift\d|up)-/;
  const NAMES = new Map(Object.entries(MASCOT_LAYERS).map(([name, l]) => [JSON.stringify(l.src), name]));

  it("espera a la última pieza del brazo, y no a la primera", async () => {
    reader(false);
    const timing = jest.spyOn(Animated, "timing");
    const raised = () => timing.mock.calls.filter(([, c]) => c.duration === 540).length;
    const view = await render(<MascotFigure look={OFFICIAL_LOOK} size={200} mood="waving" />);
    await act(async () => { await Promise.resolve(); });
    const all = view.container.queryAll((n) => n.type === "Image" && NAMES.has(JSON.stringify(n.props.source)));
    const arm = all.filter((n) => RAISED.test(NAMES.get(JSON.stringify(n.props.source))!));
    // Cuatro posturas, y en cada una la mano, la manga y lo que asoma.
    expect(arm.length).toBe(12);
    for (const n of all) if (n !== arm[0]) await fireEvent(n, "load");
    await act(async () => { jest.advanceTimersByTime(3000); });
    expect(raised()).toBe(0);
    await fireEvent(arm[0], "load");
    expect(raised()).toBeGreaterThan(0);
    await view.unmount();
  });

  // Auditoría de la mascota (2026-12-25, F4): al cambiar de ropa y de lo que
  // lleva en la mano, volvía a saludar con las mangas de la ropa anterior.
  it("con otra ropa espera a las mangas nuevas antes de volver a saludar", async () => {
    reader(false);
    const timing = jest.spyOn(Animated, "timing");
    const raised = () => timing.mock.calls.filter(([, c]) => c.duration === 540).length;
    const view = await render(<MascotFigure look={OFFICIAL_LOOK} size={200} mood="waving" />);
    await act(async () => { await Promise.resolve(); });
    const loadAll = async () => {
      for (const n of view.container.queryAll((x) => x.type === "Image" && NAMES.has(JSON.stringify(x.props.source)))) await fireEvent(n, "load");
    };
    await loadAll();
    await act(async () => { jest.advanceTimersByTime(3000); });
    const before = raised();
    expect(before).toBeGreaterThan(0);
    await view.rerender(<MascotFigure look={{ ...OFFICIAL_LOOK, outfit: "hoodie-blue", object: "mug" }} size={200} mood="waving" />);
    await act(async () => { await Promise.resolve(); });
    await act(async () => { jest.advanceTimersByTime(3000); });
    expect(raised()).toBe(before);
    await loadAll();
    expect(raised()).toBeGreaterThan(before);
    await view.unmount();
  });
});
