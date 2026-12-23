/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// UI común (2026-12-12, aprobada por Aldo el 2026-12-11): el selector de
// tema ofrece «Como el sistema» además del tema claro y el oscuro. Aquí se
// prueba que las tres opciones existen, que la elegida se marca como
// seleccionada y que tocar una guarda esa preferencia.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";

const mockSetTheme = jest.fn(async (_pref: string) => {});
let mockThemePref = "system";

jest.mock("../theme", () => {
  const { daylightTheme, nightGardenTheme } = jest.requireActual("../theme/colors") as typeof import("../theme/colors");
  const { getTypography, FONT_SCALES } = jest.requireActual("../theme/typography") as typeof import("../theme/typography");
  return {
    THEMES: [daylightTheme, nightGardenTheme],
    FONT_SCALES,
    useTheme: () => ({
      themeId: "nightgarden",
      themePref: mockThemePref,
      fontScale: "standard",
      colors: nightGardenTheme,
      typography: getTypography("standard"),
      setTheme: mockSetTheme,
      setFontScale: async () => {},
    }),
  };
});

jest.mock("../../services/haptics", () => ({
  impact: () => {},
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => (k === "themeSelector.systemName" ? "Como el sistema" : k) }),
}));

const { ThemeSelector } = require("./ThemeSelector");

describe("ThemeSelector · Como el sistema", () => {
  beforeEach(() => {
    mockSetTheme.mockClear();
    mockThemePref = "system";
  });

  it("ofrece las tres opciones y marca la preferencia guardada", async () => {
    await render(<ThemeSelector compact />);
    const system = await screen.findByLabelText("Como el sistema");
    expect(system.props.accessibilityState).toMatchObject({ selected: true });
    expect((await screen.findByLabelText("themeSelector.themeName.daylight")).props.accessibilityState).toMatchObject({ selected: false });
    expect((await screen.findByLabelText("themeSelector.themeName.nightgarden")).props.accessibilityState).toMatchObject({ selected: false });
  });

  it("tocar una opción guarda esa preferencia", async () => {
    mockThemePref = "daylight";
    await render(<ThemeSelector compact />);
    await fireEvent.press(await screen.findByLabelText("Como el sistema"));
    expect(mockSetTheme).toHaveBeenCalledWith("system");
    await fireEvent.press(await screen.findByLabelText("themeSelector.themeName.nightgarden"));
    expect(mockSetTheme).toHaveBeenCalledWith("nightgarden");
  });
});
