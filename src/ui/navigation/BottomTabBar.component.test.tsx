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

  it("tocar otra pestaña la abre; tocar la elegida no hace nada", async () => {
    await render(<BottomTabBar active="chat" onSelect={onSelect} />);
    fireEvent.press(await screen.findByTestId("tab-emergency"));
    fireEvent.press(await screen.findByTestId("tab-chat"));
    expect(onSelect.mock.calls).toEqual([["emergency"]]);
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
