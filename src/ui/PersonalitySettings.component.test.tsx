/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// L-33 (lote de la casa): lo seleccionado se dice. Las filas de
// personalidad y las píldoras de tokens de esta tarjeta eran
// selección solo visual (color y punto): TalkBack no podía
// saber cuál estaba elegida. La cura anuncia
// accessibilityState.selected en las dos familias; esta
// batería lo cobra, y cobra también que el anuncio sigue a
// la selección cuando cambia.
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";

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

jest.mock("./components/PrivateTextInput", () => {
  const { TextInput } = require("react-native");
  return { PrivateTextInput: TextInput };
});

jest.mock("../models/settings", () => ({
  getPersonalityId: async () => "detailed",
  setPersonalityId: async () => {},
  getCustomSystemPrompt: async () => "",
  setCustomSystemPrompt: async () => {},
  getMaxTokens: async () => 1024,
  setMaxTokens: async () => {},
  getDeepResearchMode: async () => false,
  setDeepResearchMode: async () => {},
  getAdaptiveRoutingEnabled: async () => false,
  setAdaptiveRoutingEnabled: async () => {},
  getChatCreativity: async () => "creative",
  setChatCreativity: (...a: unknown[]) => mockSetCreativity(...a),
  MAX_CUSTOM_SYSTEM_PROMPT_CHARS: 2000,
}));
const mockSetCreativity = jest.fn(async (..._a: unknown[]) => {});

const { PersonalitySettings } = require("./PersonalitySettings");

// El Pressable anfitrión de un texto: se sube por los padres
// hasta el nodo con papel de botón.
const pressableOf = (node: any): any => {
  let cur = node;
  while (cur && cur.props?.accessibilityRole !== "button") cur = cur.parent;
  return cur;
};
const selectedOf = (text: string | RegExp): boolean | undefined =>
  pressableOf(screen.getByText(text))?.props?.accessibilityState?.selected;
// Las etiquetas de personalidad se componen «icono + texto»:
// se buscan por su clave con regex, no por igualdad exacta.
const labelOf = (id: string) => new RegExp(`personalities\\.${id}\\.label`);

describe("PersonalitySettings: lo seleccionado se anuncia (L-33)", () => {
  it("la fila de la personalidad guardada se anuncia seleccionada, y las demás no", async () => {
    await render(<PersonalitySettings />);
    await screen.findByText(labelOf("detailed"));
    expect(selectedOf(labelOf("detailed"))).toBe(true);
    expect(selectedOf(labelOf("succinct"))).toBe(false);
    expect(selectedOf(labelOf("summary"))).toBe(false);
  });

  it("la píldora del tope de tokens guardado se anuncia seleccionada, y las demás no", async () => {
    await render(<PersonalitySettings />);
    await screen.findByText("1024");
    expect(selectedOf("1024")).toBe(true);
    expect(selectedOf("512")).toBe(false);
    expect(selectedOf("256")).toBe(false);
  });

  it("al tocar otra personalidad, el anuncio sigue a la selección", async () => {
    await render(<PersonalitySettings />);
    await screen.findByText(labelOf("detailed"));
    expect(selectedOf(labelOf("detailed"))).toBe(true);
    // El Pressable de la casa también responde por la cadena
    // de responder en esta versión de RN: userEvent la cruza.
    await userEvent.press(pressableOf(screen.getByText(labelOf("succinct"))));
    expect(selectedOf(labelOf("succinct"))).toBe(true);
    expect(selectedOf(labelOf("detailed"))).toBe(false);
  });
});

describe("PersonalitySettings: creatividad de la charla (idea de BOAR #169)", () => {
  it("la guardada se anuncia elegida, y al tocar otra se guarda y la sigue", async () => {
    await render(<PersonalitySettings />);
    await screen.findByText("personalitySettings.creativityTitle");
    await screen.findByText("personalitySettings.creativity.creative");
    expect(selectedOf("personalitySettings.creativity.creative")).toBe(true);
    expect(selectedOf("personalitySettings.creativity.balanced")).toBe(false);
    await userEvent.press(pressableOf(screen.getByText("personalitySettings.creativity.precise")));
    expect(mockSetCreativity).toHaveBeenCalledWith("precise");
    expect(selectedOf("personalitySettings.creativity.precise")).toBe(true);
    expect(screen.getByText("personalitySettings.creativityNote")).toBeTruthy();
  });
});
