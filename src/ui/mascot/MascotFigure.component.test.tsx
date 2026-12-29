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
import { OFFICIAL_LOOK, type MascotLook } from "../../mascot/look";
import { MASCOT_LAYERS } from "./layers.generated";
import { groupStyles, MascotFigure, newMotion, SETTLE_MS, SHADE_GONE, TEMPO } from "./MascotFigure";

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

/**
 * Auditoría de movimientos (2026-12-29): brazos, manos, lo que lleva y las hojas
 * tienen que ir a una con el cuerpo, y nada puede pegar saltos.
 */
describe("auditoría de movimientos: todo va a una", () => {
  type Styled = { opacity?: { __getValue(): number }; transform: Array<Record<string, { __getValue?: () => unknown } | number | string>> };
  const styles = (object: MascotLook["object"] = "none") => {
    const m = newMotion();
    const s = groupStyles(m, 1, { hat: OFFICIAL_LOOK.hat, outfit: OFFICIAL_LOOK.outfit, object }, "smile") as unknown as Record<string, Styled>;
    return { m, s };
  };
  const value = (style: Styled, key: string) => {
    // La última: la propia del grupo, no la de respirar con el cuerpo.
    const e = [...style.transform].reverse().find((t) => key in t)![key] as { __getValue(): unknown };
    return e.__getValue();
  };

  it("la cara, el sombrero, el brote, la luz, los brazos y lo que lleva respiran con el cuerpo, ni más ni menos", () => {
    const { m, s } = styles("book");
    const breathe = s.body.transform;
    const rest = (group: string) => JSON.stringify(s[group].transform.slice(breathe.length).map((t) => Object.entries(t).map(([k, v]) => [k, typeof v === "object" && v && "__getValue" in v ? v.__getValue!() : v])));
    for (const group of ["face", "eyes", "pupils", "shines", "mouth", "hat", "sprout", "chest", "held", "glow", "arm-left", "arm-right", "arm-left-up", "brow-left"]) {
      const head = s[group].transform.slice(0, breathe.length);
      expect({ group, igual: head.every((t, i) => t === breathe[i]) }).toEqual({ group, igual: true });
      // Y ninguno sube ni gira por su cuenta al respirar.
      m.breath.setValue(0);
      const still = rest(group);
      m.breath.setValue(1);
      expect({ group, propio: rest(group) }).toEqual({ group, propio: still });
    }
  });

  it("con algo en las dos manos los brazos no se mecen: las manos no resbalan por el libro", () => {
    const libro = styles("book");
    libro.m.breath.setValue(1);
    expect(value(libro.s["arm-left"], "rotate")).toBe("0deg");
    const libre = styles();
    libre.m.breath.setValue(1);
    expect(value(libre.s["arm-left"], "rotate")).toBe("2deg");
  });

  it("la sombra del brazo bajado se va con el brazo, no después", () => {
    const { m, s } = styles();
    m.left.setValue(SHADE_GONE);
    expect(s["shade-left"].opacity!.__getValue()).toBe(0);
    expect(SHADE_GONE).toBeLessThanOrEqual(0.25);
  });

  it("las hojas llegan un poco tarde al saltar y al ladearse", () => {
    const { m, s } = styles();
    m.lean.setValue(1);
    expect(parseFloat(String(value(s.sprout, "rotate")))).toBeCloseTo(-2.2);
    m.squash.setValue(1);
    expect(value(s.sprout, "scaleY")).toBeCloseTo(1.1);
    m.squash.setValue(-0.6);
    expect(value(s.sprout, "scaleY")).toBeCloseTo(0.94);
  });

  const NAMES = new Map(Object.entries(MASCOT_LAYERS).map(([name, l]) => [JSON.stringify(l.src), name]));
  const loadAll = async (view: Awaited<ReturnType<typeof render>>) => {
    for (const n of view.container.queryAll((x) => x.type === "Image" && NAMES.has(JSON.stringify(x.props.source)))) await fireEvent(n, "load");
  };

  it("si deja de saludar a medias, el brazo baja sin caer de golpe", async () => {
    reader(false);
    const timing = jest.spyOn(Animated, "timing");
    const view = await render(<MascotFigure look={OFFICIAL_LOOK} size={200} mood="waving" />);
    await act(async () => { await Promise.resolve(); });
    await loadAll(view);
    await act(async () => { jest.advanceTimersByTime(600); });
    timing.mockClear();
    await view.rerender(<MascotFigure look={OFFICIAL_LOOK} size={200} mood="thinking" />);
    const back = timing.mock.calls.filter(([, c]) => c.toValue === 0 && c.duration === SETTLE_MS);
    // Salto, agachado, ladeo, saludo y los dos brazos.
    expect(back.length).toBeGreaterThanOrEqual(6);
    await view.unmount();
  });

  it("un toque mientras celebra no le quita su salto ni lo deja con los brazos arriba", async () => {
    reader(false);
    const timing = jest.spyOn(Animated, "timing");
    const hops = () => timing.mock.calls.filter(([, c]) => c.duration === 190).length;
    const view = await render(<MascotFigure look={OFFICIAL_LOOK} size={200} mood="happy" playful />);
    await act(async () => { await Promise.resolve(); });
    await loadAll(view);
    await act(async () => { jest.advanceTimersByTime(100); });
    const before = hops();
    // Celebrar ya trae sus dos saltos.
    expect(before).toBeGreaterThanOrEqual(2);
    const touch = view.container.queryAll((n) => typeof n.props.onResponderRelease === "function")[0];
    await fireEvent(touch, "responderRelease");
    expect(hops()).toBe(before);
    await view.unmount();
  });
});
