/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import i18n from "../../i18n";

jest.mock("../../models/settings", () => ({ deviceRegion: () => "VE", deviceDefaultLanguage: () => "es", getHapticsEnabled: async () => true }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const { CountryPicker } = require("./CountryPicker") as typeof import("./CountryPicker");

const countries = [
  { code: "AR", name: "Argentina", label: "Argentina" },
  { code: "MX", name: "México", label: "México" },
  { code: "PE", name: "Perú", label: "Perú" },
  { code: "VE", name: "Venezuela", label: "Venezuela" },
];
const labels = () => screen.getAllByRole("radio").map((r) => r.props.accessibilityState.checked);

describe("elegir país en Emergencia", () => {
  it("arriba van el elegido y el de este teléfono; buscar no mira acentos; elegir devuelve su código", async () => {
    await i18n.changeLanguage("es");
    const choose = jest.fn();
    await render(<CountryPicker visible countries={countries} selected="MX" onChoose={choose} onClose={() => {}} />);
    const names = () => screen.queryAllByText(/^(Argentina|México|Perú|Venezuela)$/).map((n) => n.props.children);
    expect(names()).toEqual(["México", "Venezuela", "Argentina", "Perú"]);
    expect(labels()).toEqual([true, false, false, false]);
    expect(screen.getByText("El de este teléfono")).toBeTruthy();
    const box = screen.getByLabelText("Buscar un país");
    await fireEvent.changeText(box, "peru");
    expect(names()).toEqual(["Perú"]);
    await fireEvent.changeText(box, "narnia");
    expect(screen.getByText("No está en la lista.")).toBeTruthy();
    await fireEvent.changeText(box, "per");
    await fireEvent.press(screen.getByText("Perú"));
    expect(choose).toHaveBeenCalledWith("PE");
  });
});
