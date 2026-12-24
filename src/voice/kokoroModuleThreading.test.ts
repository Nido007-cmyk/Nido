/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * V-6 (auditoría de la casa, 2026-12-19): el trabajo largo del
 * módulo Kokoro (abrir el modelo, esperar a que la síntesis
 * suelte la sesión) corría dentro de las AsyncFunction de Expo,
 * en la cola del módulo: mientras una carga duraba, un stop
 * esperaba detrás. La cura lo mueve a un hilo de trabajo propio
 * y único (el orden load → speak → unload se conserva), y stop e
 * isLoaded quedan en la cola del módulo, sin esperas. Prueba por
 * lectura del código nativo servido, como las demás guardas de
 * módulos: el módulo se compila con la cadena del APK.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { at } from "../testing/at";

const kt = readFileSync(
  join(__dirname, "../../modules/nido-kokoro/android/src/main/java/expo/modules/nidokokoro/NidoKokoroModule.kt"),
  "utf8",
);

function bodyOf(marker: string, length: number): string {
  const start = kt.indexOf(marker);
  expect(start).toBeGreaterThan(-1);
  return kt.slice(start, start + length);
}

describe("V-6: el trabajo largo de Kokoro no corre en la cola del módulo", () => {
  it("hay un único hilo de trabajo propio para el módulo", () => {
    expect(kt).toContain("Executors.newSingleThreadExecutor");
    expect(kt).toContain("private fun onWorker(promise: Promise");
  });

  it("load, speak y unload corren por el hilo de trabajo", () => {
    expect(bodyOf("AsyncFunction(\"load\")", 200)).toContain("onWorker(promise, \"KOKORO_LOAD_FAILED\"");
    // VN-19: speak anota antes el número de paradas (una línea), por eso la ventana es mayor.
    expect(bodyOf("AsyncFunction(\"speak\")", 300)).toContain("onWorker(promise, \"KOKORO_SPEAK_FAILED\"");
    expect(bodyOf("AsyncFunction(\"unload\")", 200)).toContain("onWorker(promise, \"KOKORO_UNLOAD_FAILED\"");
  });

  it("stop e isLoaded no esperan a ninguna síntesis", () => {
    const stop = bodyOf("AsyncFunction(\"stop\")", 160);
    expect(stop).not.toContain("awaitSynth");
    expect(stop).not.toContain("onWorker");
    expect(bodyOf("AsyncFunction(\"isLoaded\")", 160)).not.toContain("awaitSynth");
  });

  it("las esperas a la síntesis viven solo dentro del trabajo en el hilo propio", () => {
    // Fuera de onWorker y de OnDestroy no queda ningún awaitSynth:
    // el cuerpo de las AsyncFunction ya no espera en la cola.
    const withoutWorker = kt.replace(/onWorker\(promise[\s\S]*?\n    \}\n/g, "");
    const asyncBodies = withoutWorker.slice(withoutWorker.indexOf("override fun definition"));
    const destroyAt = asyncBodies.indexOf("OnDestroy");
    expect(asyncBodies.slice(0, destroyAt)).not.toContain("awaitSynth()");
  });
});

describe("VN-19 (auditoría del 23 dic): «parar» mientras speak aún prepara sí para", () => {
  it("stop sube el número de paradas y speak lo anota al llegar, en la cola de Expo", () => {
    const stop = bodyOf("AsyncFunction(\"stop\")", 200);
    expect(stop).toContain("stopEpoch++");
    const speak = bodyOf("AsyncFunction(\"speak\")", 300);
    // Se anota ANTES de pasar al hilo propio: así respeta el orden de las llamadas.
    expect(at(speak, "val epoch = synchronized(lock) { stopEpoch }")).toBeLessThan(at(speak, "onWorker("));
  });

  it("speak no arranca la lectura si hubo un stop entre medias", () => {
    const speak = bodyOf("AsyncFunction(\"speak\")", 1600);
    expect(speak).toMatch(/if \(stopEpoch != epoch\) false else \{\s*job = next/);
    expect(speak).toContain("if (go) next.start()");
  });
});

describe("K-4: al perder el foco (llamada entrante) la lectura calla en el acto", () => {
  it("stopSelf calla la pista y despierta al hilo de reproducción, como cancel", () => {
    const stopSelf = bodyOf("private fun stopSelf()", 700);
    expect(stopSelf).toContain("playThread?.interrupt()");
    expect(stopSelf).toContain("silence(track)");
    // Antes de avisar a la capa TS, la pista ya está callada.
    expect(at(stopSelf, "silence(track)")).toBeLessThan(at(stopSelf, "onKokoroStopped"));
    expect(bodyOf("fun cancel()", 300)).toContain("silence(track)");
  });

  it("silence pausa y vacía el búfer (stop() en modo stream deja sonar lo escrito)", () => {
    const silence = bodyOf("private fun silence(t: AudioTrack?)", 200);
    expect(at(silence, "t.pause()")).toBeLessThan(at(silence, "t.flush()"));
  });

  it("al salir del hilo de reproducción, una lectura cortada se calla antes de stop()", () => {
    const fin = bodyOf("val t = built", 500);
    expect(fin).toContain("if (cancelled.get()) silence(t)");
    expect(at(fin, "silence(t)")).toBeLessThan(at(fin, "t.stop()"));
  });
});

describe("K-11: la lectura abierta (speakFirst y append)", () => {
  it("speakFirst respeta el orden con stop (VN-19) y abre la lectura", () => {
    const sf = bodyOf("AsyncFunction(\"speakFirst\")", 1600);
    expect(at(sf, "val epoch = synchronized(lock) { stopEpoch }")).toBeLessThan(at(sf, "onWorker("));
    expect(sf).toContain("open = true");
    expect(sf).toMatch(/if \(stopEpoch != epoch\) false else \{\s*job = next/);
  });

  it("append no espera a ninguna síntesis y solo toca la lectura en curso", () => {
    const ap = bodyOf("AsyncFunction(\"append\")", 400);
    expect(ap).not.toContain("onWorker");
    expect(ap).not.toContain("awaitSynth");
    expect(ap).toContain("current.requestId == requestId");
  });

  it("la síntesis sigue pidiendo frases hasta la marca de fin, y speak llega ya cerrada", () => {
    const synth = bodyOf("private fun runSynth()", 500);
    expect(synth).toContain("lines.poll(200, TimeUnit.MILLISECONDS)");
    expect(synth).toContain("if (ids === linesEnd) break");
    expect(kt).toContain("if (!open) add(linesEnd)");
    // La marca existe antes de llenar la cola (orden de inicialización).
    expect(at(kt, "private val linesEnd = IntArray(0)")).toBeLessThan(at(kt, "private val lines = LinkedBlockingQueue"));
  });
});
