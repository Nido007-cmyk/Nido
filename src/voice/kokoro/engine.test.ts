/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it, vi } from "vitest";
import {
  KOKORO_IDLE_UNLOAD_MS,
  KOKORO_LIVE_MARGIN_BYTES,
  KOKORO_MEMORY_BYTES,
  KokoroEngine,
  kokoroFitsNow,
  kokoroLangFor,
  kokoroModelAsset,
  kokoroVoiceAsset,
  kokoroVoiceAssets,
  remainingTextAfter,
  type KokoroDeps,
  type KokoroNative,
} from "./engine";
import type { CatalogModel } from "../../models/manifest";

type Listener = (e: { requestId?: string; message?: string }) => void;

function fakeNative() {
  const listeners = new Map<string, Listener[]>();
  const native = {
    load: vi.fn(async (_p: string) => {}),
    isLoaded: vi.fn(async () => true),
    speak: vi.fn(async (_id: string, _u: number[][], _v: string, _s: number) => {}),
    stop: vi.fn(async () => {}),
    unload: vi.fn(async () => {}),
    addListener: vi.fn((name: string, l: Listener) => {
      listeners.set(name, [...(listeners.get(name) ?? []), l]);
      return { remove: () => {} };
    }),
  };
  const emit = (name: string, e: { requestId?: string; message?: string }) => listeners.get(name)?.forEach((l) => l(e));
  return { native: native as unknown as KokoroNative & typeof native, emit };
}

const plenty = { totalRamBytes: 8e9, rssBytes: 1e8, availBytes: 3e9, lowMemThresholdBytes: 2e8 };

function setup(over: Partial<KokoroDeps> = {}, sizes?: Record<string, number | null>) {
  const { native, emit } = fakeNative();
  const timers: { fn: () => void; ms: number }[] = [];
  const deps: KokoroDeps = {
    native: () => native,
    pathOf: (a: CatalogModel) => `/data/${a.filename}`,
    sizeOf: async (a: CatalogModel) => (sizes && a.id in sizes ? sizes[a.id] : a.sizeBytes),
    assertTrusted: vi.fn(async () => {}),
    ramSnapshot: () => plenty,
    toUtterances: vi.fn(async () => [[50, 156, 57, 54, 43]]),
    setTimer: (fn, ms) => {
      const t = { fn, ms };
      timers.push(t);
      return t;
    },
    clearTimer: (h) => {
      const i = timers.indexOf(h as (typeof timers)[number]);
      if (i >= 0) timers.splice(i, 1);
    },
    ...over,
  };
  return { engine: new KokoroEngine(deps), native, emit, deps, timers };
}

describe("voz Kokoro: el catálogo", () => {
  it("trae el modelo y una voz por idioma", () => {
    expect(kokoroModelAsset()?.kind).toBe("tts");
    expect(kokoroVoiceAssets().map((v) => v.id)).toEqual(["kokoro-voice-es", "kokoro-voice-en", "kokoro-voice-pt"]);
    expect(kokoroVoiceAsset("pt")?.kind).toBe("voice");
  });

  it("idioma de lectura: es, en o pt; otro, ninguno", () => {
    expect(kokoroLangFor("es-MX")).toBe("es");
    expect(kokoroLangFor("pt")).toBe("pt");
    expect(kokoroLangFor("fr")).toBeNull();
    expect(kokoroLangFor(undefined)).toBeNull();
  });
});

describe("voz Kokoro: ¿cabe ahora?", () => {
  const need = KOKORO_MEMORY_BYTES + KOKORO_LIVE_MARGIN_BYTES;
  it("hace falta la memoria medida libre por encima del umbral y del margen", () => {
    expect(kokoroFitsNow({ totalRamBytes: 4e9, rssBytes: 0, availBytes: need + 100, lowMemThresholdBytes: 100 }, 1, false)).toBe(true);
    expect(kokoroFitsNow({ totalRamBytes: 4e9, rssBytes: 0, availBytes: need + 99, lowMemThresholdBytes: 100 }, 1, false)).toBe(false);
  });
  it("sin lectura de memoria no se arriesga, salvo que ya esté abierto", () => {
    expect(kokoroFitsNow(null, 1, false)).toBe(false);
    expect(kokoroFitsNow({ totalRamBytes: 4e9, rssBytes: 0 }, 1, false)).toBe(false);
    expect(kokoroFitsNow(null, 1, true)).toBe(true);
  });
});

describe("voz Kokoro: el motor", () => {
  it("lee con el modelo y la voz del idioma, y avisa una vez al acabar", async () => {
    const { engine, native, emit, deps } = setup();
    const onEnd = vi.fn();
    expect(await engine.speak("Hola", "es", onEnd)).toEqual({ started: true });
    expect(deps.assertTrusted).toHaveBeenCalledTimes(2);
    expect(native.load).toHaveBeenCalledWith("/data/models/kokoro-v1.0-fp16.onnx");
    const [id, utts, voicePath, speed] = native.speak.mock.calls[0];
    expect(utts).toEqual([[50, 156, 57, 54, 43]]);
    expect(voicePath).toBe("/data/models/kokoro-voice-ef_dora.bin");
    expect(speed).toBe(1);
    emit("onKokoroDone", { requestId: "otra" });
    expect(onEnd).not.toHaveBeenCalled();
    emit("onKokoroDone", { requestId: id });
    emit("onKokoroStopped", { requestId: id });
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(engine.isSpeaking()).toBe(false);
  });

  it("no abre el modelo otra vez para la siguiente lectura", async () => {
    const { engine, native } = setup();
    await engine.speak("Uno", "es", () => {});
    await engine.speak("Dos", "en", () => {});
    expect(native.load).toHaveBeenCalledTimes(1);
    expect(native.speak.mock.calls[1][2]).toBe("/data/models/kokoro-voice-af_heart.bin");
  });

  it("una lectura nueva cierra la anterior", async () => {
    const { engine } = setup();
    const first = vi.fn();
    await engine.speak("Uno", "es", first);
    await engine.speak("Dos", "es", () => {});
    expect(first).toHaveBeenCalledTimes(1);
  });

  it("sin modelo, sin voz, sin módulo, sin memoria o sin confianza, no empieza y no llama a onEnd", async () => {
    const onEnd = vi.fn();
    expect(await setup({}, { "kokoro-82m-fp16": null }).engine.speak("Hola", "es", onEnd)).toEqual({ started: false, reason: "no-model" });
    expect(await setup({}, { "kokoro-voice-es": 1000 }).engine.speak("Hola", "es", onEnd)).toEqual({ started: false, reason: "no-voice" });
    expect(await setup({ native: () => null }).engine.speak("Hola", "es", onEnd)).toEqual({ started: false, reason: "no-native" });
    expect(await setup({ ramSnapshot: () => null }).engine.speak("Hola", "es", onEnd)).toEqual({ started: false, reason: "no-memory" });
    const bad = setup({ assertTrusted: vi.fn(async () => Promise.reject(new Error("no"))) });
    expect(await bad.engine.speak("Hola", "es", onEnd)).toEqual({ started: false, reason: "untrusted" });
    expect(bad.native.load).not.toHaveBeenCalled();
    expect(await setup().engine.speak("Hola", "fr" as never, onEnd)).toEqual({ started: false, reason: "no-voice" });
    expect(await setup().engine.speak("Hola", null, onEnd)).toEqual({ started: false, reason: "no-language" });
    expect(await setup({ toUtterances: async () => [] }).engine.speak("...", "es", onEnd)).toEqual({
      started: false,
      reason: "nothing-to-say",
    });
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("parar mientras se prepara: no suena nada y no llama a onEnd", async () => {
    let release: (u: number[][]) => void = () => {};
    const { engine, native } = setup({ toUtterances: vi.fn(() => new Promise<number[][]>((r) => (release = r))) });
    const onEnd = vi.fn();
    const pending = engine.speak("Una respuesta larga", "es", onEnd);
    await new Promise((r) => setTimeout(r, 0));
    await engine.stop();
    release([[50, 156]]);
    expect(await pending).toEqual({ started: false, reason: "cancelled" });
    expect(native.speak).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("otra lectura que llega mientras la primera se prepara la deja sin sonar", async () => {
    const releases: Array<(u: number[][]) => void> = [];
    const { engine, native } = setup({ toUtterances: vi.fn(() => new Promise<number[][]>((r) => releases.push(r))) });
    const first = engine.speak("Uno", "es", () => {});
    await new Promise((r) => setTimeout(r, 0));
    const second = engine.speak("Dos", "es", () => {});
    await new Promise((r) => setTimeout(r, 0));
    releases.forEach((r) => r([[50, 156]]));
    expect(await first).toEqual({ started: false, reason: "cancelled" });
    expect(await second).toEqual({ started: true });
    expect(native.speak).toHaveBeenCalledTimes(1);
  });

  it("tras dos fallos seguidos se aparta hasta reiniciar la app", async () => {
    const { engine, native, emit } = setup();
    native.load.mockRejectedValueOnce(new Error("oom"));
    expect(await engine.speak("Hola", "es", () => {})).toEqual({ started: false, reason: "load-failed" });
    expect(await engine.speak("Hola", "es", () => {})).toEqual({ started: true });
    emit("onKokoroError", { requestId: native.speak.mock.calls[0][0], message: "boom" });
    expect(await engine.speak("Hola", "es", () => {})).toEqual({ started: false, reason: "suspended" });
  });

  it("parar cierra la lectura aunque el aviso del nativo no llegue", async () => {
    const { engine, native } = setup();
    const onEnd = vi.fn();
    await engine.speak("Hola", "es", onEnd);
    await engine.stop();
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(native.stop).toHaveBeenCalled();
  });

  it("si el nativo muere sin avisar, el vigilante cierra la lectura y el manos libres no se cuelga", async () => {
    const { engine, native, timers } = setup();
    const onEnd = vi.fn();
    await engine.speak("Hola", "es", onEnd);
    expect(engine.isSpeaking()).toBe(true);
    // La lectura de prueba trae 5 marcas a velocidad 1: cota de 121.250 ms.
    const watchdog = timers.find((t) => t.ms === 121_250);
    expect(watchdog).toBeDefined();
    watchdog!.fn();
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(engine.isSpeaking()).toBe(false);
    expect(native.stop).toHaveBeenCalled();
  });

  it("si el aviso del nativo llega, el vigilante se retira y no cierra dos veces", async () => {
    const { engine, native, emit, timers } = setup();
    const onEnd = vi.fn();
    await engine.speak("Hola", "es", onEnd);
    emit("onKokoroDone", { requestId: native.speak.mock.calls[0][0] });
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(timers.find((t) => t.ms === 121_250)).toBeUndefined();
  });

  it("suelta el modelo tras un rato sin leer", async () => {
    const { engine, native, emit, timers } = setup();
    await engine.speak("Hola", "es", () => {});
    emit("onKokoroDone", { requestId: native.speak.mock.calls[0][0] });
    const idle = timers.find((t) => t.ms === KOKORO_IDLE_UNLOAD_MS);
    expect(idle).toBeDefined();
    idle!.fn();
    await new Promise((r) => setTimeout(r, 0));
    expect(native.unload).toHaveBeenCalled();
    await engine.speak("Otra", "es", () => {});
    expect(native.load).toHaveBeenCalledTimes(2);
  });

  it("isReady pide el modelo y la voz del idioma con su tamaño exacto", async () => {
    expect(await setup().engine.isReady("pt")).toBe(true);
    expect(await setup({}, { "kokoro-voice-pt": null }).engine.isReady("pt")).toBe(false);
    expect(await setup().engine.isReady(null)).toBe(false);
  });
});

describe("voz Kokoro: cómo acabó la lectura (pasada como usuario, 2026-12-16)", () => {
  it("un fallo antes de sonar llega como error sin sonido, para que la lectura siga con la voz del sistema", async () => {
    const { engine, native, emit } = setup();
    const onEnd = vi.fn();
    await engine.speak("Hola", "es", onEnd);
    const [id] = native.speak.mock.calls[0];
    emit("onKokoroError", { requestId: id, message: "audio focus denied", played: false } as never);
    expect(onEnd).toHaveBeenCalledWith({ outcome: "error", played: false });
  });

  it("un fallo con algo ya sonado, o de un nativo que no dice «played», no se repite", async () => {
    const a = setup();
    const onA = vi.fn();
    await a.engine.speak("Hola", "es", onA);
    emit(a, "onKokoroError", { requestId: a.native.speak.mock.calls[0][0], played: true });
    expect(onA).toHaveBeenCalledWith({ outcome: "error", played: true });
    const b = setup();
    const onB = vi.fn();
    await b.engine.speak("Hola", "es", onB);
    emit(b, "onKokoroError", { requestId: b.native.speak.mock.calls[0][0] });
    expect(onB).toHaveBeenCalledWith({ outcome: "error", played: true });
  });

  it("acabar y parar llegan como tales", async () => {
    const a = setup();
    const onA = vi.fn();
    await a.engine.speak("Hola", "es", onA);
    emit(a, "onKokoroDone", { requestId: a.native.speak.mock.calls[0][0] });
    expect(onA).toHaveBeenCalledWith({ outcome: "done", played: true });
    const b = setup();
    const onB = vi.fn();
    await b.engine.speak("Hola", "es", onB);
    await b.engine.stop();
    expect(onB).toHaveBeenCalledWith({ outcome: "stopped", played: true });
  });
});

function emit(s: ReturnType<typeof setup>, name: string, e: Record<string, unknown>) {
  s.emit(name, e as never);
}

describe("voz Kokoro: auditoría en solo lectura (2026-12-16)", () => {
  it("K-1: si se suelta el modelo mientras se abre, se vuelve a abrir antes de leer", async () => {
    const s = setup();
    let first = true;
    s.native.load.mockImplementation(async () => {
      if (first) {
        first = false;
        await s.engine.unload();
      }
    });
    expect(await s.engine.speak("Hola", "es", vi.fn())).toEqual({ started: true });
    expect(s.native.load).toHaveBeenCalledTimes(2);
  });

  it("K-1: si se suelta dos veces, esa lectura va con la voz del sistema y no cuenta como fallo", async () => {
    const s = setup();
    s.native.load.mockImplementation(async () => {
      await s.engine.unload();
    });
    expect(await s.engine.speak("Hola", "es", vi.fn())).toEqual({ started: false, reason: "unloaded" });
    expect(s.native.speak).not.toHaveBeenCalled();
    s.native.load.mockImplementation(async () => {});
    for (let i = 0; i < 3; i++) expect((await s.engine.speak("Hola", "es", vi.fn())).started).toBe(true);
  });

  it("K-2: un fallo a media lectura dice qué texto faltaba, desde la primera frase que no sonó entera", async () => {
    const s = setup({
      toPieces: async () => [
        { ids: [50, 51], text: "Primera frase." },
        { ids: [52, 53], text: "Segunda frase," },
        { ids: [54, 55], text: "Segunda frase," },
        { ids: [56, 57], text: "tercera." },
      ],
    });
    const onEnd = vi.fn();
    await s.engine.speak("x", "es", onEnd);
    expect(s.native.speak.mock.calls[0][1]).toEqual([[50, 51], [52, 53], [54, 55], [56, 57]]);
    emit(s, "onKokoroError", { requestId: s.native.speak.mock.calls[0][0], played: true, linesPlayed: 1 });
    expect(onEnd).toHaveBeenCalledWith({ outcome: "error", played: true, remainingText: "Segunda frase, tercera." });
  });

  it("remainingTextAfter: lo leído entero no se repite; lo que falta, sí", () => {
    const p = [{ text: "A." }, { text: "B." }, { text: "B." }, { text: "C." }];
    expect(remainingTextAfter(p, 0)).toBe("A. B. C.");
    expect(remainingTextAfter(p, 3)).toBe("C.");
    expect(remainingTextAfter(p, 4)).toBe("");
  });
});

describe("V-1: el reposo suelta el modelo durante la preparación", () => {
  it("la segunda lectura lo vuelve a abrir en vez de fallar con «model not loaded»", async () => {
    const holder: { engine?: KokoroEngine } = {};
    let piecesCalls = 0;
    const { engine, native, emit } = setup({
      toPieces: async () => {
        piecesCalls++;
        // En la segunda lectura, el reposo suelta el modelo a
        // media preparación (lo que hace el temporizador de 45 s).
        if (piecesCalls === 2) await holder.engine!.unload();
        return [{ ids: [50, 156, 57, 54, 43], text: "hola" }];
      },
    });
    holder.engine = engine;
    let modelLoaded = false;
    native.load.mockImplementation(async () => {
      modelLoaded = true;
    });
    native.unload.mockImplementation(async () => {
      modelLoaded = false;
    });
    native.speak.mockImplementation(async () => {
      if (!modelLoaded) throw new Error("model not loaded");
    });
    const first = await engine.speak("Hola", "es", () => {});
    expect(first).toEqual({ started: true });
    emit("onKokoroDone", { requestId: native.speak.mock.calls[0][0] as string });
    const second = await engine.speak("Otra vez", "es", () => {});
    expect(second).toEqual({ started: true });
    expect(native.load).toHaveBeenCalledTimes(2);
    expect(engine.isSuspended()).toBe(false);
  });
});

describe("VN-19 (auditoría del 23 dic): «parar» justo cuando la voz NIDO arranca", () => {
  it("si se pide parar mientras el nativo prepara la lectura, se le vuelve a pedir que pare al acabar de preparar", async () => {
    const { engine, native } = setup();
    let release: () => void = () => {};
    native.speak.mockImplementationOnce(() => new Promise<void>((r) => (release = r)));
    const onEnd = vi.fn();
    const started = engine.speak("Hola, aplica presión en la herida.", "es", onEnd);
    await vi.waitFor(() => expect(native.speak).toHaveBeenCalledTimes(1));
    // «Parar» llega mientras el hilo del módulo aún prepara: el nativo no tenía nada que parar.
    await engine.stop();
    expect(onEnd).toHaveBeenCalledTimes(1);
    const stopsBefore = native.stop.mock.calls.length;
    release();
    await expect(started).resolves.toEqual({ started: true });
    // Al terminar de preparar, se para otra vez: la lectura no suena.
    expect(native.stop.mock.calls.length).toBe(stopsBefore + 1);
    expect(engine.isSpeaking()).toBe(false);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("si otra lectura la sustituyó, no se para la nueva", async () => {
    const { engine, native } = setup();
    let release: () => void = () => {};
    native.speak.mockImplementationOnce(() => new Promise<void>((r) => (release = r)));
    const first = engine.speak("Primera lectura.", "es", vi.fn());
    await vi.waitFor(() => expect(native.speak).toHaveBeenCalledTimes(1));
    const second = engine.speak("Segunda lectura.", "es", vi.fn());
    await vi.waitFor(() => expect(native.speak).toHaveBeenCalledTimes(2));
    await expect(second).resolves.toEqual({ started: true });
    release();
    await expect(first).resolves.toEqual({ started: true });
    expect(native.stop).not.toHaveBeenCalled();
    expect(engine.isSpeaking()).toBe(true);
  });
});

describe("K-11: una respuesta larga empieza a sonar sin prepararla entera", () => {
  type Piece = { ids: number[]; text: string };
  const P = (n: number): Piece => ({ ids: [50 + n, 156, 57], text: `trozo ${n}` });

  /** Un nativo con lectura abierta y un toPieces que da el principio y espera al resto. */
  function streaming() {
    let finish: (all: Piece[]) => void = () => {};
    let fail: (e: Error) => void = () => {};
    const toPieces = vi.fn(
      (_t: string, _l: string, opts?: { onFirst?: (first: Piece[]) => void }) =>
        new Promise<Piece[]>((resolve, reject) => {
          opts?.onFirst?.([P(1), P(2)]);
          finish = resolve;
          fail = reject;
        }),
    );
    const s = setup({ toPieces: toPieces as KokoroDeps["toPieces"] });
    const speakFirst = vi.fn(async (_id: string, _u: number[][], _v: string, _s: number) => {});
    const append = vi.fn(async (_id: string, _u: number[][], _last: boolean) => {});
    Object.assign(s.native, { speakFirst, append });
    return { ...s, speakFirst, append, finish: (all: Piece[]) => finish(all), fail: (e: Error) => fail(e) };
  }

  it("con el principio preparado ya lee, y el resto se añade y cierra la lectura", async () => {
    const s = streaming();
    expect(await s.engine.speak("respuesta larga", "es", () => {})).toEqual({ started: true });
    // Ya suena con los dos primeros trozos, sin esperar al resto.
    expect(s.speakFirst).toHaveBeenCalledTimes(1);
    expect(s.speakFirst.mock.calls[0][1]).toEqual([P(1).ids, P(2).ids]);
    expect(s.native.speak).not.toHaveBeenCalled();
    expect(s.append).not.toHaveBeenCalled();
    s.finish([P(1), P(2), P(3), P(4)]);
    await vi.waitFor(() => expect(s.append).toHaveBeenCalledTimes(1));
    const [id, more, last] = s.append.mock.calls[0];
    expect(id).toBe(s.speakFirst.mock.calls[0][0]);
    expect(more).toEqual([P(3).ids, P(4).ids]);
    expect(last).toBe(true);
  });

  it("si falla a media lectura, la voz del sistema sigue también con lo añadido", async () => {
    const s = streaming();
    const onEnd = vi.fn();
    await s.engine.speak("respuesta larga", "es", onEnd);
    s.finish([P(1), P(2), P(3)]);
    await vi.waitFor(() => expect(s.append).toHaveBeenCalled());
    s.emit("onKokoroError", { requestId: s.speakFirst.mock.calls[0][0], played: true, linesPlayed: 2 } as never);
    expect(onEnd).toHaveBeenCalledWith({ outcome: "error", played: true, remainingText: "trozo 3" });
  });

  it("parada antes de tener el resto: no se añade nada a una lectura ya cortada", async () => {
    const s = streaming();
    await s.engine.speak("respuesta larga", "es", () => {});
    await s.engine.stop();
    s.finish([P(1), P(2), P(3)]);
    await new Promise((r) => setTimeout(r, 5));
    expect(s.append).not.toHaveBeenCalled();
  });

  it("si el resto no se puede preparar, la lectura se cierra igual (no queda abierta)", async () => {
    const s = streaming();
    await s.engine.speak("respuesta larga", "es", () => {});
    s.fail(new Error("fonemas"));
    await vi.waitFor(() => expect(s.append).toHaveBeenCalledWith(s.speakFirst.mock.calls[0][0], [], true));
  });

  it("si el nativo no acepta el resto, se da por fallida y sigue la voz del sistema desde ahí", async () => {
    const s = streaming();
    s.append.mockRejectedValueOnce(new Error("gone"));
    const onEnd = vi.fn();
    await s.engine.speak("respuesta larga", "es", onEnd);
    s.finish([P(1), P(2), P(3)]);
    await vi.waitFor(() => expect(onEnd).toHaveBeenCalled());
    expect(onEnd).toHaveBeenCalledWith({ outcome: "error", played: true, remainingText: "trozo 3" });
    expect(s.native.stop).toHaveBeenCalled();
    expect(s.engine.isSpeaking()).toBe(false);
  });

  it("un nativo sin lectura abierta espera a tenerlo todo, como antes", async () => {
    const s = setup({
      toPieces: (async (_t: string, _l: string, opts?: { onFirst?: (f: Piece[]) => void }) => {
        opts?.onFirst?.([P(1)]);
        return [P(1), P(2)];
      }) as KokoroDeps["toPieces"],
    });
    await s.engine.speak("respuesta", "es", () => {});
    expect(s.native.speak.mock.calls[0][1]).toEqual([P(1).ids, P(2).ids]);
  });
});
