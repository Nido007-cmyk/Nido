/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Con la letra al doble, los nombres de los idiomas salían cortados en su tercio (teléfono emulado, 2026-12-30). */
import { jest, describe, it, expect } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";

const mockSet = jest.fn();
jest.mock("../../i18n/LanguageContext", () => ({
  LANGUAGES: [{ id: "en", label: "English", icon: "E" }, { id: "es", label: "Español", icon: "S" }, { id: "pt", label: "Português", icon: "P" }],
  useLanguage: () => ({ languageId: "es", setLanguage: mockSet }),
}));

import "../../i18n";
import { LanguageSelector } from "./LanguageSelector";

describe("LanguageSelector", () => {
  it.each([{ fontScale: 1, flex: 1 }, { fontScale: 2, flex: undefined }])("letra x$fontScale", async ({ fontScale, flex }) => {
    const before = Dimensions.get("window");
    Dimensions.set({ window: { width: 411, height: 869, scale: 2.625, fontScale } });
    try {
      await render(<LanguageSelector compact />);
      const [first] = screen.getAllByRole("button");
      expect(StyleSheet.flatten(first!.props.style).flex).toBe(flex);
      await fireEvent.press(screen.getByText("Português"));
      expect(mockSet).toHaveBeenLastCalledWith("pt");
    } finally {
      Dimensions.set({ window: before });
    }
  });
});
