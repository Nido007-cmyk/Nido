/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// IN-15 (auditoría 2026-12-23): el botón de emergencia de la barra miraba el
// texto en cada pintado, es decir, en cada tecla mientras NIDO escribe. Un texto
// corto se mira al momento y una vez; uno largo, cuando se deja de teclear.
import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, render, screen } from "@testing-library/react-native";

const mockIsEmergencyText = jest.fn((text: string) => /no respira/.test(text));
jest.mock("../../routing/emergencyGate", () => ({ isEmergencyText: (text: string) => mockIsEmergencyText(text) }));

const { EmergencySend, EMERGENCY_CHECK_NOW_CHARS, EMERGENCY_CHECK_PAUSE_MS } = require("./EmergencySend");

const props = (over: Record<string, unknown> = {}) => ({
  generating: true,
  input: "",
  lang: "es",
  onPress: () => {},
  style: null,
  label: "chatScreen.emergencySend",
  children: null,
  ...over,
});
const LONG = `${"cuento lo que pasó ayer en la casa ".repeat(40)}y mi papá no respira`;

describe("IN-15 · el botón de emergencia no mira el texto en cada tecla", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockIsEmergencyText.mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("un texto corto se mira al momento, y otra vez solo si cambia", async () => {
    const view = await render(<EmergencySend {...props({ input: "mi papá no respira" })} />);
    expect(screen.getByLabelText("chatScreen.emergencySend")).toBeTruthy();
    for (let i = 0; i < 5; i++) await view.rerender(<EmergencySend {...props({ input: "mi papá no respira", style: { opacity: 1 - i / 10 } })} />);
    expect(mockIsEmergencyText).toHaveBeenCalledTimes(1);
  });

  it("uno largo se mira cuando se deja de teclear", async () => {
    expect(LONG.length).toBeGreaterThan(EMERGENCY_CHECK_NOW_CHARS);
    const view = await render(<EmergencySend {...props({ input: LONG.slice(0, -10) })} />);
    for (let i = 9; i >= 0; i--) {
      await view.rerender(<EmergencySend {...props({ input: LONG.slice(0, LONG.length - i) })} />);
      await act(async () => {
        jest.advanceTimersByTime(EMERGENCY_CHECK_PAUSE_MS / 5);
      });
    }
    expect(mockIsEmergencyText).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("chatScreen.emergencySend")).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(EMERGENCY_CHECK_PAUSE_MS);
    });
    expect(mockIsEmergencyText).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("chatScreen.emergencySend")).toBeTruthy();
  });

  it("sin generar no hay botón ni se mira nada", async () => {
    await render(<EmergencySend {...props({ generating: false, input: "mi papá no respira" })} />);
    await act(async () => {
      jest.advanceTimersByTime(EMERGENCY_CHECK_PAUSE_MS * 2);
    });
    expect(screen.queryByLabelText("chatScreen.emergencySend")).toBeNull();
    expect(mockIsEmergencyText).not.toHaveBeenCalled();
  });
});
