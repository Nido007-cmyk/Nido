/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría 2026-12-15 (MA2): el aviso corto del chat y del asistente se
// oye con el lector de pantalla, como el del kit.
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { Toast } from "./Toast";

jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("./theme/ThemeContext", () => ({
  useTheme: () => ({
    colors: { id: "daylight", text: { primary: "#111" }, border: { subtle: "#ccc" } },
    typography: { ui: new Proxy({}, { get: () => ({}) }) },
  }),
}));

describe("Toast (aviso corto)", () => {
  it("anuncia su texto al lector de pantalla", async () => {
    const spy = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    await render(<Toast message="Copied" onHide={() => {}} />);
    expect(spy).toHaveBeenCalledWith("Copied");
    spy.mockRestore();
  });
});
