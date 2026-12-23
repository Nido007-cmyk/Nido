/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// UI común (2026-12-12): la barra inferior hecha con el kit. Cinco
// pestañas con su papel de pestaña, la elegida marcada para el lector de
// pantalla, cada una de 48 dp o más, y tocar otra la abre.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { StyleSheet } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

jest.mock("../theme/ThemeContext", () => ({
  useTheme: () => ({ themeId: "daylight", fontScale: "standard" }),
}));
jest.mock("../components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("../../services/haptics", () => ({
  impact: () => {},
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
}));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const { BottomTabBar } = require("./BottomTabBar");

describe("BottomTabBar con el kit", () => {
  const onSelect = jest.fn();
  beforeEach(() => {
    onSelect.mockClear();
  });

  it("cinco pestañas, la elegida marcada y de 48 dp o más", async () => {
    await render(<BottomTabBar active="library" onSelect={onSelect} />);
    const tabs = await screen.findAllByRole("tab");
    expect(tabs).toHaveLength(5);
    const lib = await screen.findByTestId("tab-library");
    expect(lib.props.accessibilityState).toMatchObject({ selected: true });
    expect((await screen.findByTestId("tab-chat")).props.accessibilityState).toMatchObject({ selected: false });
    for (const t of tabs) {
      const st = StyleSheet.flatten(t.props.style) ?? {};
      expect(Number(st.minHeight ?? st.height ?? 0)).toBeGreaterThanOrEqual(48);
    }
  });

  it("la pastilla y la marca existen aunque no se vean: si no, al elegir la pestaña salían cuadradas", async () => {
    await render(<BottomTabBar active="chat" onSelect={onSelect} />);
    const round: any[] = [];
    const walk = (n: any) => {
      if (typeof n === "string") return;
      const st: any = StyleSheet.flatten(n.props.style) ?? {};
      if (st.borderRadius || st.borderBottomLeftRadius) round.push(n);
      n.children.forEach(walk);
    };
    screen.getByTestId("tab-library").children.forEach(walk);
    expect(round).toHaveLength(2);
    for (const v of round) expect(v.props.collapsable).toBe(false);
  });

  it("tocar otra pestaña la abre; tocar la elegida no hace nada", async () => {
    await render(<BottomTabBar active="chat" onSelect={onSelect} />);
    fireEvent.press(await screen.findByTestId("tab-emergency"));
    fireEvent.press(await screen.findByTestId("tab-chat"));
    expect(onSelect.mock.calls).toEqual([["emergency"]]);
  });
});

// Tablet emulada, 2026-12-22: bajo la barra se veía una tira del color de la
// página, donde Android pinta la raya de los gestos.
describe("BottomTabBar · llega hasta el borde de abajo", () => {
  it("pinta la franja de los gestos con su mismo color; sin franja, nada", async () => {
    const bar = <BottomTabBar active="chat" onSelect={() => {}} />;
    const { rerender } = await render(
      <SafeAreaInsetsContext.Provider value={{ top: 24, bottom: 48, left: 0, right: 0 }}>{bar}</SafeAreaInsetsContext.Provider>,
    );
    const under = StyleSheet.flatten(screen.getByTestId("tab-bar-under", { includeHiddenElements: true }).props.style);
    const own = StyleSheet.flatten(screen.getByTestId("tab-bar").props.style);
    expect(under).toMatchObject({ position: "absolute", top: "100%", height: 48, backgroundColor: own.backgroundColor });
    await rerender(bar);
    expect(screen.queryByTestId("tab-bar-under", { includeHiddenElements: true })).toBeNull();
  });
});

// Auditoría de UI 2026-12-15 (familia del fallo de Contactos): con la letra
// grande, «Emergencia» se cortaba en «Emergen…» en 360 dp. La etiqueta se
// reduce lo que haga falta para caber entera; tabBarLabels.test.ts vigila
// que las etiquetas sigan siendo lo bastante cortas para no bajar de 12.
describe("BottomTabBar · la etiqueta cabe entera", () => {
  it("cada etiqueta puede reducirse hasta caber en su pestaña", async () => {
    await render(<BottomTabBar active="chat" onSelect={() => {}} />);
    for (const key of ["tabs.chat", "tabs.emergency", "tabs.library", "tabs.nido", "tabs.settings"]) {
      const label = screen.getByText(key);
      expect(label.props.numberOfLines).toBe(1);
      expect(label.props.adjustsFontSizeToFit).toBe(true);
      expect(label.props.minimumFontScale).toBeLessThanOrEqual(0.6);
    }
  });
});
