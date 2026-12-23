/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * M-113 (el render del mapa): TileMapView es React.memo y los
 * segmentos de la ruta se calculan una vez por (ruta, zoom,
 * ventana). El contador vive en lonLatToWorld, la proyección que
 * routeSegments llama una vez por punto: un re-render con las
 * mismas props no puede volver a proyectar la ruta entera.
 */
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "es" } }),
}));

jest.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy", Rigid: "rigid", Soft: "soft" },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
  impactAsync: async () => {},
  notificationAsync: async () => {},
  selectionAsync: async () => {},
}));

const mockWorld = { count: 0 };
jest.mock("../../maps/tileMath", () => {
  const actual = jest.requireActual("../../maps/tileMath") as Record<string, unknown> & {
    lonLatToWorld: (...args: unknown[]) => unknown;
  };
  return {
    ...actual,
    lonLatToWorld: (...args: unknown[]) => {
      mockWorld.count += 1;
      return actual.lonLatToWorld(...args);
    },
  };
});

const { TileMapView } = require("./TileMapView");
const { createSource } = require("../../maps/source");

const pack = {
  meta: {
    center: { lon: -110.9742, lat: 32.2217, zoom: 14 },
    minZoom: 10,
    maxZoom: 16,
    tileSize: 512,
    bounds: { west: -111.1, south: 32.1, east: -110.8, north: 32.35 },
  },
  tile: async () => null,
  close: async () => {},
};
// Una ruta de 12 puntos: sin memorizar, cada render la proyecta entera.
const route = Array.from({ length: 12 }, (_, i) => ({
  lon: -110.9742 + i * 0.001,
  lat: 32.2217 + i * 0.0005,
}));
const target = { kind: "hospital", name: "Banner", lat: 32.228, lon: -110.968 };
const fix = { latitude: 32.2217, longitude: -110.9742, accuracyM: 8, timeMs: 1, live: true };

describe("TileMapView · M-113", () => {
  it("el visor exportado es un componente memo", () => {
    expect((TileMapView as { $$typeof?: symbol }).$$typeof).toBe(Symbol.for("react.memo"));
  });

  it("un re-render con las mismas props no vuelve a proyectar la ruta", async () => {
    const props = {
      pack: pack as never,
      fix: fix as never,
      heading: createSource(0),
      recenterSignal: 0,
      attribution: "OSM",
      onOpenCredits: () => {},
      target: target as never,
      route,
    };
    const ui = await render(<TileMapView {...props} />);
    // La ventana: sin tamaño no hay bloque de objetivo ni ruta.
    const withLayout = ui.container.queryAll((node) => typeof node.props?.onLayout === "function");
    expect(withLayout.length).toBeGreaterThan(0);
    await fireEvent(withLayout[0], "layout", { nativeEvent: { layout: { width: 400, height: 400, x: 0, y: 0 } } });
    // El primer render ya medido deja correr el centrado inicial en
    // el fijo; la vara se mide desde un estado quieto.
    await ui.rerender(<TileMapView {...props} />);
    const trasMedir = mockWorld.count;
    expect(trasMedir).toBeGreaterThan(0);
    await ui.rerender(<TileMapView {...props} />);
    await ui.rerender(<TileMapView {...props} />);
    // Sin memo + sin useMemo, cada re-render proyecta los 12 puntos
    // otra vez (>= 12 llamadas); con la cura, el delta es el de los
    // puntos sueltos del render (centro, fijo, objetivo), nunca la
    // ruta entera.
    expect(mockWorld.count - trasMedir).toBeLessThan(route.length);
  });
});
