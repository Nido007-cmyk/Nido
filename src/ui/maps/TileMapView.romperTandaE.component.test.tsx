/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * TANDA E · F5-2 (auditoría adversaria 2026-12-21): una tesela ausente
 * o dañada dentro del pack se pintaba como el fondo tierra silencioso:
 * la persona no podía distinguir «aquí el pack no trae tesela» de un
 * descampado real. La cura: la tesela pedida que el pack no trae se
 * marca de forma distinguible («tesela no disponible») SOLO dentro de
 * los bounds del pack; la tesela que el pack sí trae (aunque sea un
 * descampado) se pinta normal, y fuera de los bounds no se marca nada.
 */
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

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

const { TileMapView } = require("./TileMapView");
const { createSource } = require("../../maps/source");
const { tileIntersectsBounds, lonLatToWorld } = require("../../maps/tileMath");

const BOUNDS = { west: -111.1, south: 32.1, east: -110.8, north: 32.35 };

function makePack(tile: (z: number, x: number, y: number) => Promise<string | null>) {
  return {
    meta: {
      name: "Prueba",
      center: { lon: -110.9742, lat: 32.2217, zoom: 14 },
      minZoom: 10,
      maxZoom: 16,
      tileSize: 512,
      bounds: BOUNDS,
    },
    tile,
    places: async () => [],
    router: async () => null,
    close: async () => {},
  };
}

const PNG_URI = "data:image/png;base64,iVBORw0KGgo=";

async function renderMap(pack: unknown) {
  const ui = await render(
    <TileMapView
      pack={pack as never}
      fix={null}
      heading={createSource(null)}
      recenterSignal={0}
      attribution="© OpenStreetMap contributors"
      onOpenCredits={() => {}}
    />
  );
  const withLayout = ui.container.queryAll((node) => typeof node.props?.onLayout === "function");
  expect(withLayout.length).toBeGreaterThan(0);
  await fireEvent(withLayout[0], "layout", { nativeEvent: { layout: { width: 400, height: 400, x: 0, y: 0 } } });
  return ui;
}

describe("F5-2: la tesela ausente dentro del pack se marca; el descampado real no", () => {
  it("todas las teselas ausentes dentro de los bounds llevan la marca", async () => {
    const ui = await renderMap(makePack(async () => null));
    const markers = await ui.findAllByTestId("tile-unavailable");
    expect(markers.length).toBeGreaterThan(0);
  });

  it("la tesela que el pack sí trae (descampado incluido) no lleva marca", async () => {
    const ui = await renderMap(makePack(async () => PNG_URI));
    // Espera a que las teselas pedidas se pinten de verdad…
    await waitFor(() => {
      expect(ui.container.queryAll((node) => node.props?.source?.uri === PNG_URI).length).toBeGreaterThan(0);
    });
    // …y ninguna lleva la marca de no disponible.
    expect(ui.queryAllByTestId("tile-unavailable")).toHaveLength(0);
  });

  it("tileIntersectsBounds: dentro, solapando y fuera de los bounds", () => {
    // La tesela que contiene el centro del pack, derivada con la
    // propia proyección del repo.
    const w = lonLatToWorld(-110.9742, 32.2217, 10, 256);
    const tx = Math.floor(w.x / 256);
    const ty = Math.floor(w.y / 256);
    expect(tileIntersectsBounds(10, tx, ty, BOUNDS)).toBe(true);
    // El mundo entero (z0) solapa cualquier bounds.
    expect(tileIntersectsBounds(0, 0, 0, BOUNDS)).toBe(true);
    // Una tesela del Pacífico norte a z10 no toca Tucson.
    expect(tileIntersectsBounds(10, 100, 300, BOUNDS)).toBe(false);
    // Una tesela polar a z2 tampoco.
    expect(tileIntersectsBounds(2, 0, 0, BOUNDS)).toBe(false);
  });
});
