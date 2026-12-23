/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría de UI 2026-12-15 (familia del fallo de Contactos): con una
// respuesta valorada («Útil»), reportada («Reportada»), sonando («Parar»)
// y con razonamiento, los botones del pie medían más que la respuesta en
// un teléfono de 360 dp y «Copiar» quedaba fuera de la pantalla (56 px de
// más medidos con la tipografía de la app). El pie ahora baja de línea.
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";

jest.mock("../../services/haptics", () => ({ impact: () => {}, ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("../../diagnostics/crashReport", () => ({ interruptionCause: () => "unknown" }));
jest.mock("./chatScreenModel", () => ({ crashReportOnce: async () => null }));
jest.mock("../components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("../components/calm/NidoMascot", () => ({ NidoMascot: () => null }));
jest.mock("../components/MarkdownMessage", () => ({ MarkdownMessage: () => null }));

const { renderChatMessage } = require("./ChatMessageRow");
const { getStyles } = require("../ChatScreen.styles");
const { daylightTheme } = require("../theme/colors");
const { getTypography } = require("../theme/typography");

const noop = () => {};

function ctx(over: Record<string, unknown> = {}) {
  return {
    processing: null,
    generating: false,
    shownReasoning: new Set(["a"]),
    reuseMessage: noop,
    styles: getStyles(daylightTheme, getTypography("large")),
    colors: daylightTheme,
    toggleReasoning: noop,
    t: (k: string) => k,
    dangerTextColor: "#f00",
    setGuideReaderChunkId: noop,
    warningTextColor: "#fa0",
    retryLastMessage: noop,
    rateMessage: noop,
    reportMessage: noop,
    toggleListen: noop,
    speakingId: "a",
    handsFreeActive: false,
    copyMessage: noop,
    copiedMessageId: "a",
    ...over,
  };
}

/** El contenedor host más cercano que tiene dentro a los dos botones. */
function commonRow(a: any, b: any) {
  const up = new Set<any>();
  for (let n = a; n; n = n.parent) up.add(n);
  for (let n = b; n; n = n.parent) {
    if (up.has(n) && typeof n.type === "string") return n;
  }
  return null;
}

describe("Pie de la respuesta: nunca se sale de la pantalla", () => {
  it("con todos los botones con texto a la vez, la fila envuelve", async () => {
    const item = { id: "a", role: "assistant", text: "<think>x</think>Respuesta.", feedback: "up", reported: true };
    await render(<>{renderChatMessage(item, ctx())}</>);
    const rate = screen.getByLabelText("chatScreen.rateUp");
    const copy = screen.getByLabelText("chatScreen.copyResponse");
    expect(screen.getByText("chatScreen.reportAnswerDone")).toBeTruthy();
    expect(screen.getByText("chatScreen.stopListening")).toBeTruthy();
    const row = commonRow(rate, copy);
    expect(row).not.toBeNull();
    const style = StyleSheet.flatten(row.props.style);
    expect(style.flexDirection).toBe("row");
    expect(style.flexWrap).toBe("wrap");
  });

  it("cada acción: 48 de zona táctil, su nombre siempre y el texto solo con algo que decir", async () => {
    const item = { id: "a", role: "assistant", text: "<think>x</think>Respuesta." };
    await render(<>{renderChatMessage(item, ctx({ shownReasoning: new Set(), speakingId: null, copiedMessageId: null }))}</>);
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.props.accessibilityLabel)).toEqual([
      "chatScreen.listenA11y",
      "chatScreen.copyResponse",
      "chatScreen.rateUp",
      "chatScreen.rateDown",
      "chatScreen.showReasoning",
      "chatScreen.reportAnswer",
    ]);
    for (const b of buttons) {
      const { minHeight, minWidth } = StyleSheet.flatten(b.props.style) as { minHeight: number; minWidth: number };
      const slop = typeof b.props.hitSlop === "number" ? b.props.hitSlop : b.props.hitSlop.top;
      expect(Math.min(minHeight, minWidth) + 2 * slop).toBeGreaterThanOrEqual(48);
    }
    expect(screen.getByLabelText("chatScreen.showReasoning").props.accessibilityState).toEqual({ expanded: false });
    // Una bandera sola no dice qué hace: «Reportar» lleva siempre su palabra.
    expect(screen.queryAllByText(/^chatScreen\./).map((n) => n.props.children)).toEqual(["chatScreen.reportAnswer"]);
  });

  it("V-3: con el modo conversación vivo, «Escuchar» queda deshabilitado", async () => {
    const item = { id: "a", role: "assistant", text: "Respuesta." };
    await render(<>{renderChatMessage(item, ctx({ handsFreeActive: true }))}</>);
    const listen = screen.getByTestId("chat-listen");
    expect(listen.props.accessibilityState?.disabled).toBe(true);
    expect(StyleSheet.flatten(listen.props.style)?.opacity).toBe(0.5);
  });
});
