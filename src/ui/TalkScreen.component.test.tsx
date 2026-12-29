/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Cara a cara: cada mitad en su lengua, siempre los dos textos, y la duda a la vista. */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import type { ListenOptions, VoiceEvent } from "../voice/VoiceInput";

type Hear = (on?: (e: VoiceEvent) => void, o?: ListenOptions) => Promise<string | null>;
const mockHear = jest.fn<Hear>();
const mockCancel = jest.fn(async () => {});
const mockSay = jest.fn(async (_t: string, _end?: () => void, _o?: { language?: string }) => {});
const mockHush = jest.fn();
const mockGenerate = jest.fn<(o: { signal: AbortSignal }) => Promise<string>>();
const mockRoom = jest.fn(async () => false);
jest.mock("../voice/VoiceInput", () => ({ startListening: (...a: Parameters<Hear>) => mockHear(...a), stopListening: jest.fn(async () => {}), cancelListening: () => mockCancel(), installedWhisper: async () => mockEars() }));
const mockEars = jest.fn<() => unknown[]>();
const mockCool = jest.fn(async () => {});
jest.mock("../voice/whisperDictation", () => ({ coolWhisper: () => mockCool(), warmWhisperId: () => null }));
jest.mock("../voice/tts", () => ({ speakAloud: (t: string, e?: () => void, o?: { language?: string }) => mockSay(t, e, o), stopSpeaking: () => mockHush() }));
const mockInstalled = jest.fn<() => Promise<unknown>>();
const mockOffered = jest.fn<() => unknown[]>();
const mockLoad = jest.fn<() => Promise<boolean>>();
const mockDrop = jest.fn(async () => {});
jest.mock("../translate/translatorModel", () => ({ installedTranslator: () => mockInstalled(), translatorAssets: () => mockOffered(), loadTranslator: () => mockLoad(), dropTranslator: () => mockDrop() }));
jest.mock("../translate/talkRoom", () => ({ makeRoomToListen: () => mockRoom() }));
jest.mock("../inference/LlamaEngine", () => ({ llamaEngine: { isGenerating: () => false, hasEmbeddedChatTemplate: () => true, generate: (o: { signal: AbortSignal }) => mockGenerate(o) } }));
jest.mock("../services/haptics", () => ({ impact: jest.fn(), ImpactFeedbackStyle: { Light: "l" } }));
jest.mock("../utils/systemDialogs", () => ({ openAndExpectReturn: jest.fn(async () => {}) }));
jest.mock("react-i18next", () => {
  const i18n = { language: "es", getFixedT: (l: string) => (k: string) => `${l}:${k}` };
  return { useTranslation: () => ({ t: (k: string) => k, i18n }) };
});
jest.mock("./theme/ThemeContext", () => {
  const { daylightTheme } = jest.requireActual("./theme/colors") as typeof import("./theme/colors");
  return { useTheme: () => ({ themeId: "daylight", fontScale: "standard", colors: daylightTheme }) };
});
jest.mock("react-native-safe-area-context", () => ({ SafeAreaInsetsContext: jest.requireActual<typeof import("react")>("react").createContext(null), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { TalkScreen } from "./TalkScreen";

const show = async (over: Partial<React.ComponentProps<typeof TalkScreen>> = {}) => {
  await render(<TalkScreen onClose={jest.fn()} ensureModel={async () => true} onOpenVoiceSettings={jest.fn()} {...over} />);
};
const talk = async (side: "near" | "far", said: string | null) => {
  mockHear.mockResolvedValueOnce(said);
  await act(async () => void fireEvent.press(screen.getByTestId(`talk-mic-${side}`)));
};
const text = (id: string) => screen.getByTestId(id).props.children as string;

beforeEach(() => {
  jest.clearAllMocks();
  mockEars.mockReturnValue([{ id: "whisper-base" }]);
  mockInstalled.mockResolvedValue(null);
  mockSay.mockImplementation(async (_t, end) => end?.());
  mockOffered.mockReturnValue([]);
  mockLoad.mockResolvedValue(true);
  mockGenerate.mockResolvedValue("My sister arrives at noon.");
});

describe("hablar", () => {
  it("la otra persona lo lee grande en su lengua, con el original debajo, y lo oye", async () => {
    await show();
    await talk("near", "Mi hermana llega al mediodía.");
    expect(mockHear.mock.calls[0]![1]).toEqual({ language: "es", handsFree: true, keepOpen: true, silenceMs: 900 });
    expect(text("talk-main-far")).toBe("My sister arrives at noon.");
    expect(text("talk-other-far")).toBe("Mi hermana llega al mediodía.");
    expect(text("talk-main-near")).toBe("Mi hermana llega al mediodía.");
    expect(text("talk-other-near")).toBe("My sister arrives at noon.");
    expect(mockSay).toHaveBeenCalledWith("My sister arrives at noon.", expect.anything(), { language: "en" });
  });

  it("quien habló ve en su lengua lo que se entendió", async () => {
    mockGenerate.mockResolvedValueOnce("My landlord wants me to pay him.").mockResolvedValueOnce("Mi casero quiere que le pague.");
    await show();
    await talk("near", "Mi casero quiere que le pague.");
    expect(screen.getByTestId("talk-back-near")).toBeTruthy();
    expect(screen.queryByTestId("talk-back-far")).toBeNull();
  });

  it("si alguien habla antes de la vuelta, la vuelta se deja y se traduce lo nuevo", async () => {
    let free!: () => void;
    mockGenerate.mockResolvedValueOnce("My sister arrives at noon.").mockImplementationOnce(({ signal }) => new Promise((_ok, no) => { free = () => no(new Error("aborted")); signal.addEventListener("abort", () => free()); }));
    await show();
    await talk("near", "Mi hermana llega al mediodía.");
    mockGenerate.mockResolvedValueOnce("Llega en tren.").mockResolvedValueOnce("She is coming by train.");
    await talk("far", "She is coming by train.");
    expect(text("talk-main-near")).toBe("Llega en tren.");
  });

  it("cada micrófono oye su lengua, y deja sitio antes", async () => {
    mockGenerate.mockResolvedValue("Mi hermana llega al mediodía.");
    await show();
    await talk("far", "My sister arrives at noon.");
    expect(mockRoom).toHaveBeenCalled();
    expect(mockHear.mock.calls[0]![1]?.language).toBe("en");
    expect(text("talk-main-near")).toBe("Mi hermana llega al mediodía.");
  });

  it("si un número no cuadra se avisa en las dos mitades y no se lee sola", async () => {
    mockGenerate.mockResolvedValue("I can pay you 50 dollars.");
    await show();
    await talk("near", "Le puedo pagar 15 dólares.");
    expect(screen.getByTestId("talk-doubt-near")).toBeTruthy();
    expect(screen.getByTestId("talk-doubt-far")).toBeTruthy();
    expect(mockSay).not.toHaveBeenCalled();
  });

  it("sin modelo lo dice en las dos mitades", async () => {
    await show({ ensureModel: async () => false });
    await talk("near", "Mi hermana llega al mediodía.");
    expect(screen.getByText("es:translate.failed.noModel")).toBeTruthy();
    expect(screen.getByText("en:translate.failed.noModel")).toBeTruthy();
  });

  it("si no se oye nada o falta el idioma, se dice a quien habló", async () => {
    await show();
    mockHear.mockImplementationOnce(async (on) => (on?.({ type: "error", code: "E_LANGUAGE_NOT_INSTALLED", message: "" }), null));
    await act(async () => void fireEvent.press(screen.getByTestId("talk-mic-far")));
    expect(screen.getByText("en:translate.hear.language")).toBeTruthy();
    expect(screen.queryByText("es:translate.hear.language")).toBeNull();
    expect(screen.getByRole("button", { name: "en:translate.openVoice" })).toBeTruthy();
  });
});

describe("frases hechas", () => {
  it("salen sin modelo ni micrófono, en la lengua de la otra persona", async () => {
    const ensureModel = jest.fn(async () => true);
    await show({ ensureModel });
    await fireEvent.press(screen.getByTestId("talk-phrases-near"));
    await fireEvent.press(screen.getByRole("button", { name: "es:translate.groups.health" }));
    await act(async () => void fireEvent.press(screen.getByRole("button", { name: "Me cuesta respirar." })));
    expect(text("talk-main-far")).toBe("I'm having trouble breathing.");
    expect(ensureModel).not.toHaveBeenCalled();
    expect(mockSay).toHaveBeenCalledWith("I'm having trouble breathing.", expect.anything(), { language: "en" });
  });
});

describe("la mesa", () => {
  it("la mitad de enfrente va del revés, salvo si están del mismo lado", async () => {
    await show();
    const turned = () => JSON.stringify(screen.getByTestId("talk-far").props.style).includes("180deg");
    expect(turned()).toBe(true);
    await act(async () => void fireEvent.press(screen.getByTestId("talk-all")));
    await act(async () => void fireEvent.press(screen.getByTestId("talk-facing")));
    expect(turned()).toBe(false);
  });
  it("elegir la lengua de la otra persona las cambia de lado: nunca hay dos iguales", async () => {
    await show();
    await fireEvent.press(screen.getByRole("button", { name: "es:translate.names.es" }));
    await fireEvent.press(screen.getByTestId("talk-lang-en"));
    await talk("near", null);
    expect(mockHear.mock.calls[0]![1]?.language).toBe("en");
    await talk("far", null);
    expect(mockHear.mock.calls[1]![1]?.language).toBe("es");
  });
  it("al cerrar calla, deja de oír y para la traducción", async () => {
    let signal: AbortSignal | undefined;
    mockGenerate.mockImplementation((o) => new Promise((done) => {
      signal = o.signal;
      o.signal.addEventListener("abort", () => done(""));
    }));
    await show();
    await talk("near", "Mi hermana llega al mediodía.");
    await screen.unmount();
    expect(signal!.aborted).toBe(true);
    expect(mockHush).toHaveBeenCalled();
    expect(mockCancel).toHaveBeenCalled();
  });
});

describe("el modelo hecho para traducir", () => {
  const model = { id: "tr", sizeBytes: 1_350_000_000, filename: "models/tr.gguf" };

  it("si está descargado traduce él, sin tocar el del chat, y al salir deja su sitio", async () => {
    mockInstalled.mockResolvedValue(model);
    const ensureModel = jest.fn(async () => true);
    await show({ ensureModel });
    expect(screen.queryByTestId("talk-offer")).toBeNull();
    await talk("near", "Mi hermana llega al mediodía.");
    expect(ensureModel).not.toHaveBeenCalled();
    const asked = mockGenerate.mock.calls[0]![0] as unknown as { messages: { role: string }[] };
    expect(asked.messages.map((m) => m.role)).toEqual(["user"]);
    await screen.unmount();
    expect(mockDrop).toHaveBeenCalledTimes(1);
  });

  it("si no cabe, traduce el del chat y se dice", async () => {
    mockInstalled.mockResolvedValue(model);
    mockLoad.mockResolvedValue(false);
    const ensureModel = jest.fn(async () => true);
    await show({ ensureModel });
    await talk("near", "Mi hermana llega al mediodía.");
    expect(ensureModel).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("talk-no-room")).toBeTruthy();
    expect(text("talk-main-far")).toBe("My sister arrives at noon.");
  });

  it("si falta y el catálogo lo tiene, se ofrece con su tamaño y un botón lleva a la descarga", async () => {
    mockOffered.mockReturnValue([model]);
    const onOpenTranslators = jest.fn();
    await show({ onOpenTranslators });
    expect(screen.getByTestId("talk-offer")).toBeTruthy();
    await act(async () => void fireEvent.press(screen.getByText("es:translate.offerOpen")));
    expect(onOpenTranslators).toHaveBeenCalledTimes(1);
  });
});

describe("conversar sin tocar", () => {
  /** Lo que el dictado oye en cada turno: la lengua y la frase; null, nadie habló. */
  const heard = (turns: ([string, string] | null)[]) => {
    for (const x of turns)
      mockHear.mockImplementationOnce(async (on) => {
        if (!x) return on?.({ type: "noSpeech" }), null;
        on?.({ type: "transcribing" });
        on?.({ type: "language", language: x[0] });
        return x[1];
      });
    mockHear.mockImplementation(async (on) => (on?.({ type: "noSpeech" }), null));
  };
  const start = () => act(async () => void fireEvent.press(screen.getByTestId("talk-converse")));

  it("cada frase va a la otra persona según la lengua oída, y si nadie habla un minuto para y lo dice", async () => {
    heard([["es", "Mi hermana llega al mediodía."], ["en", "I will wait for her here."]]);
    mockGenerate.mockResolvedValueOnce("My sister arrives at noon.").mockResolvedValueOnce("Mi hermana llega al mediodía.").mockResolvedValueOnce("La voy a esperar aquí.");
    await show();
    await start();
    expect(mockHear.mock.calls[0]![1]).toMatchObject({ among: ["es", "en"], keepOpen: true, handsFree: true });
    expect(mockSay.mock.calls.map((c) => [c[0], c[2]!.language])).toEqual([["My sister arrives at noon.", "en"], ["La voy a esperar aquí.", "es"]]);
    expect(mockHear).toHaveBeenCalledTimes(8);
    expect(screen.getByText("es:translate.converse")).toBeTruthy();
    expect(screen.getAllByText("es:translate.hear.nobody").length).toBeGreaterThan(0);
  });

  it("no escucha mientras habla: el turno siguiente espera a que acabe la voz", async () => {
    heard([["es", "Mi hermana llega al mediodía."]]);
    let quiet!: () => void;
    mockSay.mockImplementationOnce(async (_t, end) => void (quiet = end!));
    await show();
    await start();
    expect(mockHear).toHaveBeenCalledTimes(1);
    await act(async () => quiet());
    expect(mockHear.mock.calls.length).toBeGreaterThan(1);
  });

  it("otro toque la para, y deja de oír", async () => {
    mockHear.mockImplementation(() => new Promise(() => {}));
    await show();
    await start();
    expect(screen.getByText("es:translate.converseStop")).toBeTruthy();
    await start();
    expect(mockCancel).toHaveBeenCalled();
    expect(screen.getByText("es:translate.converse")).toBeTruthy();
  });

  it("sin el dictado de NIDO no se sabe quién habla: se dice y no empieza", async () => {
    mockEars.mockReturnValue([]);
    await show();
    await start();
    expect(mockHear).not.toHaveBeenCalled();
    expect(screen.getByText("es:translate.hear.needsEars")).toBeTruthy();
  });
});

describe("que se sienta rápido y se pueda corregir", () => {
  it("la traducción se ve según se escribe, en la mitad de quien escucha", async () => {
    let finish!: (s: string) => void;
    mockGenerate.mockImplementationOnce((o) => {
      const { onToken } = o as unknown as { onToken: (p: string) => void };
      onToken("My sister");
      return new Promise((ok) => (finish = ok));
    });
    await show();
    await talk("near", "Mi hermana llega al mediodía.");
    expect(text("talk-main-far")).toBe("My sister");
    expect(mockSay).not.toHaveBeenCalled();
    await act(async () => finish("My sister arrives at noon."));
    expect(text("talk-main-far")).toBe("My sister arrives at noon.");
  });

  it("lo que se oyó mal se corrige a mano y se traduce otra vez, sin dejar la frase vieja", async () => {
    await show();
    await talk("near", "Mi hermano llega al mediodía.");
    await act(async () => void fireEvent.press(screen.getByTestId("talk-fix-near")));
    expect(screen.getByTestId("talk-draft").props.value).toBe("Mi hermano llega al mediodía.");
    await act(async () => void fireEvent.changeText(screen.getByTestId("talk-draft"), "Mi hermana llega al mediodía."));
    await act(async () => void fireEvent.press(screen.getByTestId("talk-send")));
    expect(text("talk-main-near")).toBe("Mi hermana llega al mediodía.");
    await act(async () => void fireEvent.press(screen.getByTestId("talk-all")));
    expect(screen.queryByText("Mi hermano llega al mediodía.")).toBeNull();
  });

  it("al salir suelta también el modelo de oír", async () => {
    await show();
    await screen.unmount();
    expect(mockCool).toHaveBeenCalled();
  });
});
