/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Salir con «Atrás», que anochezca y volver: el tema de NIDO sigue al del teléfono.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { Appearance, AppState, Text } from "react-native";
import { act, render, screen } from "@testing-library/react-native";

// El de React Native lee lo guardado cada vez que se pinta; el de las pruebas siempre dice «light».
jest.mock("react-native/Libraries/Utilities/useColorScheme", () => ({
  __esModule: true,
  default: () => jest.requireActual<typeof import("react-native")>("react-native").Appearance.getColorScheme(),
}));

import { useSystemScheme } from "./useSystemScheme";

type Listener = (state: string) => void;
const listeners: Record<string, Listener[]> = {};
let phone: "light" | "dark";
let read: "light" | "dark";

function Probe() {
  return <Text testID="scheme">{String(useSystemScheme())}</Text>;
}

beforeEach(() => {
  for (const k of Object.keys(listeners)) delete listeners[k];
  phone = read = "light";
  jest.spyOn(AppState, "addEventListener").mockImplementation(((type: string, fn: Listener) => {
    (listeners[type] ??= []).push(fn);
    return { remove: () => (listeners[type] = listeners[type].filter((f) => f !== fn)) };
  }) as never);
  // Lo que hace React Native: guarda lo leído, y solo «unspecified» lo vuelve a leer.
  jest.spyOn(Appearance, "getColorScheme").mockImplementation(() => read);
  jest.spyOn(Appearance, "setColorScheme").mockReset().mockImplementation(((s: string) => {
    if (s === "unspecified") read = phone;
  }) as never);
});

describe("useSystemScheme", () => {
  it("al volver al frente lee otra vez el tema del teléfono", async () => {
    await render(<Probe />);
    expect(screen.getByTestId("scheme").props.children).toBe("light");
    phone = "dark";
    await act(async () => listeners.change.forEach((f) => f("background")));
    expect(screen.getByTestId("scheme").props.children).toBe("light");
    await act(async () => listeners.change.forEach((f) => f("active")));
    expect(screen.getByTestId("scheme").props.children).toBe("dark");
  });

  it("y al cerrar los ajustes rápidos, también", async () => {
    await render(<Probe />);
    phone = "dark";
    await act(async () => listeners.focus.forEach((f) => f("active")));
    expect(screen.getByTestId("scheme").props.children).toBe("dark");
  });

  it("solo sigue al teléfono: nunca fuerza un tema, y suelta sus avisos al irse", async () => {
    const { unmount } = await render(<Probe />);
    await act(async () => listeners.change.forEach((f) => f("active")));
    expect(jest.mocked(Appearance.setColorScheme).mock.calls).toEqual([["unspecified"]]);
    await unmount();
    expect(listeners.change).toHaveLength(0);
    expect(listeners.focus).toHaveLength(0);
  });
});
