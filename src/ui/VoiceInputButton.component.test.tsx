/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// 0.1.157 (tablet emulada, en español de México): al tocar el micrófono, el aro se
// encendía y se apagaba sin decir nada: al reconocedor del teléfono le faltaba el
// idioma y el botón solo explicaba el permiso denegado. Ningún fallo se queda mudo.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { Alert } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";

type VoiceEvent = { type: string; code?: string; message?: string };
/** El fallo con el que termina la escucha; con `untilStop`, solo cuando la persona la para. */
const mockVoice = { code: "", untilStop: false, stop: () => {} };

jest.mock("../voice/VoiceInput", () => ({
  voiceInputAvailability: async () => ({ available: true, onDevice: true }),
  startListening: async (onEvent: (e: VoiceEvent) => void) => {
    if (mockVoice.untilStop) await new Promise<void>((resolve) => (mockVoice.stop = resolve));
    onEvent({ type: "error", code: mockVoice.code, message: "" });
    return null;
  },
  stopListening: async () => mockVoice.stop(),
}));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock("./theme/ThemeContext", () => ({
  useTheme: () => ({ colors: { id: "daylight", nidoIcon: { gold: "#000" }, text: {}, bg: {} } }),
}));
jest.mock("./kit/colors", () => ({ kitColors: () => ({}) }));
jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: () => null }));
jest.mock("../utils/systemDialogs", () => ({ openAndExpectReturn: async (f: () => unknown) => f() }));

describe("VoiceInputButton: cada fallo del dictado se explica", () => {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  beforeEach(() => {
    alert.mockClear();
  });

  async function dictateAndFail(code: string, props: { onNotice?: (t: string) => void; onOpenVoiceSettings?: () => void } = {}, stopFirst = false) {
    Object.assign(mockVoice, { code, untilStop: stopFirst });
    const { VoiceInputButton } = require("./VoiceInputButton");
    await render(<VoiceInputButton onTranscript={() => {}} {...props} />);
    const listening = fireEvent.press(await screen.findByLabelText("voiceInputAlert.startLabel"));
    if (stopFirst) await fireEvent.press(await screen.findByLabelText("voiceInputAlert.stopLabel"));
    await listening;
  }

  it("falta el idioma: lo dice y ofrece el dictado de NIDO", async () => {
    const open = jest.fn();
    await dictateAndFail("13", { onOpenVoiceSettings: open });
    expect(alert.mock.calls[0]?.[0]).toBe("voiceInputAlert.languageTitle");
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    buttons.find((b) => b.text === "voiceInputAlert.openVoiceSettings")?.onPress?.();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("no se oyó nada: un aviso breve, sin ventana", async () => {
    const notice = jest.fn();
    await dictateAndFail("7", { onNotice: notice });
    expect(notice).toHaveBeenCalledWith("voiceInputAlert.silence");
    expect(alert).not.toHaveBeenCalled();
  });

  it("cualquier otro fallo también se cuenta", async () => {
    await dictateAndFail("11");
    expect(alert.mock.calls[0]?.[0]).toBe("voiceInputAlert.failedTitle");
  });

  it("si la persona lo paró, el error de Android al cortar no molesta", async () => {
    const notice = jest.fn();
    await dictateAndFail("5", { onNotice: notice }, true);
    expect(alert).not.toHaveBeenCalled();
    expect(notice).not.toHaveBeenCalled();
  });
});
