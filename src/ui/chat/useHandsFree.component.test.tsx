/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Modo conversación: el enganche de la pantalla con el dictado, la lectura
// y la pantalla encendida.
import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import { at } from "../../testing/at";

const mockState = {
  calls: [] as string[],
  heard: [] as (string | null)[],
  pendingListen: null as ((t: string | null) => void) | null,
  gen: 0,
  cutNextSpeak: false,
  idleRelease: null as (() => void) | null,
};

jest.mock("../../voice/VoiceInput", () => ({
  startListening: jest.fn(async (_onEvent: unknown, opts: { handsFree?: boolean }) => {
    mockState.calls.push(`listen:${opts?.handsFree === true}`);
    if (mockState.heard.length) return mockState.heard.shift();
    return new Promise((r) => {
      mockState.pendingListen = r as never;
    });
  }),
  cancelListening: jest.fn(async () => {
    mockState.calls.push("cancel");
    mockState.pendingListen?.(null);
  }),
  whisperModelPresent: async () => false,
}));
jest.mock("../../voice/tts", () => ({
  speakAloud: jest.fn(async (text: string, onEnd?: () => void) => {
    mockState.calls.push(`speak:${text}`);
    // V-3: simular que otra lectura corta esta (la generación sube
    // antes de que salte el onEnd).
    if (mockState.cutNextSpeak) {
      mockState.gen++;
      mockState.cutNextSpeak = false;
    }
    onEnd?.();
  }),
  speakGeneration: () => mockState.gen,
  whenSpeechIdle: jest.fn(
    () =>
      new Promise<void>((resolve) => {
        mockState.idleRelease = resolve;
      }),
  ),
  stopSpeaking: jest.fn(() => mockState.calls.push("stopSpeaking")),
}));
jest.mock("expo-keep-awake", () => ({
  activateKeepAwakeAsync: jest.fn(async (tag: string) => {
    mockState.calls.push(`awake:${tag}`);
  }),
  deactivateKeepAwake: jest.fn(async (tag: string) => {
    mockState.calls.push(`sleep:${tag}`);
  }),
}));

const { useHandsFree } = require("./useHandsFree");
const calls = mockState.calls;

beforeEach(() => {
  calls.length = 0;
  mockState.heard = [];
  mockState.pendingListen = null;
  mockState.gen = 0;
  mockState.cutNextSpeak = false;
  mockState.idleRelease = null;
});

function setup(dictating: boolean[] = []) {
  const submit = jest.fn(async (text: string) => {
    calls.push(`submit:${text}`);
    return { kind: "answer", text: `ok ${text}` };
  });
  return renderHook(() =>
    useHandsFree({ submit, setDictating: (b: boolean) => dictating.push(b), notice: (k: string) => k }),
  );
}

describe("useHandsFree", () => {
  it("abre: pantalla encendida, escucha en modo manos libres, envía, lee y vuelve a escuchar", async () => {
    mockState.heard = ["hola"];
    const dictating: boolean[] = [];
    const { result } = await setup(dictating);
    await act(async () => result.current.start());
    await waitFor(() => expect(calls.filter((c) => c.startsWith("listen")).length).toBe(2));
    expect(calls.slice(0, 4)).toEqual(["awake:nido-hands-free", "listen:true", "submit:hola", "speak:ok hola"]);
    // El micrófono ocupado cierra el envío normal mientras escucha.
    expect(dictating.slice(0, 2)).toEqual([true, false]);
    // El bucle pone «listening» ANTES de llamar a listen (handsFree.ts), pero
    // React puede no haber pintado aún ese estado cuando la prueba ve la
    // segunda llamada: se espera al estado (falló así en la CI de la #581).
    await waitFor(() => expect(result.current.state).toBe("listening"));
    await act(async () => result.current.end());
    expect(calls).toContain("cancel");
    expect(calls).toContain("sleep:nido-hands-free");
    expect(result.current.state).toBe("idle");
  });

  it("V-3: si otra lectura corta la del bucle, la escucha no se abre hasta que aquella acabe", async () => {
    mockState.heard = ["hola"];
    mockState.cutNextSpeak = true;
    const { result } = await setup();
    await act(async () => result.current.start());
    await waitFor(() => expect(calls).toContain("speak:ok hola"));
    // La otra lectura sigue sonando: pasa la pausa del bucle y la
    // escucha NO se abre.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 500));
    });
    expect(calls.filter((c) => c.startsWith("listen")).length).toBe(1);
    // Cuando aquella acaba, el bucle sigue su curso.
    await act(async () => mockState.idleRelease?.());
    await waitFor(() => expect(calls.filter((c) => c.startsWith("listen")).length).toBe(2));
    await act(async () => result.current.end());
  });

  it("al pasar a segundo plano se cierra", async () => {
    const listeners: ((s: string) => void)[] = [];
    const spy = jest.spyOn(AppState, "addEventListener").mockImplementation(((_: string, l: (s: string) => void) => {
      listeners.push(l);
      return { remove: () => {} };
    }) as never);
    const { result } = await setup();
    await act(async () => result.current.start());
    await waitFor(() => expect(calls).toContain("listen:true"));
    await act(async () => listeners.forEach((l) => l("background")));
    expect(result.current.state).toBe("idle");
    expect(calls).toContain("sleep:nido-hands-free");
    spy.mockRestore();
  });

  it("al salir de la pantalla se cierra", async () => {
    const { result, unmount } = await setup();
    await act(async () => result.current.start());
    await waitFor(() => expect(calls).toContain("listen:true"));
    await act(async () => unmount());
    expect(calls).toContain("cancel");
    expect(calls).toContain("sleep:nido-hands-free");
  });

  it("H-8: Terminar mientras NIDO piensa corta ese turno (stopTurn)", async () => {
    mockState.heard = ["hola"];
    const stopTurn = jest.fn(() => calls.push("stopTurn"));
    const submit = jest.fn(async (text: string) => {
      calls.push(`submit:${text}`);
      return new Promise(() => {});
    });
    const { result } = await renderHook(() =>
      useHandsFree({ submit, setDictating: () => {}, notice: (k: string) => k, stopTurn }),
    );
    await act(async () => result.current.start());
    await waitFor(() => expect(result.current.state).toBe("thinking"));
    await act(async () => result.current.end());
    expect(stopTurn).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe("idle");
  });

  it("dos toques en el chip abren una sola conversación", async () => {
    const { result } = await setup();
    await act(async () => {
      result.current.start();
      result.current.start();
    });
    await waitFor(() => expect(calls).toContain("listen:true"));
    expect(calls.filter((c) => c.startsWith("awake")).length).toBe(1);
    await act(async () => result.current.end());
  });

  describe("permiso de micrófono antes de abrir (pasada como usuario, 2026-12-16)", () => {
    const realOS = Platform.OS;
    const MIC = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
    beforeEach(() => {
      Object.defineProperty(Platform, "OS", { configurable: true, get: () => "android" });
    });
    afterEach(() => {
      Object.defineProperty(Platform, "OS", { configurable: true, get: () => realOS });
      jest.restoreAllMocks();
    });

    it("sin permiso, lo pide ANTES de abrir: el diálogo ya no cierra la conversación", async () => {
      jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(false);
      const request = jest.spyOn(PermissionsAndroid, "requestMultiple").mockImplementation((async () => {
        calls.push("permission-dialog");
        return { [MIC]: PermissionsAndroid.RESULTS.GRANTED };
      }) as never);
      const { result } = await setup();
      await act(async () => result.current.start());
      await waitFor(() => expect(calls).toContain("listen:true"));
      expect(request).toHaveBeenCalledTimes(1);
      expect(at(calls, "permission-dialog")).toBeLessThan(at(calls, "awake:nido-hands-free"));
      await act(async () => result.current.end());
    });

    it("si se deniega, no abre nada y dice que falta el permiso", async () => {
      jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(false);
      jest.spyOn(PermissionsAndroid, "requestMultiple").mockResolvedValue({ [MIC]: PermissionsAndroid.RESULTS.DENIED } as never);
      const { result } = await setup();
      await act(async () => result.current.start());
      await waitFor(() => expect(calls).toContain("speak:chatScreen.handsFree.notice.micDenied"));
      expect(calls.some((c) => c.startsWith("awake") || c.startsWith("listen"))).toBe(false);
      expect(result.current.state).toBe("idle");
    });

    it("V-8: con never_ask_again, el aviso dice dónde activarlo", async () => {
      jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(false);
      jest.spyOn(PermissionsAndroid, "requestMultiple").mockResolvedValue({ [MIC]: PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN } as never);
      const { result } = await setup();
      await act(async () => result.current.start());
      await waitFor(() => expect(calls).toContain("speak:chatScreen.handsFree.notice.micDeniedSettings"));
      expect(calls.some((c) => c.startsWith("awake") || c.startsWith("listen"))).toBe(false);
      expect(result.current.state).toBe("idle");
    });

    it("con el permiso ya dado, abre sin preguntar", async () => {
      jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(true);
      const request = jest.spyOn(PermissionsAndroid, "requestMultiple");
      const { result } = await setup();
      await act(async () => result.current.start());
      await waitFor(() => expect(calls).toContain("listen:true"));
      expect(request).not.toHaveBeenCalled();
      await act(async () => result.current.end());
    });
  });
});
