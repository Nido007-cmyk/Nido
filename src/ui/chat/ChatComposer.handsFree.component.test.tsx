/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Modo conversación (manos libres): el chip que lo abre, el aviso de lo que
// está haciendo NIDO y el botón Terminar, cableados de verdad.
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("../../services/haptics", () => ({ impact: () => {}, ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("../components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("../VoiceInputButton", () => ({ VoiceInputButton: () => null }));
jest.mock("../../routing/emergencyGate", () => ({ isEmergencyText: () => false }));

const { renderChatComposer } = require("./ChatComposer");
const { getStyles } = require("../ChatScreen.styles");
const { daylightTheme } = require("../theme/colors");
const { getTypography } = require("../theme/typography");

const noop = () => {};
const asyncNoop = async () => {};

function ctx(over: Record<string, unknown> = {}) {
  return {
    styles: getStyles(daylightTheme, getTypography("large")),
    colors: daylightTheme,
    gutter: 16,
    lineRoom: 380,
    pendingPhoto: null,
    t: (k: string) => k,
    dropPhoto: noop,
    staged: null,
    runStaged: noop,
    ready: true,
    generating: false,
    recordChipDrop: noop,
    setStaged: noop,
    cycleTone: asyncNoop,
    personalityId: "succinct",
    deepResearchEnabled: false,
    toggleDeepResearch: asyncNoop,
    pickPhoto: asyncNoop,
    openPaper: noop,
    dictating: false,
    voiceInputEnabled: true,
    voiceAvailable: true,
    setDictating: noop,
    inputValueRef: { current: "" },
    updateInput: noop,
    inputRef: { current: null },
    input: "",
    handleSend: noop,
    stopGeneration: asyncNoop,
    stopping: false,
    i18n: { language: "es", resolvedLanguage: "es" },
    handleEmergencySend: asyncNoop,
    handsFreeState: "idle",
    startHandsFree: noop,
    endHandsFree: noop,
    ...over,
  };
}

describe("Modo conversación en la barra del chat", () => {
  it("con la caja vacía, el botón redondo abre la conversación", async () => {
    const start = jest.fn();
    await render(<>{renderChatComposer(ctx({ startHandsFree: start }))}</>);
    expect(screen.queryByTestId("hands-free-banner")).toBeNull();
    fireEvent.press(screen.getByLabelText("chatScreen.handsFree.chipA11y"));
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("sin dictado activado, ese sitio es el de enviar", async () => {
    await render(<>{renderChatComposer(ctx({ voiceInputEnabled: false }))}</>);
    expect(screen.queryByTestId("hands-free-start")).toBeNull();
    expect(screen.getByLabelText("chatScreen.sendMessage")).toBeTruthy();
  });

  it("con algo escrito o una foto puesta, se envía; no se abre la conversación", async () => {
    for (const over of [{ input: "hola" }, { pendingPhoto: { uri: "file:///f.jpg", name: "f.jpg" } }]) {
      const { unmount } = await render(<>{renderChatComposer(ctx(over))}</>);
      expect(screen.queryByTestId("hands-free-start")).toBeNull();
      expect(screen.getByLabelText("chatScreen.sendMessage")).toBeTruthy();
      await unmount();
    }
  });

  it("mientras contesta, ese sitio es el de parar", async () => {
    await render(<>{renderChatComposer(ctx({ generating: true }))}</>);
    expect(screen.queryByTestId("hands-free-start")).toBeNull();
    expect(screen.getByLabelText("chatScreen.stopGeneration")).toBeTruthy();
  });

  it("V-9: sin entrada de voz disponible en el teléfono, no hay chip", async () => {
    await render(<>{renderChatComposer(ctx({ voiceAvailable: false }))}</>);
    expect(screen.queryByTestId("hands-free-start")).toBeNull();
  });

  it.each([
    [{ dictating: true }],
    [{ ready: false }],
  ])("con %o no abre nada", async (over) => {
    const start = jest.fn();
    await render(<>{renderChatComposer(ctx({ startHandsFree: start, ...over }))}</>);
    fireEvent.press(screen.getByTestId("hands-free-start"));
    expect(start).not.toHaveBeenCalled();
  });

  it.each(["listening", "thinking", "speaking"])("abierto (%s): dice qué hace, cómo cerrarlo, y Terminar lo cierra", async (state) => {
    const end = jest.fn();
    await render(<>{renderChatComposer(ctx({ handsFreeState: state, endHandsFree: end }))}</>);
    expect(screen.getByText(`chatScreen.handsFree.${state}`)).toBeTruthy();
    expect(screen.getByText("chatScreen.handsFree.hint")).toBeTruthy();
    // I-10: ni el estado ni la pista llevan numberOfLines: con la
    // letra grande del sistema se envolvían y salían cortados con
    // puntos suspensivos, y la pista dice cómo cerrar el modo.
    expect(screen.getByText(`chatScreen.handsFree.${state}`).props.numberOfLines).toBeUndefined();
    expect(screen.getByText("chatScreen.handsFree.hint").props.numberOfLines).toBeUndefined();
    expect(screen.queryByTestId("hands-free-start")).toBeNull();
    fireEvent.press(screen.getByLabelText("chatScreen.handsFree.endA11y"));
    expect(end).toHaveBeenCalledTimes(1);
  });
});
