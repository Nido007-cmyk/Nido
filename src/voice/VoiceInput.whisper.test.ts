/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.125 — «Whisper primero, Android de respaldo» (decisión del dueño).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const nativeFake = vi.hoisted(() => {
  type Listener = (event: never) => void;
  const listeners = new Map<string, Set<Listener>>();
  return {
    listeners,
    engineState: async () => "onDevice",
    isAvailable: async () => true,
    startListening: vi.fn(async () => {}),
    stopListening: vi.fn(async () => {}),
    startRecording: vi.fn(async () => {}),
    startRecordingHandsFree: vi.fn(async () => {}) as ReturnType<typeof vi.fn> | undefined,
    stopRecording: vi.fn(async () => ({ path: "file:///cache/dictation-1.wav", durationMs: 2000 })),
    addListener(name: string, listener: Listener) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(listener);
      return { remove: () => listeners.get(name)?.delete(listener) };
    },
    emit(name: string, event: unknown = {}) {
      for (const l of [...(listeners.get(name) ?? [])]) (l as (e: unknown) => void)(event);
    },
  };
});
vi.mock("./micPermission", () => ({ ensureMicPermission: async () => "granted" }));
vi.mock("expo-modules-core", () => ({ requireOptionalNativeModule: () => nativeFake }));
const env = vi.hoisted(() => ({
  modelSize: 147951465 as number | null,
  availBytes: 2000 * 1024 * 1024,
  transcript: "hola desde whisper" as string | Error,
  failures: null as { count: number; appVersion: string } | null,
  slow: null as { ids: string[]; appVersion: string } | null,
  /** VN-13: tamaño de cada modelo descargado por nombre de fichero (si no, todos miden modelSize). */
  sizes: null as Record<string, number> | null,
  totalRam: 3416 * 1024 * 1024,
  cacheFiles: [] as string[],
  deleted: [] as string[],
}));
vi.mock("../models/settings", () => ({
  getVoiceOnDeviceOnly: async () => true,
  getWhisperFailures: async () => env.failures,
  setWhisperFailures: async (r: { count: number; appVersion: string } | null) => {
    env.failures = r;
  },
  getWhisperSlow: async () => env.slow,
  setWhisperSlow: async (r: { ids: string[]; appVersion: string } | null) => {
    env.slow = r;
  },
}));
vi.mock("../security/backup", () => ({ APP_VERSION: "0.1.125" }));
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  cacheDirectory: "file:///cache/",
  getInfoAsync: async (p: string) => {
    if (env.sizes) {
      const hit = Object.entries(env.sizes).find(([name]) => p.endsWith(name));
      return hit ? { exists: true, size: hit[1] } : { exists: false };
    }
    return env.modelSize == null ? { exists: false } : { exists: true, size: env.modelSize };
  },
  readDirectoryAsync: async () => [...env.cacheFiles],
  deleteAsync: async (p: string) => {
    env.deleted.push(p);
  },
}));
vi.mock("../inference/ramBudget", () => ({
  readRamSnapshot: () => ({ totalRamBytes: env.totalRam, rssBytes: 0, availBytes: env.availBytes, lowMemThresholdBytes: 216 * 1024 * 1024 }),
}));
vi.mock("../i18n", () => ({ default: { language: "es" } }));
vi.mock("./whisperDictation", async (orig) => {
  const real = await orig<typeof import("./whisperDictation")>();
  return {
    ...real,
    transcribeWithWhisper: vi.fn(async () => {
      if (env.transcript instanceof Error) throw env.transcript;
      return env.transcript;
    }),
  };
});

import {
  cancelListening,
  HANDS_FREE_NO_SPEECH_MS,
  HANDS_FREE_SILENCE_MS,
  startListening,
  stopListening,
  voiceInputAvailability,
  type VoiceEvent,
} from "./VoiceInput";
import { transcribeWithWhisper } from "./whisperDictation";
import { at } from "../testing/at";

/** Espera a que el dictado arranque por uno de los dos motores (hay imports dinámicos por medio). */
const flush = () =>
  vi.waitFor(() => {
    if (nativeFake.startRecording.mock.calls.length + nativeFake.startListening.mock.calls.length === 0) throw new Error("aún no");
  });

beforeEach(() => {
  env.modelSize = 147951465;
  env.availBytes = 2000 * 1024 * 1024;
  env.transcript = "hola desde whisper";
  env.failures = null;
  env.slow = null;
  env.sizes = null;
  env.totalRam = 3416 * 1024 * 1024;
  env.cacheFiles = [];
  env.deleted = [];
  nativeFake.startRecording.mockImplementation(async () => {});
  nativeFake.stopRecording.mockImplementation(async () => ({ path: "file:///cache/dictation-1.wav", durationMs: 2000 }));
  nativeFake.listeners.clear();
  nativeFake.startListening.mockClear();
  nativeFake.startRecording.mockClear();
  nativeFake.startRecordingHandsFree = vi.fn(async () => {});
  nativeFake.stopRecording.mockClear();
  vi.mocked(transcribeWithWhisper).mockClear();
});

describe("0.1.125 — dictado: Whisper primero, Android de respaldo", () => {
  it("con el modelo descargado y memoria de sobra: graba, para, transcribe en el teléfono y devuelve el texto", async () => {
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e));
    await flush();
    expect(nativeFake.startRecording).toHaveBeenCalledTimes(1);
    expect(nativeFake.startListening).not.toHaveBeenCalled();
    const [path, maxMs] = nativeFake.startRecording.mock.calls[0] as unknown as [string, number];
    expect(path).toMatch(/^file:\/\/\/cache\/dictation-\d+\.wav$/);
    expect(maxMs).toBe(30_000);
    await stopListening();
    await expect(p).resolves.toBe("hola desde whisper");
    expect(events.map((e) => e.type)).toEqual(["start", "end", "transcribing", "result"]);
    expect(vi.mocked(transcribeWithWhisper).mock.calls[0][0]).toMatch(/^file:\/\/\/cache\/dictation-\d+\.wav$/);
    expect(vi.mocked(transcribeWithWhisper).mock.calls[0][1]).toMatchObject({ id: "whisper-base" });
    expect(vi.mocked(transcribeWithWhisper).mock.calls[0][2]).toMatchObject({ uiLanguage: "es" });
  });

  it("mientras transcribe se puede cortar: sin texto, sin respaldo y sin contar como fallo ni acierto", async () => {
    env.failures = { count: 1, appVersion: "0.1.125" };
    let given: AbortSignal | undefined;
    vi.mocked(transcribeWithWhisper).mockImplementationOnce(async (_path, _asset, opts) => {
      given = opts?.signal;
      await new Promise((r) => given?.addEventListener("abort", r));
      return "";
    });
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e));
    await flush();
    await stopListening();
    await vi.waitFor(() => expect(given).toBeDefined());
    await stopListening(); // otra parada no corta nada (H-7)
    expect(given?.aborted).toBe(false);
    await cancelListening();
    await expect(p).resolves.toBeNull();
    expect(given?.aborted).toBe(true);
    expect(events.map((e) => e.type)).toEqual(["start", "end", "transcribing"]);
    expect(nativeFake.startListening).not.toHaveBeenCalled();
    expect(env.failures).toEqual({ count: 1, appVersion: "0.1.125" });
    // Y la siguiente funciona.
    nativeFake.startRecording.mockClear();
    const again = startListening();
    await flush();
    await stopListening();
    await expect(again).resolves.toBe("hola desde whisper");
  });

  it("con el micrófono mudo no transcribe: borra el audio y dice que no oyó nada", async () => {
    nativeFake.stopRecording.mockImplementation(async () => ({ path: "file:///cache/dictation-1.wav", durationMs: 2000, peak: 4 }));
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e));
    await flush();
    await stopListening();
    await expect(p).resolves.toBeNull();
    expect(events).toEqual([{ type: "start" }, { type: "end" }, { type: "result", text: "" }]);
    expect(transcribeWithWhisper).not.toHaveBeenCalled();
    expect(env.deleted).toHaveLength(1);
  });

  it("V-4: parar mientras la sesión aún arranca deja la marca y la grabación nunca empieza", async () => {
    const p = startListening();
    let settled: unknown = "pendiente";
    void p.then((v) => {
      settled = v;
    });
    await stopListening();
    await new Promise((r) => setTimeout(r, 300));
    expect(nativeFake.startRecording).not.toHaveBeenCalled();
    expect(settled).toBeNull();
  });

  it("V-14: cancelar mientras se prepara la transcripción la para: no se transcribe y el audio se borra", async () => {
    let releaseStop: (() => void) | null = null;
    nativeFake.stopRecording.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseStop = () => resolve({ path: "file:///cache/dictation-1.wav", durationMs: 2000 });
        }),
    );
    const p = startListening();
    await flush();
    await stopListening();
    await cancelListening();
    releaseStop!();
    await expect(p).resolves.toBeNull();
    expect(transcribeWithWhisper).not.toHaveBeenCalled();
    expect(env.deleted.length).toBeGreaterThan(0);
  });

  it("al llegar al tope de 30 s para sola y transcribe", async () => {
    const p = startListening();
    await flush();
    nativeFake.emit("onRecordLimit");
    await expect(p).resolves.toBe("hola desde whisper");
    expect(nativeFake.stopRecording).toHaveBeenCalledTimes(1);
  });

  it("si no se dijo nada, resuelve null", async () => {
    env.transcript = "";
    const p = startListening();
    await flush();
    await stopListening();
    await expect(p).resolves.toBeNull();
  });

  it("si Whisper no cabe en la memoria de ahora, usa el reconocedor de Android", async () => {
    env.availBytes = 300 * 1024 * 1024;
    const p = startListening();
    await flush();
    expect(nativeFake.startRecording).not.toHaveBeenCalled();
    expect(nativeFake.startListening).toHaveBeenCalledTimes(1);
    nativeFake.emit("onResults", { text: "desde android" });
    await expect(p).resolves.toBe("desde android");
  });

  it("sin el modelo descargado (o a medias), usa el reconocedor de Android", async () => {
    env.modelSize = 1000;
    const p = startListening();
    await flush();
    expect(nativeFake.startRecording).not.toHaveBeenCalled();
    expect(nativeFake.startListening).toHaveBeenCalledTimes(1);
    nativeFake.emit("onResults", { text: "android" });
    await expect(p).resolves.toBe("android");
  });

  it("con Whisper descargado el dictado está disponible y es en el teléfono", async () => {
    await expect(voiceInputAvailability()).resolves.toEqual({ available: true, onDevice: true });
  });

  // ---- Auditoría de la casa sobre el PR #422 ----

  it("E-1: si la transcripción de Whisper falla, cae al reconocedor de Android, anota el fallo y borra el audio", async () => {
    env.transcript = new Error("initWhisper failed");
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e));
    await flush();
    await stopListening();
    await vi.waitFor(() => {
      if (nativeFake.startListening.mock.calls.length === 0) throw new Error("aún no");
    });
    nativeFake.emit("onResults", { text: "desde android" });
    await expect(p).resolves.toBe("desde android");
    expect(events.map((e) => e.type)).toEqual(["start", "end", "transcribing", "fallback", "result"]);
    expect(events.find((e) => e.type === "fallback")).toMatchObject({ stage: "transcribe" });
    expect(env.failures).toEqual({ count: 1, appVersion: "0.1.125" });
    // Se borra la URI file:// que creó la sesión (la que deleteAsync acepta).
    expect(env.deleted.some((d) => /^file:\/\/\/cache\/dictation-\d+\.wav$/.test(d))).toBe(true);
  });

  it("E-1: si la grabación de Whisper no arranca, cae al reconocedor de Android en la misma pulsación", async () => {
    nativeFake.startRecording.mockImplementation(async () => {
      throw Object.assign(new Error("AudioRecord not initialized"), { code: "E_RECORD_FAILED" });
    });
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e));
    await vi.waitFor(() => {
      if (nativeFake.startListening.mock.calls.length === 0) throw new Error("aún no");
    });
    nativeFake.emit("onResults", { text: "android" });
    await expect(p).resolves.toBe("android");
    expect(events[0]).toMatchObject({ type: "fallback", stage: "record" });
    expect(env.failures?.count).toBe(1);
    // El WAV que se iba a grabar no queda en la caché.
    expect(env.deleted.some((d) => /dictation-\d+\.wav$/.test(d))).toBe(true);
  });

  it("E-1: sin permiso de micrófono no hay respaldo posible (Android también lo necesita) ni se cuenta como fallo de Whisper", async () => {
    nativeFake.startRecording.mockImplementation(async () => {
      throw Object.assign(new Error("Microphone permission denied"), { code: "E_PERMISSION_DENIED" });
    });
    const events: VoiceEvent[] = [];
    await expect(startListening((e) => events.push(e))).resolves.toBeNull();
    expect(nativeFake.startListening).not.toHaveBeenCalled();
    expect(events).toEqual([{ type: "error", code: "E_PERMISSION_DENIED", message: "Microphone permission denied" }]);
    expect(env.failures).toBeNull();
  });

  it("E-1: con dos fallos seguidos en esta versión, el dictado va directo al reconocedor de Android", async () => {
    env.failures = { count: 2, appVersion: "0.1.125" };
    const p = startListening();
    await flush();
    expect(nativeFake.startRecording).not.toHaveBeenCalled();
    expect(nativeFake.startListening).toHaveBeenCalledTimes(1);
    nativeFake.emit("onResults", { text: "android" });
    await expect(p).resolves.toBe("android");
  });

  it("E-1: los fallos de otra versión de la app no apartan a Whisper, y un éxito los borra", async () => {
    env.failures = { count: 5, appVersion: "0.1.124" };
    const p = startListening();
    await flush();
    expect(nativeFake.startRecording).toHaveBeenCalledTimes(1);
    await stopListening();
    await expect(p).resolves.toBe("hola desde whisper");
    expect(env.failures).toBeNull();
  });

  it("E-2: si stopRecording falla, el audio se borra igual y la sesión cae a Android", async () => {
    nativeFake.stopRecording.mockImplementation(async () => {
      throw new Error("stop failed");
    });
    const p = startListening();
    await flush();
    await stopListening();
    await vi.waitFor(() => {
      if (nativeFake.startListening.mock.calls.length === 0) throw new Error("aún no");
    });
    expect(env.deleted.some((d) => /dictation-\d+\.wav$/.test(d))).toBe(true);
    nativeFake.emit("onResults", { text: "android" });
    await expect(p).resolves.toBe("android");
  });

  it("E-2: al empezar un dictado se barren los WAV que quedaron de una sesión cortada (y nada más)", async () => {
    env.cacheFiles = ["dictation-111.wav", "dictation-222.wav", "export.json", "prompt-cache"];
    const p = startListening();
    await flush();
    expect(env.deleted).toEqual(["file:///cache/dictation-111.wav", "file:///cache/dictation-222.wav"]);
    await stopListening();
    await p;
  });
});

describe("0.1.128 — auditoría profunda (H-1, H-6, H-7)", () => {
  it("H-1: si al transcribir Whisper ya no cabe en la memoria de ahora, no transcribe: borra el audio y cae a Android sin contarlo como fallo", async () => {
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e));
    await flush();
    expect(nativeFake.startRecording).toHaveBeenCalledTimes(1);
    // Mientras se graba, otro modelo se ha cargado: ya no hay sitio.
    env.availBytes = 300 * 1024 * 1024;
    await stopListening();
    await vi.waitFor(() => {
      if (nativeFake.startListening.mock.calls.length === 0) throw new Error("aún no");
    });
    expect(transcribeWithWhisper).not.toHaveBeenCalled();
    expect(env.deleted.some((d) => /^file:\/\/\/cache\/dictation-\d+\.wav$/.test(d))).toBe(true);
    nativeFake.emit("onResults", { text: "desde android" });
    await expect(p).resolves.toBe("desde android");
    expect(events.map((e) => e.type)).toEqual(["start", "end", "fallback", "result"]);
    expect(events.find((e) => e.type === "fallback")).toMatchObject({ stage: "memory" });
    expect(env.failures).toBeNull();
  });

  it("H-1: con memoria de sobra al transcribir, la puerta vuelve a pasar y transcribe", async () => {
    const p = startListening();
    await flush();
    await stopListening();
    await expect(p).resolves.toBe("hola desde whisper");
    expect(transcribeWithWhisper).toHaveBeenCalledTimes(1);
  });

  it("H-6: si el nativo avisa de que el hilo no cerró el WAV, el audio se borra y la sesión cae a Android (sin transcribir un WAV sin cabecera)", async () => {
    nativeFake.stopRecording.mockImplementation(async () => {
      throw Object.assign(new Error("Recording thread did not finish in time"), { code: "E_RECORD_NOT_FINISHED" });
    });
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e));
    await flush();
    await stopListening();
    await vi.waitFor(() => {
      if (nativeFake.startListening.mock.calls.length === 0) throw new Error("aún no");
    });
    expect(transcribeWithWhisper).not.toHaveBeenCalled();
    expect(env.deleted.some((d) => /dictation-\d+\.wav$/.test(d))).toBe(true);
    nativeFake.emit("onResults", { text: "android" });
    await expect(p).resolves.toBe("android");
    expect(events.find((e) => e.type === "fallback")).toMatchObject({ stage: "record" });
  });

  it("H-7: una segunda sesión mientras la primera graba resuelve null y no pisa la primera, que para y transcribe bien", async () => {
    const first = startListening();
    await flush();
    await expect(startListening()).resolves.toBeNull();
    expect(nativeFake.startRecording).toHaveBeenCalledTimes(1);
    await stopListening();
    await expect(first).resolves.toBe("hola desde whisper");
    expect(nativeFake.stopRecording).toHaveBeenCalledTimes(1);
    // Acabada la primera, una nueva sesión arranca con normalidad.
    const again = startListening();
    await vi.waitFor(() => {
      if (nativeFake.startRecording.mock.calls.length < 2) throw new Error("aún no");
    });
    await stopListening();
    await expect(again).resolves.toBe("hola desde whisper");
  });

  it("H-7: dos paradas seguidas no transcriben dos veces", async () => {
    const p = startListening();
    await flush();
    await stopListening();
    await stopListening();
    await expect(p).resolves.toBe("hola desde whisper");
    expect(nativeFake.stopRecording).toHaveBeenCalledTimes(1);
    expect(transcribeWithWhisper).toHaveBeenCalledTimes(1);
  });

  it("H-6: el nativo espera a que el hilo cierre el WAV (cerrojo por grabación) y rechaza si no termina; un hilo viejo no apaga una grabación nueva", () => {
    const kt = readFileSync(
      join(__dirname, "..", "..", "modules", "voice-input", "android", "src", "main", "java", "expo", "modules", "voiceinput", "VoiceInputModule.kt"),
      "utf8",
    );
    expect(kt).not.toMatch(/thread\.join\(3000\)/);
    expect(kt).not.toMatch(/@Volatile private var recording\b/);
    const stop = kt.slice(kt.indexOf('AsyncFunction("stopRecording")'), kt.indexOf('AsyncFunction("isAvailable")'));
    expect(stop).toContain("current.finished.await(STOP_WAIT_MS, TimeUnit.MILLISECONDS)");
    expect(stop).toContain('promise.reject("E_RECORD_NOT_FINISHED"');
    // La cuenta atrás del cerrojo va DESPUÉS de escribir la cabecera y cerrar.
    const fin = kt.slice(kt.indexOf("writeWavHeader(out, dataBytes, rate)"));
    expect(at(fin, "out.close()")).toBeLessThan(at(fin, "rec.finished.countDown()"));
    expect(kt).toContain("while (rec.active.get())");
  });
});

describe("modo conversación (manos libres): la escucha termina sola", () => {
  const started = () =>
    vi.waitFor(() => {
      if ((nativeFake.startRecordingHandsFree?.mock.calls.length ?? 0) + nativeFake.startListening.mock.calls.length === 0) throw new Error("aún no");
    });

  it("graba con el detector de fin de frase: al callar, para sola y transcribe", async () => {
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e), { handsFree: true });
    await started();
    expect(nativeFake.startRecording).not.toHaveBeenCalled();
    const [path, maxMs, silenceMs, noSpeechMs] = nativeFake.startRecordingHandsFree!.mock.calls[0] as [string, number, number, number];
    expect(path).toMatch(/^file:\/\/\/cache\/dictation-\d+\.wav$/);
    expect([maxMs, silenceMs, noSpeechMs]).toEqual([30_000, HANDS_FREE_SILENCE_MS, HANDS_FREE_NO_SPEECH_MS]);
    nativeFake.emit("onRecordSilence");
    await expect(p).resolves.toBe("hola desde whisper");
    expect(events.map((e) => e.type)).toEqual(["start", "end", "transcribing", "result"]);
    expect(nativeFake.listeners.get("onRecordSilence")?.size ?? 0).toBe(0);
  });

  it("si nadie habla: avisa «noSpeech», borra el audio y no transcribe", async () => {
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e), { handsFree: true });
    await started();
    nativeFake.emit("onRecordNoSpeech");
    await expect(p).resolves.toBeNull();
    expect(transcribeWithWhisper).not.toHaveBeenCalled();
    expect(nativeFake.stopRecording).toHaveBeenCalledTimes(1);
    expect(env.deleted.some((d) => /dictation-\d+\.wav$/.test(d))).toBe(true);
    expect(events.map((e) => e.type)).toEqual(["start", "noSpeech"]);
  });

  it("cancelar: para sin transcribir, borra el audio y deja libre el dictado", async () => {
    const p = startListening(undefined, { handsFree: true });
    await started();
    await cancelListening();
    await expect(p).resolves.toBeNull();
    expect(transcribeWithWhisper).not.toHaveBeenCalled();
    expect(env.deleted.some((d) => /dictation-\d+\.wav$/.test(d))).toBe(true);
    // Lo que llegue después ya no cuenta.
    nativeFake.emit("onRecordSilence");
    expect(transcribeWithWhisper).not.toHaveBeenCalled();
  });

  it("el dictado normal no usa el detector", async () => {
    const p = startListening();
    await flush();
    expect(nativeFake.startRecordingHandsFree).not.toHaveBeenCalled();
    nativeFake.emit("onRecordSilence");
    await stopListening();
    await expect(p).resolves.toBe("hola desde whisper");
    expect(nativeFake.stopRecording).toHaveBeenCalledTimes(1);
  });

  it("con el reconocedor de Android, «nadie habló» es noSpeech y no un error", async () => {
    env.modelSize = null;
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e), { handsFree: true });
    await started();
    nativeFake.emit("onError", { code: "6", message: "No speech input" });
    await expect(p).resolves.toBeNull();
    expect(events).toEqual([{ type: "noSpeech" }]);
  });

  it("en el dictado normal, el mismo fallo de Android sigue siendo un error", async () => {
    env.modelSize = null;
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e));
    await flush();
    nativeFake.emit("onError", { code: "7", message: "No speech match" });
    await expect(p).resolves.toBeNull();
    expect(events[0]).toMatchObject({ type: "error", code: "7" });
  });

  it("sin la grabación que para sola (módulo viejo), el modo usa el reconocedor de Android", async () => {
    nativeFake.startRecordingHandsFree = undefined;
    const p = startListening(undefined, { handsFree: true });
    await started();
    expect(nativeFake.startRecording).not.toHaveBeenCalled();
    nativeFake.emit("onResults", { text: "desde android" });
    await expect(p).resolves.toBe("desde android");
  });

  it("el nativo para la grabación con el detector y avisa con onRecordSilence y onRecordNoSpeech", () => {
    const kt = readFileSync(
      join(__dirname, "..", "..", "modules", "voice-input", "android", "src", "main", "java", "expo", "modules", "voiceinput", "VoiceInputModule.kt"),
      "utf8",
    );
    expect(kt).toContain('AsyncFunction("startRecordingHandsFree")');
    expect(kt).toContain('"onRecordSilence", "onRecordNoSpeech"');
    expect(kt).toContain("heard = vad.feed(buf, n)");
    // El aviso sale DESPUÉS de cerrar el WAV: stopRecording lo entrega al instante.
    const fin = kt.slice(kt.indexOf("writeWavHeader(out, dataBytes, rate)"));
    expect(at(fin, "rec.finished.countDown()")).toBeLessThan(at(fin, 'sendEvent("onRecordSilence"'));
  });
});

describe("cortar mientras la escucha arranca (auditoría en solo lectura, 2026-12-16)", () => {
  it("cancelar antes de que exista la sesión de Whisper: no se graba nada", async () => {
    const p = startListening(undefined, { handsFree: true });
    // Aún en las comprobaciones de arranque (imports dinámicos por medio).
    await cancelListening();
    await expect(p).resolves.toBeNull();
    expect(nativeFake.startRecordingHandsFree).not.toHaveBeenCalled();
    expect(nativeFake.startListening).not.toHaveBeenCalled();
  });

  it("cancelar mientras la grabación arranca: se para al empezar y su audio se borra", async () => {
    let release: () => void = () => {};
    nativeFake.startRecordingHandsFree = vi.fn(
      () =>
        new Promise<void>((r) => {
          release = r;
        }),
    );
    const p = startListening(undefined, { handsFree: true });
    await vi.waitFor(() => expect(nativeFake.startRecordingHandsFree).toHaveBeenCalledTimes(1));
    const [wav] = nativeFake.startRecordingHandsFree!.mock.calls[0] as unknown as [string];
    await cancelListening();
    await expect(p).resolves.toBeNull();
    nativeFake.stopRecording.mockClear();
    env.deleted = [];
    release();
    await vi.waitFor(() => expect(nativeFake.stopRecording).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(env.deleted).toContain(wav));
    expect(transcribeWithWhisper).not.toHaveBeenCalled();
  });

  it("un silencio que llega justo al arrancar no se confunde con cancelar: se transcribe", async () => {
    let release: () => void = () => {};
    nativeFake.startRecordingHandsFree = vi.fn(
      () =>
        new Promise<void>((r) => {
          release = r;
        }),
    );
    const p = startListening(undefined, { handsFree: true });
    await vi.waitFor(() => expect(nativeFake.startRecordingHandsFree).toHaveBeenCalledTimes(1));
    nativeFake.emit("onRecordSilence");
    release();
    await expect(p).resolves.toBe("hola desde whisper");
  });

  it("con el reconocedor de Android: cancelar mientras arranca lo para al empezar", async () => {
    env.modelSize = null;
    let release: () => void = () => {};
    nativeFake.startListening.mockImplementationOnce(
      () =>
        new Promise<void>((r) => {
          release = r;
        }),
    );
    nativeFake.stopListening.mockClear();
    const p = startListening(undefined, { handsFree: true });
    await vi.waitFor(() => expect(nativeFake.startListening).toHaveBeenCalledTimes(1));
    await cancelListening();
    release();
    await expect(p).resolves.toBeNull();
    // Uno del cancel (sin nada que parar aún) y otro al terminar de arrancar.
    expect(nativeFake.stopListening).toHaveBeenCalledTimes(2);
  });
});

describe("auditoría del 23 dic: el dictado de NIDO no se aparta sin culpa (VN-13, VN-16, VN-17)", () => {
  const SMALL = "models/whisper-small-q5_1.bin";
  const BASE = "models/whisper-base.bin";

  it("VN-13: si el modelo grande no acaba a tiempo, la misma grabación se transcribe con el base y no cuenta como fallo", async () => {
    const { WhisperTimeoutError } = await vi.importActual<typeof import("./whisperDictation")>("./whisperDictation");
    env.sizes = { [SMALL]: 190085487, [BASE]: 147951465 };
    env.totalRam = 6 * 1024 ** 3;
    vi.mocked(transcribeWithWhisper).mockImplementation(async (_p, asset) => {
      if (asset.id === "whisper-small-q5") throw new WhisperTimeoutError();
      return "dicho con el base";
    });
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e));
    await flush();
    await stopListening();
    await expect(p).resolves.toBe("dicho con el base");
    const calls = vi.mocked(transcribeWithWhisper).mock.calls;
    expect(calls.map((c) => c[1].id)).toEqual(["whisper-small-q5", "whisper-base"]);
    // La primera no borra el audio: lo usa la segunda.
    expect(calls[0][2]).toMatchObject({ keepWav: true });
    expect(calls[0][0]).toBe(calls[1][0]);
    expect(events.some((e) => e.type === "fallback")).toBe(false);
    expect(nativeFake.startListening).not.toHaveBeenCalled();
    expect(env.failures).toBeNull();
    expect(env.slow).toEqual({ ids: ["whisper-small-q5"], appVersion: "0.1.125" });
    // La siguiente vez dicta directamente con el base.
    vi.mocked(transcribeWithWhisper).mockClear();
    const again = startListening();
    await vi.waitFor(() => {
      if (nativeFake.startRecording.mock.calls.length < 2) throw new Error("aún no");
    });
    await stopListening();
    await expect(again).resolves.toBe("dicho con el base");
    expect(vi.mocked(transcribeWithWhisper).mock.calls.map((c) => c[1].id)).toEqual(["whisper-base"]);
    vi.mocked(transcribeWithWhisper).mockImplementation(async () => {
      if (env.transcript instanceof Error) throw env.transcript;
      return env.transcript;
    });
  });

  it("VN-13: con el modelo grande solo, el tope sigue contando como fallo (no hay otro al que volver)", async () => {
    const { WhisperTimeoutError } = await vi.importActual<typeof import("./whisperDictation")>("./whisperDictation");
    env.sizes = { [SMALL]: 190085487 };
    env.totalRam = 6 * 1024 ** 3;
    env.transcript = new WhisperTimeoutError();
    const p = startListening();
    await flush();
    await stopListening();
    await vi.waitFor(() => {
      if (nativeFake.startListening.mock.calls.length === 0) throw new Error("aún no");
    });
    nativeFake.emit("onResults", { text: "android" });
    await expect(p).resolves.toBe("android");
    expect(env.failures?.count).toBe(1);
  });

  it("VN-16: sin memoria para Whisper, el aviso de idioma sabe que el dictado de NIDO está descargado", async () => {
    env.availBytes = 100 * 1024 * 1024;
    nativeFake.startListening.mockImplementationOnce(async () => {
      throw Object.assign(new Error("no language"), { code: "E_LANGUAGE_NOT_INSTALLED" });
    });
    const events: VoiceEvent[] = [];
    await expect(startListening((e) => events.push(e))).resolves.toBeNull();
    expect(events.find((e) => e.type === "error")).toMatchObject({ code: "E_LANGUAGE_NOT_INSTALLED", whisperHeld: "memory" });
  });

  it("VN-16: apartado por dos fallos, el aviso lo dice; sin Whisper descargado, no hay nada que decir", async () => {
    env.failures = { count: 2, appVersion: "0.1.125" };
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e));
    await vi.waitFor(() => {
      if (nativeFake.startListening.mock.calls.length === 0) throw new Error("aún no");
    });
    nativeFake.emit("onError", { code: "13", message: "language not supported" });
    await expect(p).resolves.toBeNull();
    expect(events.find((e) => e.type === "error")).toMatchObject({ code: "13", whisperHeld: "suspended" });
    env.failures = null;
    env.modelSize = null;
    const plain: VoiceEvent[] = [];
    const q = startListening((e) => plain.push(e));
    await vi.waitFor(() => {
      if (nativeFake.startListening.mock.calls.length < 2) throw new Error("aún no");
    });
    nativeFake.emit("onError", { code: "13", message: "language not supported" });
    await expect(q).resolves.toBeNull();
    expect(plain.find((e) => e.type === "error")).not.toHaveProperty("whisperHeld");
  });

  it("VN-17: sin espacio para grabar, cae al reconocedor del teléfono, avisa y no aparta Whisper", async () => {
    nativeFake.startRecording.mockImplementation(async () => {
      throw Object.assign(new Error("Not enough free space to record"), { code: "E_NO_SPACE" });
    });
    const events: VoiceEvent[] = [];
    const p = startListening((e) => events.push(e));
    await vi.waitFor(() => {
      if (nativeFake.startListening.mock.calls.length === 0) throw new Error("aún no");
    });
    nativeFake.emit("onResults", { text: "android" });
    await expect(p).resolves.toBe("android");
    expect(events[0]).toMatchObject({ type: "fallback", stage: "noSpace" });
    expect(env.failures).toBeNull();
  });

  it("VN-17: una grabación que muere a medias (disco lleno u otra causa del nativo) no cuenta como fallo de Whisper", async () => {
    for (const code of ["E_NO_SPACE", "E_RECORD"]) {
      const events: VoiceEvent[] = [];
      const calls = nativeFake.startListening.mock.calls.length;
      const p = startListening((e) => events.push(e));
      await vi.waitFor(() => {
        if (nativeFake.startRecording.mock.calls.length === 0) throw new Error("aún no");
      });
      await vi.waitFor(() => {
        if (!events.some((e) => e.type === "start")) throw new Error("aún no");
      });
      nativeFake.emit("onRecordError", { message: "write failed: ENOSPC (No space left on device)", code });
      await vi.waitFor(() => {
        if (nativeFake.startListening.mock.calls.length === calls) throw new Error("aún no");
      });
      nativeFake.emit("onResults", { text: "android" });
      await expect(p).resolves.toBe("android");
      expect(events.find((e) => e.type === "fallback")).toMatchObject({ stage: code === "E_NO_SPACE" ? "noSpace" : "record" });
      expect(env.failures, code).toBeNull();
      nativeFake.startRecording.mockClear();
    }
  });
});
