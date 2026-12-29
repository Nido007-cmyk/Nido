/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * VoiceInput.test.ts — auditoría completa 2026-10-31 (F1 M-4 y
 * F6-07): el puente del dictado no tenía ninguna prueba. Se simula
 * el módulo nativo con un registro de oyentes propio.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const nativeFake = vi.hoisted(() => {
  type Listener = (event: never) => void;
  const listeners = new Map<string, Set<Listener>>();
  const removed: string[] = [];
  return {
    listeners,
    removed,
    isAvailable: async () => true,
    engineState: async () => "on_device",
    installedLanguages: vi.fn(async (): Promise<string[] | null> => null),
    startListening: vi.fn(async (_onDeviceOnly: boolean, _language: string | null, _systemService: boolean) => {}),
    stopListening: vi.fn(async () => {}),
    addListener(name: string, listener: Listener) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(listener);
      return {
        remove: () => {
          listeners.get(name)?.delete(listener);
          removed.push(name);
        },
      };
    },
    emit(name: string, event: unknown = {}) {
      for (const l of [...(listeners.get(name) ?? [])]) (l as (e: unknown) => void)(event);
    },
    listenerCount() {
      let n = 0;
      for (const s of listeners.values()) n += s.size;
      return n;
    },
    reset() {
      listeners.clear();
      removed.length = 0;
    },
  };
});

// El permiso lo pide micPermission.ts, con su propia prueba.
const mic = vi.hoisted(() => ({ result: "granted" as "granted" | "denied" | "never" }));
vi.mock("./micPermission", () => ({ ensureMicPermission: async () => mic.result }));
vi.mock("expo-modules-core", () => ({
  requireOptionalNativeModule: () => nativeFake,
}));
const app = vi.hoisted(() => ({ language: "es", onDeviceOnly: true }));
vi.mock("../i18n", () => ({ default: { get language() { return app.language; } } }));
vi.mock("../models/settings", () => ({
  getVoiceOnDeviceOnly: async () => app.onDeviceOnly,
  getWhisperFailures: async () => null,
  setWhisperFailures: async () => {},
}));
const fsState = vi.hoisted(() => ({ names: [] as string[], deleted: [] as string[] }));
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  cacheDirectory: "file:///cache/",
  readDirectoryAsync: async () => fsState.names,
  getInfoAsync: async () => ({ exists: false }),
  deleteAsync: async (uri: string) => { fsState.deleted.push(uri); },
}));

import { END_GRACE_MS, startListening, sweepDictationWavs, type VoiceEvent } from "./VoiceInput";

describe("sweepDictationWavs (S15/V-13)", () => {
  it("borra solo los WAV de dictado de la caché y deja lo demás", async () => {
    fsState.names = ["dictation-123.wav", "foto.jpg", "dictation-9.wav", "notas.txt"];
    fsState.deleted = [];
    await sweepDictationWavs();
    expect(fsState.deleted).toEqual(["file:///cache/dictation-123.wav", "file:///cache/dictation-9.wav"]);
  });
});

/**
 * 0.1.125: startListening decide antes el motor (Whisper si su modelo
 * está; si no, Android) y engancha los oyentes de Android tras esa
 * comprobación. Se espera a que el nativo arranque antes de emitir, como
 * pasa de verdad: el reconocedor no emite nada antes de startListening.
 */
async function begin(onEvent?: (e: VoiceEvent) => void): Promise<{ p: Promise<string | null> }> {
  const p = startListening(onEvent);
  for (let i = 0; i < 50 && nativeFake.startListening.mock.calls.length === 0; i++) {
    await vi.dynamicImportSettled();
    await Promise.resolve();
  }
  return { p };
}

beforeEach(() => {
  nativeFake.reset();
  nativeFake.startListening.mockClear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("sweepDictationWavs desde el arranque (S15 × V-4)", () => {
  it("con un dictado en curso, el barrido del arranque no borra su WAV; sin dictado, sí barre", async () => {
    const { p } = await begin();
    fsState.names = ["dictation-777.wav"];
    fsState.deleted = [];
    await sweepDictationWavs({ skipWhileDictating: true });
    expect(fsState.deleted).toEqual([]);
    nativeFake.emit("onSpeechStart");
    nativeFake.emit("onResults", { text: "listo" });
    await expect(p).resolves.toBe("listo");
    await sweepDictationWavs({ skipWhileDictating: true });
    expect(fsState.deleted).toEqual(["file:///cache/dictation-777.wav"]);
  });
});

describe("el permiso de micrófono se pide antes de escuchar (tablet emulada, 2026-12-21)", () => {
  afterEach(() => {
    mic.result = "granted";
  });
  for (const answer of ["denied", "never"] as const) {
    it(`si la persona contesta «${answer}», avisa con el mismo código que la parte nativa y no abre el micrófono`, async () => {
      mic.result = answer;
      const events: VoiceEvent[] = [];
      await expect(startListening((e) => events.push(e))).resolves.toBeNull();
      expect(events).toEqual([{ type: "error", code: "E_PERMISSION_DENIED", message: "Microphone permission denied" }]);
      expect(nativeFake.startListening).not.toHaveBeenCalled();
    });
  }

  it("un no de antes no estorba al siguiente intento", async () => {
    mic.result = "denied";
    await startListening();
    mic.result = "granted";
    const { p } = await begin();
    nativeFake.emit("onResults", { text: "ahora sí" });
    await expect(p).resolves.toBe("ahora sí");
  });
});

describe("startListening (F1 M-4)", () => {
  it("un resultado normal resuelve con el texto y quita los oyentes", async () => {
    const events: VoiceEvent[] = [];
    const { p } = await begin((e) => events.push(e));
    nativeFake.emit("onSpeechStart");
    nativeFake.emit("onResults", { text: "hola mundo" });
    await expect(p).resolves.toBe("hola mundo");
    expect(events.map((e) => e.type)).toEqual(["start", "result"]);
    expect(nativeFake.listenerCount()).toBe(0);
  });

  it("el resultado que llega justo tras el fin de voz también vale (orden Android)", async () => {
    const { p } = await begin();
    nativeFake.emit("onSpeechEnd");
    nativeFake.emit("onResults", { text: "tarde pero válido" });
    await expect(p).resolves.toBe("tarde pero válido");
  });

  it("fin de voz sin resultado ni error: pasado el margen resuelve null y quita los oyentes", async () => {
    const events: VoiceEvent[] = [];
    const { p } = await begin((e) => events.push(e));
    nativeFake.emit("onSpeechEnd");
    vi.advanceTimersByTime(END_GRACE_MS + 1);
    await expect(p).resolves.toBeNull();
    expect(nativeFake.listenerCount()).toBe(0);
    // Un resultado tardío ya no alcanza a nadie: la sesión está muerta.
    nativeFake.emit("onResults", { text: "fantasma" });
    expect(events.map((e) => e.type)).toEqual(["end"]);
  });

  it("auditoría 2026-12-15 (MF6): un resultado que tarda 3 s tras el fin no se pierde", async () => {
    const { p } = await begin();
    nativeFake.emit("onSpeechEnd");
    vi.advanceTimersByTime(3000);
    nativeFake.emit("onResults", { text: "dictado largo sin red" });
    await expect(p).resolves.toBe("dictado largo sin red");
  });

  it("auditoría 2026-12-15 (MF6): un parcial tras el fin vuelve a abrir el margen", async () => {
    const { p } = await begin();
    nativeFake.emit("onSpeechEnd");
    vi.advanceTimersByTime(END_GRACE_MS - 100);
    nativeFake.emit("onPartialResults", { text: "sigue" });
    vi.advanceTimersByTime(END_GRACE_MS - 100);
    nativeFake.emit("onResults", { text: "sigue trabajando" });
    await expect(p).resolves.toBe("sigue trabajando");
  });

  it("un error resuelve null y quita los oyentes", async () => {
    const { p } = await begin();
    nativeFake.emit("onError", { code: "7", message: "sin coincidencia" });
    await expect(p).resolves.toBeNull();
    expect(nativeFake.listenerCount()).toBe(0);
  });
});

describe("arranque rechazado del reconocedor (pasada como usuario, 2026-12-16)", () => {
  beforeEach(() => {
    nativeFake.reset();
    nativeFake.startListening.mockReset();
  });

  it("el permiso denegado llega como error con su código, no como silencio", async () => {
    nativeFake.startListening.mockImplementationOnce(async () => {
      throw Object.assign(new Error("Microphone permission denied"), { code: "E_PERMISSION_DENIED" });
    });
    const events: VoiceEvent[] = [];
    const text = await startListening((e) => events.push(e), { handsFree: true });
    expect(text).toBeNull();
    expect(events).toContainEqual(expect.objectContaining({ type: "error", code: "E_PERMISSION_DENIED" }));
    expect(nativeFake.listenerCount()).toBe(0);
  });

  it("otro fallo de arranque sin código llega como E_START_FAILED", async () => {
    nativeFake.startListening.mockImplementationOnce(async () => {
      throw new Error("busy");
    });
    const events: VoiceEvent[] = [];
    expect(await startListening((e) => events.push(e))).toBeNull();
    expect(events).toContainEqual(expect.objectContaining({ type: "error", code: "E_START_FAILED", message: "busy" }));
  });
});

describe("el reconocedor del teléfono escucha en el idioma de NIDO (0.1.157)", () => {
  afterEach(() => {
    app.language = "es";
    app.onDeviceOnly = true;
    nativeFake.installedLanguages.mockImplementation(async () => null);
  });

  it("pide la variante descargada de ese idioma, no la del teléfono", async () => {
    app.language = "pt";
    nativeFake.installedLanguages.mockImplementation(async () => ["en-US", "pt-BR"]);
    const { p } = await begin();
    expect(nativeFake.startListening).toHaveBeenCalledWith(true, "pt-BR", false);
    nativeFake.emit("onResults", { text: "olá" });
    await expect(p).resolves.toBe("olá");
  });

  it("en el traductor cara a cara escucha en la lengua de quien habla", async () => {
    nativeFake.installedLanguages.mockImplementation(async () => ["es-US", "en-US"]);
    const p = startListening(undefined, { language: "en" });
    await vi.waitFor(() => expect(nativeFake.startListening).toHaveBeenCalledWith(true, "en-US", false));
    nativeFake.emit("onResults", { text: "hello" });
    await expect(p).resolves.toBe("hello");
  });

  it("si no la tiene, lo dice con su código y no abre el micrófono", async () => {
    nativeFake.installedLanguages.mockImplementation(async () => ["en-US"]);
    const events: VoiceEvent[] = [];
    await expect(startListening((e) => events.push(e))).resolves.toBeNull();
    expect(events).toEqual([expect.objectContaining({ type: "error", code: "E_LANGUAGE_NOT_INSTALLED" })]);
    expect(nativeFake.startListening).not.toHaveBeenCalled();
    expect(nativeFake.listenerCount()).toBe(0);
  });

  it("si no la tiene y la persona permite el servicio del sistema, escucha con él", async () => {
    app.onDeviceOnly = false;
    nativeFake.installedLanguages.mockImplementation(async () => ["en-US"]);
    const { p } = await begin();
    expect(nativeFake.startListening).toHaveBeenCalledWith(false, expect.stringMatching(/^es-/), true);
    nativeFake.emit("onResults", { text: "hola" });
    await expect(p).resolves.toBe("hola");
  });

  it("si Android no contesta qué tiene, se intenta igual", async () => {
    nativeFake.installedLanguages.mockImplementation(async () => {
      throw new Error("sin respuesta");
    });
    const { p } = await begin();
    expect(nativeFake.startListening).toHaveBeenCalledWith(true, expect.stringMatching(/^es-/), false);
    nativeFake.emit("onResults", { text: "hola" });
    await expect(p).resolves.toBe("hola");
  });
});
