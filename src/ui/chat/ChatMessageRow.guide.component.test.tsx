/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Tablet emulada, 2026-12-23: al reabrir el chat, una guía de primeros auxilios salía
// toda seguida, sin sus títulos. De la guía solo se guarda de dónde es cada frase, y con eso basta.
import { jest, describe, it, expect } from "@jest/globals";
import { at } from "../../testing/at";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("../../services/haptics", () => ({ impact: () => {}, ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("../../diagnostics/crashReport", () => ({ interruptionCause: () => "unknown" }));
jest.mock("./chatScreenModel", () => ({ crashReportOnce: async () => null }));
jest.mock("../components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("../components/calm/NidoMascot", () => ({ NidoMascot: () => null }));
jest.mock("../components/MarkdownMessage", () => {
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return { MarkdownMessage: ({ content }: { content: string }) => <Text testID="md">{content}</Text> };
});

const { renderChatMessage } = require("./ChatMessageRow");
const { getStyles } = require("../ChatScreen.styles");
const { daylightTheme } = require("../theme/colors");
const { getTypography } = require("../theme/typography");

const ctx = {
  processing: null,
  generating: false,
  shownReasoning: new Set(),
  styles: getStyles(daylightTheme, getTypography("standard")),
  colors: daylightTheme,
  t: (k: string) => k,
};
const text = "Guía «Quemaduras», tal como está escrita:\n\nQué NO hacer\n- No revientes las ampollas.";

describe("una guía, al reabrir el chat", () => {
  it("conserva sus títulos", async () => {
    const provenance = [{ text: "No revientes las ampollas.", origin: { kind: "guide" } }];
    await render(<>{renderChatMessage({ id: "a", role: "assistant", text, provenance }, ctx)}</>);
    expect(screen.getByTestId("md").props.children).toContain("### Qué NO hacer\n");
  });

  it("y una respuesta que no es una guía se queda como está", async () => {
    const provenance = [{ text: "No revientes las ampollas.", origin: { kind: "model", reason: "no-sources" } }];
    await render(<>{renderChatMessage({ id: "a", role: "assistant", text, provenance }, ctx)}</>);
    expect(screen.getByTestId("md").props.children).toBe(text);
  });

  it("lo que se ofrece por significado abre su guía, y siempre está Emergencia", async () => {
    const open = jest.fn();
    const emergency = jest.fn();
    const offeredGuides = [{ key: "esencial-dolor-de-pecho-infarto", title: "Dolor de pecho", chunkId: "pack:x:1" }];
    await render(<>{renderChatMessage({ id: "a", role: "assistant", text, offeredGuides }, { ...ctx, setGuideReaderChunkId: open, openEmergency: emergency })}</>);
    await fireEvent.press(screen.getByTestId("offered-esencial-dolor-de-pecho-infarto"));
    expect(open).toHaveBeenCalledWith("pack:x:1");
    await fireEvent.press(screen.getByTestId("offered-emergency"));
    expect(emergency).toHaveBeenCalled();
    expect(screen.getByText("chatScreen.offered.emergency")).toBeTruthy();
  });

  it("con una guía larga, las que se ofrecen van delante del texto", async () => {
    const offeredGuides = [{ key: "esencial-atragantamiento", title: "Atragantamiento", chunkId: "pack:x:2" }];
    await render(<>{renderChatMessage({ id: "a", role: "assistant", text, guideChunkId: "pack:x:9", offeredGuides }, { ...ctx, setGuideReaderChunkId: jest.fn(), openEmergency: jest.fn() })}</>);
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.split("chat-offered-guides")).toHaveLength(2);
    expect(at(tree, "chat-offered-guides")).toBeLessThan(at(tree, "chatScreen.openFullGuide"));
  });

  // Simulador, 2026-12-30: con el texto fijo de salud quedaban debajo, fuera de la pantalla.
  it("también con cualquier otro texto van delante", async () => {
    const offeredGuides = [{ key: "esencial-dolor-de-pecho-infarto", title: "Dolor de pecho", chunkId: "pack:x:1" }];
    await render(<>{renderChatMessage({ id: "a", role: "assistant", text, offeredGuides }, { ...ctx, setGuideReaderChunkId: jest.fn(), openEmergency: jest.fn() })}</>);
    const tree = JSON.stringify(screen.toJSON());
    expect(at(tree, "chat-offered-guides")).toBeLessThan(at(tree, '"md"'));
  });
});
