/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** La cámara de la navegación: sigue, gira y se suelta (2026-12-21). */
import { describe, expect, it, jest } from "@jest/globals";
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
const { TileMapView } = require("./TileMapView");
const { createSource } = require("../../maps/source");

const pack = {
  meta: {
    center: { lon: -110.9742, lat: 32.2217, zoom: 14 },
    minZoom: 10,
    maxZoom: 16,
    tileSize: 512,
    bounds: { west: -111.1, south: 32.1, east: -110.8, north: 32.35 },
    name: "Doble",
  },
  tile: async () => null,
  close: async () => {},
};
const fix = (lat: number, lon: number) => ({ latitude: lat, longitude: lon, accuracyM: 0, timeMs: 1, live: true });
const target = { kind: "hospital", name: "Banner", lat: 32.2221, lon: -110.9738 };
const base = { pack: pack as never, heading: createSource(0), recenterSignal: 0, attribution: "OSM", onOpenCredits: () => {}, target: target as never };

async function show(props: Record<string, unknown>) {
  const r = await render(<TileMapView {...base} {...props} />);
  await act(async () => {
    fireEvent(screen.getByRole("adjustable"), "layout", { nativeEvent: { layout: { width: 400, height: 600 } } });
  });
  return r;
}
const flat = (el: { props: Record<string, unknown> }) => StyleSheet.flatten(el.props.style) as Record<string, never>;
/** Dónde cae el punto azul en la franja (el lienzo más el punto; sin giro, o con la persona en el eje). */
function dotAt() {
  const stage = flat(screen.getByTestId("map-stage", { includeHiddenElements: true }));
  const you = screen.getByLabelText("mapScreen.map.you", { includeHiddenElements: true });
  const dot = flat(you.children[you.children.length - 1] as never);
  return { x: Number(stage.left) + Number(dot.left) + 9, y: Number(stage.top) + Number(dot.top) + 9 };
}

describe("TileMapView siguiendo a la persona", () => {
  const turn = createSource(135);

  it("la persona se queda en su sitio de la franja aunque se mueva, con o sin giro", async () => {
    const r = await show({ fix: fix(32.2217, -110.9742), follow: { turn: null } });
    expect(dotAt().x).toBeCloseTo(200, 0);
    expect(dotAt().y).toBeCloseTo(390, 0);
    await r.rerender(<TileMapView {...base} fix={fix(32.23, -110.96)} follow={{ turn: null }} />);
    expect(dotAt().x).toBeCloseTo(200, 0);
    expect(dotAt().y).toBeCloseTo(390, 0);
    await r.rerender(<TileMapView {...base} fix={fix(32.23, -110.96)} follow={{ turn }} />);
    expect(dotAt().x).toBeCloseTo(200, 0);
    expect(dotAt().y).toBeCloseTo(390, 0);
    const stage = flat(screen.getByTestId("map-stage", { includeHiddenElements: true }));
    expect(stage.transform).toEqual([{ rotate: "-135deg" }]);
    // El pin gira al revés: se queda derecho.
    expect(flat(screen.getByTestId("goal-pin", { includeHiddenElements: true })).transform).toEqual([{ rotate: "135deg" }]);
  });

  it("sin seguimiento, el lienzo es la franja y no gira", async () => {
    await show({ fix: fix(32.2217, -110.9742) });
    expect(flat(screen.getByTestId("map-stage", { includeHiddenElements: true }))).toMatchObject({ left: 0, top: 0, width: 400, height: 600, transform: [{ rotate: "0deg" }] });
  });

  it("mover el mapa con el lector de pantalla suelta el seguimiento; acercar no", async () => {
    const onFollowBreak = jest.fn();
    await show({ fix: fix(32.2217, -110.9742), follow: { turn: null }, onFollowBreak });
    const map = screen.getByRole("adjustable");
    await act(async () => {
      fireEvent(map, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    });
    expect(onFollowBreak).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent(map, "accessibilityAction", { nativeEvent: { actionName: "moveNorth" } });
    });
    expect(onFollowBreak).toHaveBeenCalledTimes(1);
  });
});
