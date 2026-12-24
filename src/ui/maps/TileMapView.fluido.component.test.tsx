/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 2026-12-21 (el dueño: «la parte de mapas anda bloqueando el app»): lo que
 * cuesta mover el mapa. Arrastrar y pellizcar mueven un lienzo; las imágenes
 * y los trozos de la ruta no se vuelven a pintar. Y los toques.
 */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: "es" } }) }));
jest.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  impactAsync: async () => {},
  notificationAsync: async () => {},
  selectionAsync: async () => {},
}));

const mockImages = { paints: 0 };
jest.mock("react-native/Libraries/Image/Image", () => {
  const ReactActual = jest.requireActual("react") as typeof React;
  return {
    __esModule: true,
    default: (props: { source?: { uri?: string } }) => {
      mockImages.paints += 1;
      return ReactActual.createElement("MapImage", props);
    },
  };
});

const { TileMapView } = require("./TileMapView");
const { createSource } = require("../../maps/source");
const { lonLatToWorld } = require("../../maps/tileMath");

const CENTER = { lon: -110.9742, lat: 32.2217 };
const PNG = "data:image/png;base64,AAAA";
function makePack(tile = async (_z: number, _x: number, _y: number): Promise<string | null> => PNG) {
  return {
    id: "doble",
    meta: {
      center: { ...CENTER, zoom: 14 },
      minZoom: 10,
      maxZoom: 16,
      tileSize: 512,
      bounds: { west: -111.4, south: 31.9, east: -110.5, north: 32.6 },
      name: "Doble",
    },
    tile,
  };
}
const route = Array.from({ length: 40 }, (_, i) => ({ lon: CENTER.lon + i * 0.0006, lat: CENTER.lat + i * 0.0003 }));
const base = { fix: null, heading: createSource(0), recenterSignal: 0, attribution: "OSM", onOpenCredits: () => {} };
const flat = (el: { props: Record<string, unknown> }) => StyleSheet.flatten(el.props.style as never) as Record<string, never>;
const canvas = () => screen.getByTestId("map-canvas", { includeHiddenElements: true });
const images = () => canvas().queryAll((n: { type: string }) => n.type === "MapImage");
const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) {
      await Promise.resolve();
      jest.advanceTimersByTime(20);
    }
  });

async function show(props: Record<string, unknown> = {}, pack: unknown = makePack()) {
  const ui = await render(<TileMapView {...base} pack={pack as never} {...props} />);
  await act(async () => {
    fireEvent(screen.getByTestId("map-root"), "layout", { nativeEvent: { layout: { width: 400, height: 600 } } });
  });
  await settle();
  return ui;
}
/** Un gesto como el que manda Android: los dedos, y dónde caen en el mapa. */
let clock = 0;
const touch = (...at: Array<[number, number]>) => {
  clock += 16;
  const bank = at.map(([x, y]) => ({
    touchActive: true,
    startPageX: x,
    startPageY: y + 100,
    startTimeStamp: clock,
    currentPageX: x,
    currentPageY: y + 100,
    currentTimeStamp: clock,
    previousPageX: x,
    previousPageY: y + 100,
    previousTimeStamp: clock - 16,
  }));
  return {
    nativeEvent: {
      touches: at.map(([x, y], i) => ({ identifier: i, pageX: x, pageY: y + 100, locationX: x, locationY: y })),
      changedTouches: [],
      pageX: at[0]?.[0] ?? 0,
      pageY: (at[0]?.[1] ?? 0) + 100,
      locationX: at[0]?.[0] ?? 0,
      locationY: at[0]?.[1] ?? 0,
    },
    touchHistory: { touchBank: bank, numberActiveTouches: at.length, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: clock },
  };
};
const finger = (name: string, ...at: Array<[number, number]>) =>
  act(async () => {
    const map = screen.getByTestId("map-root");
    (map.props[name] as (e: unknown) => void)(touch(...at));
  });

beforeEach(() => {
  jest.useFakeTimers();
  mockImages.paints = 0;
});
afterEach(() => {
  jest.useRealTimers();
});

describe("mover el mapa", () => {
  it("arrastrar mueve el lienzo y no vuelve a pintar ni una imagen ni un trozo de ruta", async () => {
    await show({ route, target: route[39] });
    expect(images().length).toBeGreaterThan(8);
    const bars = canvas().queryAll((n: { props: { style?: unknown } }) => flat(n as never)?.backgroundColor === "#B42318").length;
    expect(bars).toBeGreaterThan(3);
    const before = flat(canvas()).transform as unknown as Array<Record<string, number>>;
    const painted = mockImages.paints;
    const kids = canvas().children;
    await finger("onResponderGrant", [200, 300]);
    for (let i = 1; i <= 12; i++) await finger("onResponderMove", [200 + i * 2, 300 + i]);
    const after = flat(canvas()).transform as unknown as Array<Record<string, number>>;
    expect(after[0].translateX - before[0].translateX).toBeCloseTo(24, 3);
    expect(after[1].translateY - before[1].translateY).toBeCloseTo(12, 3);
    expect(mockImages.paints).toBe(painted);
    canvas().children.forEach((k, i) => expect((k as { props: unknown }).props).toBe((kids[i] as { props: unknown }).props));
  });

  it("pellizcar escala el lienzo; las imágenes solo cambian al cambiar de nivel", async () => {
    await show();
    const painted = mockImages.paints;
    await finger("onResponderGrant", [150, 300]);
    await finger("onResponderMove", [150, 300], [250, 300]);
    for (const spread of [104, 110, 118]) await finger("onResponderMove", [200 - spread / 2, 300], [200 + spread / 2, 300]);
    const [, , { scale }] = flat(canvas()).transform as unknown as Array<Record<string, number>>;
    expect(scale).toBeCloseTo(1.18, 2);
    expect(mockImages.paints).toBe(painted);
  });

  it("lo pintado cae donde dice la proyección, también tras mover y pellizcar", async () => {
    await show();
    await finger("onResponderGrant", [100, 100]);
    await finger("onResponderMove", [160, 40]);
    await finger("onResponderMove", [160, 40], [260, 40]);
    await finger("onResponderMove", [130, 40], [290, 40]);
    await settle();
    const [{ translateX }, { translateY }, { scale }] = flat(canvas()).transform as unknown as Array<Record<string, number>>;
    // El centro de lo que se ve, según el propio lienzo.
    const at = images()[0];
    const s = flat(at as never);
    const left = Number(s.left) * scale + translateX;
    const top = Number(s.top) * scale + translateY;
    expect(Number.isFinite(left + top)).toBe(true);
    const covered = (images() as Array<{ props: Record<string, unknown> }>).map((im) => {
      const st = flat(im);
      return [Number(st.left) * scale + translateX, Number(st.top) * scale + translateY, Number(st.width) * scale, Number(st.height) * scale];
    });
    for (const [x, y] of [[1, 1], [399, 1], [1, 599], [399, 599], [200, 300]]) {
      expect(covered.some(([l, t, w, h]) => x >= l && x <= l + w && y >= t && y <= t + h)).toBe(true);
    }
  });

  it("al acercar de nivel, lo de antes sigue debajo hasta que llega lo nuevo", async () => {
    let hold = false;
    const waiting: Array<() => void> = [];
    const asked: string[] = [];
    await show(
      {},
      makePack((z, x, y) => {
        asked.push(`${z}/${x}/${y}`);
        return new Promise((r) => (hold ? waiting.push(() => r(PNG)) : r(PNG)));
      }),
    );
    const old = images().length;
    hold = true;
    await act(async () => {
      fireEvent(screen.getByRole("adjustable"), "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    });
    await settle();
    expect(waiting.length).toBeGreaterThan(0);
    expect(images().length).toBe(old);
    // La del centro se pide antes que las de las orillas.
    const w = lonLatToWorld(CENTER.lon, CENTER.lat, 15, 256);
    const [z, x, y] = asked[old].split("/").map(Number);
    const tile = 256 * 2 ** (15 - z);
    expect(Math.abs((x + 0.5) * tile - w.x)).toBeLessThanOrEqual(tile);
    expect(Math.abs((y + 0.5) * tile - w.y)).toBeLessThanOrEqual(tile);
    waiting.forEach((go) => go());
    await settle();
    expect(images().every((im) => Number(flat(im).width) === tile + 1)).toBe(true);
  });

  it("las imágenes que llegan juntas se pintan de una vez", async () => {
    await show();
    // Cada una se pinta una sola vez, no una por cada otra que llega.
    expect(mockImages.paints).toBe(images().length);
  });
});

describe("tocar el mapa", () => {
  const tap = async (x: number, y: number) => {
    await finger("onResponderGrant", [x, y]);
    await act(async () => {
      (screen.getByTestId("map-root").props.onResponderRelease as (e: unknown) => void)({
        ...touch(),
        nativeEvent: { touches: [], changedTouches: [], pageX: x, pageY: y + 100, locationX: x, locationY: y },
      });
    });
  };
  const wait = (ms: number) =>
    act(async () => {
      jest.advanceTimersByTime(ms);
    });

  it("un toque da el punto; dos seguidos acercan y no eligen nada", async () => {
    const onTap = jest.fn();
    await show({ onTap });
    await tap(200, 300);
    expect(onTap).not.toHaveBeenCalled();
    await wait(400);
    expect(onTap).toHaveBeenCalledTimes(1);
    const at = onTap.mock.calls[0][0] as { lat: number; lon: number; zoom: number; metersPerPoint: number };
    expect(at.lat).toBeCloseTo(CENTER.lat, 4);
    expect(at.lon).toBeCloseTo(CENTER.lon, 4);
    expect(at.zoom).toBe(14);
    expect(at.metersPerPoint).toBeCloseTo(8.08, 1);
    await tap(200, 300);
    await tap(200, 300);
    await wait(400);
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("adjustable").props.accessibilityValue).toEqual({ text: "mapScreen.map.zoomValue" });
  });

  it("arrastrar o mantener pulsado no es un toque", async () => {
    const onTap = jest.fn();
    const onLongPress = jest.fn();
    await show({ onTap, onLongPress });
    await finger("onResponderGrant", [200, 300]);
    await finger("onResponderMove", [240, 300]);
    await finger("onResponderRelease");
    await wait(400);
    await finger("onResponderGrant", [200, 300]);
    await wait(600);
    await finger("onResponderRelease");
    await wait(400);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onTap).not.toHaveBeenCalled();
  });

  it("cerrar el mapa con un toque a medias no avisa a nadie", async () => {
    const onTap = jest.fn();
    const ui = await show({ onTap });
    await tap(200, 300);
    await ui.unmount();
    await wait(500);
    expect(onTap).not.toHaveBeenCalled();
  });

  it("un punto que llega en un mensaje se encuadra, y el primer fijo del GPS no se lleva el mapa", async () => {
    const point = { lat: 32.3, lon: -110.8 };
    const ui = await show({ marked: point });
    await ui.rerender(<TileMapView {...base} pack={makePack() as never} marked={point} focusSignal={1} />);
    const pin = () => flat(screen.getByTestId("marked-pin", { includeHiddenElements: true }));
    expect(Number(pin().left) + 17).toBeCloseTo(200, 0);
    expect(Number(pin().top) + 44).toBeCloseTo(300, 0);
    const fix = { latitude: 32.0, longitude: -111.2, accuracyM: 5, timeMs: 1, live: true };
    await ui.rerender(<TileMapView {...base} pack={makePack() as never} marked={point} focusSignal={1} fix={fix as never} />);
    expect(Number(pin().left) + 17).toBeCloseTo(200, 0);
  });

  it("el punto tocado lleva su pin y la salida elegida su marca; la línea recta sale de ella", async () => {
    const start = { lat: CENTER.lat + 0.004, lon: CENTER.lon };
    const ui = await show({ marked: CENTER });
    expect(screen.getByTestId("marked-pin", { includeHiddenElements: true })).toBeTruthy();
    await ui.rerender(<TileMapView {...base} pack={makePack() as never} target={CENTER} start={start} />);
    expect(screen.getByTestId("goal-pin", { includeHiddenElements: true })).toBeTruthy();
    const mark = flat(screen.getByTestId("route-start", { includeHiddenElements: true }));
    expect(Number(mark.left) + 11).toBeCloseTo(200, 0);
    expect(Number(mark.top)).toBeLessThan(300);
  });
});

describe("auditoría del 19 dic: lo viejo del visor (M-8, B-8, B-9)", () => {
  const fix = { latitude: CENTER.lat, longitude: CENTER.lon, accuracyM: 5000, timeMs: 1, live: true };
  const accessibleAncestor = (el: { parent: unknown }) => {
    let node = el.parent as { props?: Record<string, unknown>; parent: unknown } | null;
    while (node) {
      if (node.props?.accessible === true) return node;
      node = node.parent as typeof node;
    }
    return null;
  };

  it("M-8: «Tu posición» y los créditos se enfocan solos; el mapa sigue con sus acciones", async () => {
    await show({ fix: { ...fix, accuracyM: 5 } });
    const you = screen.getByLabelText("mapScreen.map.you", { includeHiddenElements: true });
    expect(you.props.accessible).toBe(true);
    expect(accessibleAncestor(you as never)).toBeNull();
    const credits = screen.getByLabelText("mapScreen.action.credits");
    expect(accessibleAncestor(credits as never)).toBeNull();
    const map = screen.getByRole("adjustable");
    expect((map.props.accessibilityActions as Array<{ name: string }>).map((a) => a.name)).toEqual(
      expect.arrayContaining(["increment", "decrement", "moveNorth", "moveSouth", "moveEast", "moveWest"]),
    );
    // La capa del lector no recibe los dedos: los gestos siguen en la raíz.
    expect(map.props.pointerEvents).toBe("none");
  });

  it("B-8: con 5 km de precisión a zoom 16, el círculo no pasa de lo que cubre la vista", async () => {
    await show({ fix });
    for (const _ of [1, 2]) {
      await act(async () => {
        fireEvent(screen.getByRole("adjustable"), "accessibilityAction", { nativeEvent: { actionName: "increment" } });
      });
    }
    await settle();
    expect(screen.getByRole("adjustable").props.accessibilityValue).toEqual({ text: "mapScreen.map.zoomValue" });
    const circle = screen
      .getByTestId("map-stage", { includeHiddenElements: true })
      .queryAll((n: { props: { style?: unknown } }) => flat(n as never)?.backgroundColor === "rgba(26, 115, 232, 0.15)")[0];
    expect(circle).toBeTruthy();
    const w = Number(flat(circle as never).width);
    // Sin tope medía unos 5.000 puntos de ancho; la vista es de 400 × 600.
    expect(w).toBeLessThanOrEqual(2 * Math.ceil(Math.hypot(200, 300)) + 4);
    expect(w).toBeGreaterThan(2 * Math.hypot(200, 300) - 1);
  });

  it("B-9: un dedo que cae sobre la atribución no mueve el punto del pellizco", async () => {
    const pinch = async (offX: number, offY: number) => {
      await show();
      const map = screen.getByTestId("map-root");
      const ev = (a: [number, number], b: [number, number]) => {
        const e = touch(a, b);
        // El segundo dedo, medido desde la vista que tocó (la atribución), como manda Android.
        (e.nativeEvent.touches[1] as { locationX: number; locationY: number }).locationX = b[0] - offX;
        (e.nativeEvent.touches[1] as { locationX: number; locationY: number }).locationY = b[1] - offY;
        return e;
      };
      await act(async () => {
        (map.props.onResponderGrant as (e: unknown) => void)(touch([150, 300]));
        (map.props.onResponderMove as (e: unknown) => void)(ev([150, 300], [380, 580]));
        (map.props.onResponderMove as (e: unknown) => void)(ev([120, 280], [400, 600]));
      });
      const out = flat(canvas()).transform;
      await screen.unmount();
      return out;
    };
    const plain = await pinch(0, 0);
    const onCredits = await pinch(320, 560);
    expect(onCredits).toEqual(plain);
  });
});
