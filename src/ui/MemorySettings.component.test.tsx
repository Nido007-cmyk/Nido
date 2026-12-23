/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// L-33 (lote de la casa), hermana cobrada en el acto 0: las
// píldoras de esta tarjeta (turnos antes de resumir y tope de
// sesiones guardadas) tenían la misma forma que las de
// PersonalitySettings — selección solo visual, sin
// accessibilityState — y entran en la misma cura.
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react-native";

jest.mock("./theme", () => {
  const { daylightTheme } = require("./theme/colors");
  const { getTypography } = require("./theme/typography");
  return {
    useTheme: () => ({
      themeId: "daylight",
      fontScale: "standard",
      colors: daylightTheme,
      typography: getTypography("standard"),
      setTheme: async () => {},
      setFontScale: async () => {},
    }),
  };
});

const stableT = (key: string) => key;
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: stableT, i18n: { language: "es" } }),
}));

jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null }));

jest.mock("../services/chatHistory", () => ({
  clearAllHistory: async () => {},
}));

jest.mock("../models/settings", () => ({
  getMemorySettings: async () => ({
    autoSummarize: true,
    historyTurnThreshold: 8,
    maxSavedSessions: 25,
    autoGenerateTitles: true,
  }),
  setMemorySettings: async () => {},
}));

const { MemorySettings } = require("./MemorySettings");

const pressableOf = (node: any): any => {
  let cur = node;
  while (cur && cur.props?.accessibilityRole !== "button") cur = cur.parent;
  return cur;
};
const selectedOf = (text: string): boolean | undefined =>
  pressableOf(screen.getByText(text))?.props?.accessibilityState?.selected;

describe("MemorySettings: lo seleccionado se anuncia (L-33)", () => {
  it("la píldora de turnos guardada se anuncia seleccionada, y las demás no", async () => {
    await render(<MemorySettings />);
    await screen.findByText("8");
    expect(selectedOf("8")).toBe(true);
    expect(selectedOf("6")).toBe(false);
  });

  it("la píldora de sesiones guardada se anuncia seleccionada, y las demás no", async () => {
    await render(<MemorySettings />);
    await screen.findByText("25");
    expect(selectedOf("25")).toBe(true);
    expect(selectedOf("50")).toBe(false);
  });
});
