/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Fondo de la ventana de Android (expo-system-ui, añadida con el visto
// bueno de Aldo el 2026-12-12): el ThemeProvider le da el fondo de página
// del tema que se pinta, y con «Como el sistema» lo cambia cuando el
// teléfono pasa de claro a oscuro.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, act } from "@testing-library/react-native";
import * as RN from "react-native";

let mockScheme: "light" | "dark" = "light";
jest.spyOn(RN, "useColorScheme").mockImplementation(() => mockScheme);

jest.mock("../../models/settings", () => {
  const actual = jest.requireActual("../../models/settings") as typeof import("../../models/settings");
  return {
    ...actual,
    getThemePref: async () => "system",
    getFontScale: async () => "standard",
    setThemePref: async () => {},
    setFontScale: async () => {},
  };
});

jest.mock("../../services/haptics", () => ({
  impact: () => {},
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
}));

const SystemUI = require("expo-system-ui") as { setBackgroundColorAsync: jest.Mock };
const { resetWindowBackgroundForTests } = require("../../services/systemUi");
const { ThemeProvider } = require("./ThemeContext");
const { daylightTheme, nightGardenTheme } = require("./colors");

describe("ThemeProvider · fondo de la ventana", () => {
  beforeEach(() => {
    SystemUI.setBackgroundColorAsync.mockClear();
    resetWindowBackgroundForTests();
    mockScheme = "light";
  });

  it("pinta la ventana con el fondo de página del tema claro", async () => {
    await render(<ThemeProvider><RN.View /></ThemeProvider>);
    expect(SystemUI.setBackgroundColorAsync).toHaveBeenLastCalledWith(daylightTheme.bg.black);
  });

  it("con «Como el sistema» sigue al teléfono cuando pasa a oscuro", async () => {
    const view = await render(<ThemeProvider><RN.View /></ThemeProvider>);
    mockScheme = "dark";
    await act(async () => {
      view.rerender(<ThemeProvider><RN.View /></ThemeProvider>);
    });
    expect(SystemUI.setBackgroundColorAsync).toHaveBeenLastCalledWith(nightGardenTheme.bg.black);
  });
});
