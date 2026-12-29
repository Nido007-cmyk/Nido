/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** NIDO a mano: el widget y el asistente, sin inventar un estado que Android no da. */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import React from "react";

const mockIs = jest.fn<() => boolean | null>();
const mockCan = jest.fn<() => boolean>();
const mockPin = jest.fn<() => Promise<void>>();
const mockChoose = jest.fn<() => Promise<void>>();
jest.mock("../services/launchActions", () => ({ isPhoneAssistant: () => mockIs(), canPinWidget: () => mockCan(), pinWidget: () => mockPin(), chooseAssistant: () => mockChoose() }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: "es" } }) }));
jest.mock("./theme/ThemeContext", () => {
  const { daylightTheme } = jest.requireActual("./theme/colors") as typeof import("./theme/colors");
  return { useTheme: () => ({ themeId: "daylight", fontScale: "standard", colors: daylightTheme }) };
});

import { HandyCard } from "./HandyCard";

beforeEach(() => {
  mockIs.mockReturnValue(false);
  mockCan.mockReturnValue(true);
  mockPin.mockResolvedValue(undefined);
  mockChoose.mockResolvedValue(undefined);
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

describe("HandyCard", () => {
  it("ofrece el widget y el asistente", async () => {
    await render(<HandyCard />);
    await act(async () => void fireEvent.press(screen.getByTestId("handy-widget")));
    await act(async () => void fireEvent.press(screen.getByTestId("handy-assistant")));
    expect(mockPin).toHaveBeenCalledTimes(1);
    expect(mockChoose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("handy-trouble")).toBeNull();
    expect(screen.queryByText("handy.assistant.yes")).toBeNull();
  });

  it("si ya es el asistente, lo dice; si no se sabe, no dice nada", async () => {
    mockIs.mockReturnValue(true);
    const { unmount } = await render(<HandyCard />);
    expect(screen.getByText("handy.assistant.yes")).toBeTruthy();
    await unmount();
    mockIs.mockReturnValue(null);
    await render(<HandyCard />);
    expect(screen.queryByText("handy.assistant.yes")).toBeNull();
  });

  it("si la pantalla de inicio no acepta widgets ofrecidos, explica cómo ponerlo", async () => {
    mockCan.mockReturnValue(false);
    await render(<HandyCard />);
    expect(screen.getByText("handy.widget.byHand")).toBeTruthy();
  });

  it("si Android no abre su pantalla, se dice", async () => {
    mockChoose.mockRejectedValue(new Error("NO_SCREEN"));
    await render(<HandyCard />);
    await act(async () => void fireEvent.press(screen.getByTestId("handy-assistant")));
    await waitFor(() => expect(screen.getByText("handy.assistant.failed")).toBeTruthy());
  });
});
