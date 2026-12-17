/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Mapas sin red, «Lugares cerca» (0.1.150, pasada del dueño en la Tab A9+:
 * «dónde están las leyendas o cómo se navega a los lugares»).
 */
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k),
  }),
}));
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

const { PlacesCard, GuideCard, LegendCard, formatDistance } = require("./PlacesPanel");

const places = [
  { kind: "hospital", name: "Banner", lat: 32.2405, lon: -110.9459 },
  { kind: "drinking_water", name: "", lat: 32.2218, lon: -110.9742 },
  { kind: "police", name: "Central", lat: 32.2219, lon: -110.97 },
];
const fix = { latitude: 32.2217, longitude: -110.9742, accuracyM: 8 };

describe("formatDistance", () => {
  it("metros redondeados a 5 y km con un decimal", () => {
    expect(formatDistance(23, "es")).toBe("25 m");
    expect(formatDistance(1, "es")).toBe("1 m");
    expect(formatDistance(1530, "es")).toBe("1,5 km");
    expect(formatDistance(1530, "en")).toBe("1.5 km");
    expect(formatDistance(23456, "en")).toBe("23 km");
  });
});

describe("PlacesCard", () => {
  it("lista los más cercanos primero y un lugar sin nombre lleva el de su clase", async () => {
    await render(<PlacesCard places={places} fix={fix} headingDeg={0} lang="es" onGo={() => {}} />);
    const names = screen
      .getAllByLabelText(/mapScreen\.places\.goA11y/)
      .map((n) => JSON.parse(String(n.props.accessibilityLabel).replace("mapScreen.places.goA11y:", "")).name);
    expect(names).toEqual(["mapScreen.poi.drinking_water", "Central", "Banner"]);
  });

  it("los filtros por clase dejan solo esa clase", async () => {
    await render(<PlacesCard places={places} fix={fix} headingDeg={0} lang="es" onGo={() => {}} />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.poi.hospital"));
    });
    expect(screen.queryByText("Central")).toBeNull();
    expect(screen.getByText("Banner")).toBeTruthy();
  });

  it("«Ir» entrega el lugar", async () => {
    const onGo = jest.fn();
    await render(<PlacesCard places={places} fix={fix} headingDeg={0} lang="es" onGo={onGo} />);
    fireEvent.press(screen.getByLabelText(/mapScreen\.places\.goA11y.*Banner/));
    expect(onGo).toHaveBeenCalledWith(expect.objectContaining({ name: "Banner", kind: "hospital" }));
  });

  it("sin posición lo dice y no inventa distancias", async () => {
    await render(<PlacesCard places={places} fix={null} headingDeg={null} lang="es" onGo={() => {}} />);
    expect(screen.getByText("mapScreen.places.needFix")).toBeTruthy();
    expect(screen.queryByText("Banner")).toBeNull();
  });
});

describe("GuideCard", () => {
  it("dice la distancia y la dirección, y avisa al llegar", async () => {
    const target = places[0];
    const r = await render(
      <GuideCard target={target} fix={fix} headingDeg={0} lang="es" onStop={() => {}} onShow={() => {}} />
    );
    expect(screen.getByLabelText(/mapScreen\.guide\.a11y.*Banner.*km/)).toBeTruthy();
    await r.rerender(
      <GuideCard
        target={target}
        fix={{ latitude: target.lat, longitude: target.lon, accuracyM: 5 }}
        headingDeg={0}
        lang="es"
        onStop={() => {}}
        onShow={() => {}}
      />
    );
    expect(screen.getByText("mapScreen.guide.arrivedShort")).toBeTruthy();
  });
});

describe("LegendCard", () => {
  it("constructor 3: las doce clases; constructor 2: las siete y el aviso", async () => {
    const a = await render(<LegendCard builderVersion={3} />);
    expect(screen.getAllByText(/^mapScreen\.poi\./)).toHaveLength(12);
    expect(screen.queryByText("mapScreen.legend.oldPack")).toBeNull();
    a.unmount();
    await render(<LegendCard builderVersion={2} />);
    expect(screen.getAllByText(/^mapScreen\.poi\./)).toHaveLength(7);
    expect(screen.getByText("mapScreen.legend.oldPack")).toBeTruthy();
  });
});
