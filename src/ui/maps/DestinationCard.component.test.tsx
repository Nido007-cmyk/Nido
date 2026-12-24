/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** «¿A dónde quieres ir?»: las tres formas de elegir un destino (2026-12-21). */
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("react-i18next", () => {
  // Estable, como la t de verdad: si cambiara, la búsqueda se repetiría.
  const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k);
  return { useTranslation: () => ({ t }) };
});
jest.mock("../theme", () => ({
  useTheme: () => ({
    colors: {
      id: "daylight",
      bg: { cardElevated: "#fff" },
      text: { heading: "#000", primary: "#111", secondary: "#555" },
      border: { default: "#ccc" },
    },
    typography: { ui: { title: { fontSize: 18 }, body: { fontSize: 16 }, caption: { fontSize: 13 } } },
  }),
}));
jest.mock("../kit/colors", () => ({ kitColors: () => ({ accentSoft: "#eee", accentText: "#063" }) }));

const mockNearest = { count: 0 };
jest.mock("../../maps/places", () => {
  const actual = jest.requireActual("../../maps/places") as Record<string, unknown> & { nearestPlaces: (...args: unknown[]) => unknown };
  return {
    ...actual,
    nearestPlaces: (...args: unknown[]) => {
      mockNearest.count += 1;
      return actual.nearestPlaces(...args);
    },
  };
});

const { DestinationCard, MapFoot } = require("./DestinationCard");
const { createSource } = require("../../maps/source");

const places = [
  { kind: "hospital", name: "Banner", lat: 32.2405, lon: -110.9459 },
  { kind: "hospital", name: "St. Mary's", lat: 32.2275, lon: -111.0 },
  { kind: "drinking_water", name: "", lat: 32.2218, lon: -110.9742 },
];
const here = { lat: 32.2217, lon: -110.9742 };
const speedway = { score: 2, hit: { kind: "street", name: "East Speedway Boulevard", lat: 32.236, lon: -110.93, source: "street", distanceM: null } };
const heading = createSource(0);
const noStreets = async () => [];
const base = { places, hasIndex: true, here, mapCenter: () => null, heading, lang: "es", searchPack: noStreets, onGo: () => {} };

const type = (text: string) =>
  act(async () => {
    fireEvent.changeText(screen.getByLabelText("mapScreen.search.placeholder"), text);
  });
const tap = (label: string | RegExp) =>
  act(async () => {
    fireEvent.press(screen.getByLabelText(label));
  });
const wait = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("DestinationCard", () => {
  it("tocar una clase enseña las más cercanas con «Ir», y otra vez las quita", async () => {
    const onGo = jest.fn();
    await render(<DestinationCard {...base} onGo={onGo} />);
    expect(screen.queryByText("Banner")).toBeNull();
    await tap("mapScreen.poi.hospital");
    const rows = screen.getAllByLabelText(/^mapScreen\.places\.go: /).map((n) => String(n.props.accessibilityLabel));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("St. Mary's");
    await tap("mapScreen.poi.hospital");
    expect(screen.queryByText("Banner")).toBeNull();
    await tap("mapScreen.poi.hospital");
    await tap(/Banner/);
    expect(onGo).toHaveBeenCalledWith({ kind: "hospital", name: "Banner", lat: 32.2405, lon: -110.9459 });
    // Al ir, la tarjeta queda como al principio.
    expect(screen.queryByText("Banner")).toBeNull();
  });

  it("un lugar sin nombre lleva el de su clase, una sola vez", async () => {
    await render(<DestinationCard {...base} />);
    await tap("mapScreen.poi.drinking_water");
    expect(screen.getByLabelText(/^mapScreen\.places\.go: mapScreen\.poi\.drinking_water, mapScreen\.places\.where/)).toBeTruthy();
  });

  it("sin posición en este mapa, mide desde el centro de lo que se ve y lo dice", async () => {
    const mapCenter = jest.fn(() => ({ lat: 32.2405, lon: -110.9459 }));
    await render(<DestinationCard {...base} here={null} mapCenter={mapCenter} />);
    expect(mapCenter).not.toHaveBeenCalled();
    await tap("mapScreen.poi.hospital");
    expect(screen.getAllByLabelText(/^mapScreen\.places\.go: /)[0].props.accessibilityLabel).toContain("Banner");
    expect(screen.getByText("mapScreen.places.fromCenter")).toBeTruthy();
  });

  it("lo que tiene nombre en el mapa sale con lo que es", async () => {
    const onGo = jest.fn();
    const park = { score: 3.9, hit: { kind: "park", name: "Reid Park", lat: 32.2101, lon: -110.921, source: "place", distanceM: null } };
    await render(<DestinationCard {...base} searchPack={async () => [park, speedway]} onGo={onGo} />);
    await type("reid");
    await wait(300);
    expect(screen.getByText(/mapScreen\.poi\.park/)).toBeTruthy();
    await tap(/Reid Park/);
    expect(onGo).toHaveBeenCalledWith({ kind: "park", name: "Reid Park", lat: 32.2101, lon: -110.921 });
  });

  it("busca lugares al momento y calles sin buscar en cada letra", async () => {
    const searchStreets = jest.fn(async () => [speedway]);
    const onGo = jest.fn();
    await render(<DestinationCard {...base} searchPack={searchStreets} onGo={onGo} />);
    await type("ban");
    expect(screen.getByLabelText(/Banner, mapScreen\.poi\.hospital/)).toBeTruthy();
    for (const q of ["sp", "spe", "speed"]) await type(q);
    expect(searchStreets).not.toHaveBeenCalled();
    expect(screen.getByText("mapScreen.search.loading")).toBeTruthy();
    await wait(200);
    expect(searchStreets).toHaveBeenCalledTimes(1);
    expect(searchStreets).toHaveBeenCalledWith("speed", here, 8, expect.any(Function));
    await tap(/East Speedway Boulevard, mapScreen\.search\.street/);
    expect(onGo).toHaveBeenCalledWith(expect.objectContaining({ kind: "street", name: "East Speedway Boulevard" }));
  });

  it("«no hay nada» solo cuando las calles también han contestado", async () => {
    let answer: (hits: unknown[]) => void = () => undefined;
    const searchStreets = jest.fn(() => new Promise((r) => { answer = r; }));
    await render(<DestinationCard {...base} searchPack={searchStreets} />);
    await type("zzzz");
    await wait(200);
    expect(screen.queryByText("mapScreen.search.none")).toBeNull();
    await act(async () => answer([]));
    expect(screen.getByText("mapScreen.search.none")).toBeTruthy();
  });

  it("si la búsqueda de calles falla, quedan los lugares y no se rompe", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    await render(<DestinationCard {...base} searchPack={async () => { throw new Error("nativo"); }} />);
    await type("banner");
    await wait(200);
    expect(screen.getByLabelText(/Banner, mapScreen\.poi\.hospital/)).toBeTruthy();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("M-108: un pack sin calles no espera por ellas; M-112: «!!» no es una búsqueda", async () => {
    const searchStreets = jest.fn(noStreets);
    await render(<DestinationCard {...base} hasIndex={false} searchPack={searchStreets} />);
    await type("zz");
    expect(screen.getByText("mapScreen.search.none")).toBeTruthy();
    for (const junk of ["!!", "🔥🔥"]) {
      await type(junk);
      expect(screen.queryByText("mapScreen.search.none")).toBeNull();
      expect(screen.getByText("mapScreen.search.hint")).toBeTruthy();
    }
    await wait(500);
    expect(searchStreets).not.toHaveBeenCalled();
  });

  it("M-113: la brújula mueve las flechas sin volver a buscar los cercanos ni las calles", async () => {
    const searchStreets = jest.fn(noStreets);
    const compass = createSource(0);
    const props = { ...base, heading: compass, searchPack: searchStreets };
    const ui = await render(<DestinationCard {...props} />);
    await tap("mapScreen.poi.hospital");
    const counted = mockNearest.count;
    for (let deg = 10; deg < 360; deg += 10) await act(async () => compass.set(deg));
    await ui.rerender(<DestinationCard {...props} />);
    expect(mockNearest.count).toBe(counted);
    await ui.rerender(<DestinationCard {...props} here={{ lat: 32.3, lon: -110.97 }} />);
    expect(mockNearest.count).toBe(counted + 1);
    // Con algo escrito, moverse reordena pero no vuelve a preguntar.
    await type("speed");
    await wait(200);
    await ui.rerender(<DestinationCard {...props} here={{ lat: 32.31, lon: -110.97 }} />);
    await wait(500);
    expect(searchStreets).toHaveBeenCalledTimes(1);
  });
});

describe("MapFoot: el pie del mapa", () => {
  it("sin nada tocado dice qué hacer; con un punto, qué es, a cuánto está y «Ir aquí»", async () => {
    const onGo = jest.fn();
    const onClear = jest.fn();
    const onShare = jest.fn();
    const r = await render(<MapFoot point={null} here={here} lang="es" onGo={onGo} onShare={onShare} onClear={onClear} />);
    expect(screen.getByText("mapScreen.map.tapHint")).toBeTruthy();
    await r.rerender(<MapFoot point={places[0]} here={here} lang="es" onGo={onGo} onShare={onShare} onClear={onClear} />);
    expect(screen.getByText("Banner")).toBeTruthy();
    expect(screen.getByText(/^mapScreen\.poi\.hospital · mapScreen\.places\.where/)).toBeTruthy();
    await tap("mapScreen.map.goHere: Banner");
    expect(onGo).toHaveBeenCalledWith(places[0]);
    await tap("mapScreen.share.button: Banner");
    expect(onShare).toHaveBeenCalledWith(places[0]);
    await tap("mapScreen.map.clearPoint");
    expect(onClear).toHaveBeenCalled();
    // Sin posición no se inventa una distancia.
    await r.rerender(<MapFoot point={{ kind: "pin", name: "Punto", lat: 1, lon: 1 }} here={null} lang="es" onGo={onGo} onShare={onShare} onClear={onClear} />);
    expect(screen.queryByText(/mapScreen\.places\.where/)).toBeNull();
  });
});
