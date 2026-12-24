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

type VoiceEvent = { type: string; code?: string; message?: string; whisperHeld?: string; stage?: string };
/** El fallo con el que termina la escucha; con `untilStop`, solo cuando la persona la para. */
const mockVoice = {
  code: "",
  untilStop: false,
  stop: () => {},
  cut: () => {},
  whisper: null as string | null,
  held: undefined as string | undefined,
  fallback: undefined as string | undefined,
};

jest.mock("../voice/VoiceInput", () => ({
  voiceInputAvailability: async () => ({ available: true, onDevice: true }),
  startListening: async (onEvent: (e: VoiceEvent) => void) => {
    if (mockVoice.whisper !== null) {
      await new Promise<void>((resolve) => (mockVoice.stop = resolve));
      onEvent({ type: "transcribing" });
      if (await new Promise<boolean>((resolve) => Object.assign(mockVoice, { stop: () => resolve(false), cut: () => resolve(true) }))) return null;
      onEvent({ type: "result", text: mockVoice.whisper } as VoiceEvent);
      return mockVoice.whisper || null;
    }
    if (mockVoice.untilStop) await new Promise<void>((resolve) => (mockVoice.stop = resolve));
    if (mockVoice.fallback) onEvent({ type: "fallback", stage: mockVoice.fallback, message: "" });
    onEvent({ type: "error", code: mockVoice.code, message: "", ...(mockVoice.held ? { whisperHeld: mockVoice.held } : {}) });
    return null;
  },
  stopListening: async () => mockVoice.stop(),
  cancelListening: async () => mockVoice.cut(),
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

  async function dictateAndFail(
    code: string,
    props: { onNotice?: (t: string) => void; onOpenVoiceSettings?: () => void } = {},
    stopFirst = false,
    extra: { held?: string; fallback?: string } = {},
  ) {
    Object.assign(mockVoice, { code, untilStop: stopFirst, whisper: null, held: extra.held, fallback: extra.fallback });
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

  for (const [held, key] of [["memory", "Memory"], ["suspended", "Suspended"], ["failed", "Failed"]] as const) {
    it(`VN-16: con el dictado de NIDO ya descargado (${held}), no ofrece descargarlo: dice por qué no dictó`, async () => {
      await dictateAndFail("E_LANGUAGE_NOT_INSTALLED", { onOpenVoiceSettings: () => {} }, false, { held });
      expect(alert.mock.calls[0]?.[0]).toBe("voiceInputAlert.languageTitle");
      expect(alert.mock.calls[0]?.[1]).toBe(`voiceInputAlert.languageHeld${key}Message`);
      expect(alert.mock.calls[0]?.[2]).toBeUndefined();
    });
  }

  it("VN-17: sin espacio para grabar, el aviso lo dice (no el de un fallo de Whisper)", async () => {
    await dictateAndFail("7", { onNotice: () => {} }, false, { fallback: "noSpace" });
    expect(alert.mock.calls[0]?.[0]).toBe("voiceInputAlert.fallbackNoSpaceTitle");
    expect(alert.mock.calls[0]?.[1]).toBe("voiceInputAlert.fallbackNoSpaceMessage");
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

describe("VoiceInputButton: con el dictado de NIDO se ve qué hace y se puede cortar", () => {
  async function toTranscribing(text: string) {
    Object.assign(mockVoice, { whisper: text });
    const seen = { text: jest.fn(), phase: jest.fn(), notice: jest.fn() };
    const { VoiceInputButton } = require("./VoiceInputButton");
    await render(<VoiceInputButton onTranscript={seen.text} onNotice={seen.notice} onBusyChange={(_: boolean, p: string | null) => seen.phase(p)} />);
    const run = fireEvent.press(await screen.findByLabelText("voiceInputAlert.startLabel"));
    await fireEvent.press(await screen.findByLabelText("voiceInputAlert.stopLabel"));
    const cut = await screen.findByLabelText("voiceInputAlert.cancelTranscribing");
    return { ...seen, cut, run };
  }

  it("escucha, transcribe, escribe y termina", async () => {
    const v = await toTranscribing("pan y leche");
    mockVoice.stop();
    await v.run;
    await screen.findByLabelText("voiceInputAlert.startLabel");
    expect(v.text).toHaveBeenCalledWith("pan y leche");
    expect(v.phase.mock.calls.map((c) => c[0])).toEqual([null, "listening", "transcribing", null]);
    expect(v.notice).not.toHaveBeenCalled();
  });

  it("un toque mientras transcribe la corta, sin texto ni aviso", async () => {
    const v = await toTranscribing("pan y leche");
    await fireEvent.press(v.cut);
    await v.run;
    await screen.findByLabelText("voiceInputAlert.startLabel");
    expect(v.text).not.toHaveBeenCalled();
    expect(v.notice).not.toHaveBeenCalled();
  });

  it("al salir del chat hablando, el micrófono se cierra", async () => {
    Object.assign(mockVoice, { whisper: "pan", cut: jest.fn() });
    const { VoiceInputButton } = require("./VoiceInputButton");
    const phase = jest.fn();
    const view = await render(<VoiceInputButton onTranscript={() => {}} onBusyChange={(_: boolean, p: string | null) => phase(p)} />);
    void fireEvent.press(await screen.findByLabelText("voiceInputAlert.startLabel"));
    await screen.findByLabelText("voiceInputAlert.stopLabel");
    await view.unmount();
    expect(mockVoice.cut).toHaveBeenCalledTimes(1);
    expect(phase).toHaveBeenLastCalledWith(null);
  });

  it("y si no estaba escuchando, no se toca nada", async () => {
    Object.assign(mockVoice, { whisper: "pan", cut: jest.fn() });
    const { VoiceInputButton } = require("./VoiceInputButton");
    const view = await render(<VoiceInputButton onTranscript={() => {}} />);
    await screen.findByLabelText("voiceInputAlert.startLabel");
    await view.unmount();
    expect(mockVoice.cut).not.toHaveBeenCalled();
  });

  it("si no se dijo nada, lo dice", async () => {
    const v = await toTranscribing("");
    mockVoice.stop();
    await v.run;
    expect(v.notice).toHaveBeenCalledWith("voiceInputAlert.silence");
    expect(v.text).not.toHaveBeenCalled();
  });
});
