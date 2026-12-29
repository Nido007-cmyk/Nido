/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Lo que llega de otra app: se pregunta qué hacer, y nada pasa hasta elegir. */
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string, v?: Record<string, unknown>) => (v ? `${k} ${Object.values(v).join("|")}` : k), i18n: { language: "es" } }),
}));
jest.mock("../theme/ThemeContext", () => {
  const { daylightTheme } = jest.requireActual("../theme/colors") as typeof import("../theme/colors");
  return { useTheme: () => ({ themeId: "daylight", fontScale: "standard", colors: daylightTheme }) };
});

import type { SharedFile } from "../../services/launchActions";
import { IncomingSheet, type Incoming } from "./IncomingSheet";

const photo: SharedFile = { uri: "file:///a.jpg", name: "a.jpg", mime: "image/jpeg", kind: "image" };
const pdf: SharedFile = { uri: "file:///b.pdf", name: "b.pdf", mime: "application/pdf", kind: "pdf" };
const show = async (incoming: Incoming | null) => {
  const props = { incoming, onFiles: jest.fn(), onText: jest.fn(), onDismiss: jest.fn() };
  await render(<IncomingSheet {...props} />);
  return props;
};

describe("IncomingSheet", () => {
  it("con una foto: el papel, preguntar por ella o guardarla", async () => {
    const p = await show({ files: [photo], failed: 0 });
    expect(p.onFiles).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("incoming-photo"));
    expect(p.onFiles).toHaveBeenCalledWith("photo", [photo]);
    await fireEvent.press(screen.getByTestId("incoming-paper"));
    expect(p.onFiles).toHaveBeenCalledWith("paper", [photo]);
  });

  it("con un PDF o varias, sin «preguntar sobre la foto»; y dice cuántas no se abrieron", async () => {
    await show({ files: [photo, pdf], failed: 2 });
    expect(screen.queryByTestId("incoming-photo")).toBeNull();
    expect(screen.getByTestId("incoming-documents")).toBeTruthy();
    expect(screen.getByText("incoming.someFailed 2")).toBeTruthy();
  });

  it("con un texto: se ve cuál es y se elige", async () => {
    const p = await show({ text: "Estimado cliente" });
    expect(screen.getByTestId("incoming-text").props.children).toBe("Estimado cliente");
    for (const c of ["explain", "summarize", "translate", "ask"]) {
      await fireEvent.press(screen.getByTestId(`incoming-${c}`));
      expect(p.onText).toHaveBeenLastCalledWith(c, "Estimado cliente");
    }
  });
});
