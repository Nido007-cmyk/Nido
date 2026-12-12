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
