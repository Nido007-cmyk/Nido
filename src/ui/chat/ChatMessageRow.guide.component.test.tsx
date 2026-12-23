/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Tablet emulada, 2026-12-23: al reabrir el chat, una guía de primeros auxilios salía
// toda seguida, sin sus títulos. De la guía solo se guarda de dónde es cada frase, y con eso basta.
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react-native";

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
});
