/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** El «+» de la caja: cada opción hace lo suyo, y se ve qué está encendido. */
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";

jest.mock("../../services/haptics", () => ({ impact: jest.fn(), ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock("../theme/ThemeContext", () => {
  const { daylightTheme } = jest.requireActual("../theme/colors") as typeof import("../theme/colors");
  return { useTheme: () => ({ themeId: "daylight", fontScale: "standard", colors: daylightTheme }) };
});

import { getStyles } from "../ChatScreen.styles";
import { daylightTheme } from "../theme/colors";
import { getTypography } from "../theme/typography";
import { ComposerMenu } from "./ComposerMenu";

const styles = getStyles(daylightTheme, getTypography("standard"));
const setup = async (over: Partial<React.ComponentProps<typeof ComposerMenu>> = {}) => {
  const props = { busy: false, canPhoto: true, tone: "Directo", research: false, onPhoto: jest.fn(), onPaper: jest.fn(), onResearch: jest.fn(), onTone: jest.fn(), styles, ...over };
  await render(<ComposerMenu {...props} />);
  return props;
};

describe("más opciones", () => {
  it("la foto cierra el menú y abre el selector", async () => {
    const p = await setup();
    expect(screen.queryByTestId("composer-menu")).toBeNull();
    await fireEvent.press(screen.getByTestId("composer-more"));
    await fireEvent.press(screen.getByTestId("chat-add-photo"));
    expect(p.onPhoto).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("composer-menu")).toBeNull();
  });

  it("explicar un papel cierra el menú y abre su pantalla, aunque no haya modelo", async () => {
    const p = await setup({ canPhoto: false });
    await fireEvent.press(screen.getByTestId("composer-more"));
    await fireEvent.press(screen.getByTestId("composer-paper"));
    expect(p.onPaper).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("composer-menu")).toBeNull();
  });

  it("investigar es un interruptor y dice cómo está; el tono enseña el que hay", async () => {
    const p = await setup({ research: true });
    await fireEvent.press(screen.getByTestId("composer-more"));
    expect(screen.getByTestId("composer-research").props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByTestId("composer-research"));
    expect(p.onResearch).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Directo")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("composer-tone"));
    expect(p.onTone).toHaveBeenCalledTimes(1);
  });

  it("mientras contesta o dicta no se abre; sin modelo no hay fotos", async () => {
    await setup({ busy: true });
    await fireEvent.press(screen.getByTestId("composer-more"));
    expect(screen.queryByTestId("composer-menu")).toBeNull();
    await screen.unmount();
    const p = await setup({ canPhoto: false });
    await fireEvent.press(screen.getByTestId("composer-more"));
    await fireEvent.press(screen.getByTestId("chat-add-photo"));
    expect(p.onPhoto).not.toHaveBeenCalled();
  });
});
