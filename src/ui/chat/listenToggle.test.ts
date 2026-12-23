/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * VN-18 (auditoría del 23 dic): «Escuchar», «parar», «Escuchar» rápido en la
 * misma respuesta, con la voz NIDO aún preparando la primera lectura. Con el
 * motor de voz de verdad (tts.ts) y un doble del motor Kokoro que tarda en
 * preparar, como en las pruebas de voz.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-speech", () => ({ speak: vi.fn(), stop: vi.fn(async () => {}), getAvailableVoicesAsync: vi.fn(async () => []) }));
vi.mock("../../i18n", () => ({ default: { language: "es" } }));

import { speakAloud, stopSpeaking, __setKokoroForTests } from "../../voice/tts";
import { createListenToggle } from "./listenToggle";

/** Kokoro de mentira: prepara lento y, si entre medias se pidió parar, «cancelled». */
function slowKokoro() {
  let gen = 0;
  const releases: Array<() => void> = [];
  const ends: Array<() => void> = [];
  __setKokoroForTests({
    speak: (_t, _l, onEnd) => {
      const mine = gen;
      return new Promise((resolve) => {
        releases.push(() => {
          if (mine === gen) {
            ends.push(() => onEnd?.({ outcome: "done", played: true }));
            resolve({ started: true as const });
          } else resolve({ started: false as const, reason: "cancelled" as const });
        });
      });
    },
    stop: async () => {
      gen++;
    },
  });
  return { releases, ends };
}

describe("«Escuchar» en las respuestas del chat", () => {
  it("VN-18: el fin tardío de una lectura parada no apaga el botón de la siguiente", async () => {
    const { releases, ends } = slowKokoro();
    const shown: Array<string | null> = [];
    const toggle = createListenToggle({
      speak: (text, onEnd) => void speakAloud(text, onEnd),
      stop: stopSpeaking,
      onChange: (id) => shown.push(id),
    });
    toggle.toggle("m1", "Aplica presión firme sobre la herida durante diez minutos.");
    await vi.waitFor(() => expect(releases.length).toBe(1));
    toggle.toggle("m1", "Aplica presión firme sobre la herida durante diez minutos."); // parar
    toggle.toggle("m1", "Aplica presión firme sobre la herida durante diez minutos."); // otra vez
    await vi.waitFor(() => expect(releases.length).toBe(2));
    releases[1](); // la segunda empieza a sonar
    releases[0](); // y llega tarde el fin de la primera (cancelada)
    await new Promise((r) => setTimeout(r, 0));
    expect(toggle.current()).toBe("m1");
    expect(shown[shown.length - 1]).toBe("m1");
    // Cuando la segunda acaba, el botón sí vuelve a «Escuchar».
    await vi.waitFor(() => expect(ends.length).toBe(1));
    ends[0]();
    await vi.waitFor(() => expect(toggle.current()).toBeNull());
  });

  it("tocar otra respuesta mientras se lee una pasa a leer la nueva", async () => {
    const { releases } = slowKokoro();
    const toggle = createListenToggle({ speak: (text, onEnd) => void speakAloud(text, onEnd), stop: stopSpeaking, onChange: () => {} });
    toggle.toggle("m1", "Primera respuesta para leer en voz alta.");
    toggle.toggle("m2", "Segunda respuesta para leer en voz alta.");
    // La primera no llega a prepararse: la segunda la corta antes.
    await vi.waitFor(() => expect(releases.length).toBeGreaterThan(0));
    for (const r of releases) r();
    await new Promise((r) => setTimeout(r, 0));
    expect(toggle.current()).toBe("m2");
  });
});
