/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Por turnos en la memoria: el modelo del chat solo se va si el de oír no cabe con él. */
import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ installed: [{ id: "whisper-base" }] as unknown[], fits: true, warm: null as string | null }));
vi.mock("../inference/ramBudget", () => ({ readRamSnapshot: () => null }));
vi.mock("../voice/VoiceInput", () => ({ installedWhisper: async () => h.installed, whisperSlowIds: async () => [] }));
vi.mock("../voice/whisperDictation", () => ({ warmWhisperId: () => h.warm, whisperToUse: () => (h.fits ? {} : null) }));
import { makeRoomToListen } from "./talkRoom";

const engine = (over = {}) => ({ isLoaded: true, isGenerating: () => false, unload: vi.fn(async () => {}), ...over });
beforeEach(() => {
  h.installed = [{ id: "whisper-base" }];
  h.fits = false;
  h.warm = null;
});

describe("sitio para oír", () => {
  it("si no caben los dos, descarga el del chat", async () => {
    const e = engine();
    expect(await makeRoomToListen(e)).toBe(true);
    expect(e.unload).toHaveBeenCalledTimes(1);
  });
  it("si caben, si oye Android, si está escribiendo o si no hay modelo, no toca nada", async () => {
    const e = engine();
    h.fits = true;
    expect(await makeRoomToListen(e)).toBe(false);
    h.fits = false;
    h.installed = [];
    expect(await makeRoomToListen(e)).toBe(false);
    h.installed = [{}];
    expect(await makeRoomToListen({ ...e, isGenerating: () => true })).toBe(false);
    expect(await makeRoomToListen({ ...e, isLoaded: false })).toBe(false);
    expect(e.unload).not.toHaveBeenCalled();
  });
  it("el que quedó abierto de la frase anterior ya tiene sitio: no se descarga nada", async () => {
    h.warm = "whisper-base";
    const e = engine();
    expect(await makeRoomToListen(e)).toBe(false);
    expect(e.unload).not.toHaveBeenCalled();
  });
  it("solo hace callar a quien escribe si de verdad hay que descargarlo", async () => {
    const quiet = vi.fn(async () => {});
    h.fits = true;
    await makeRoomToListen(engine(), quiet);
    expect(quiet).not.toHaveBeenCalled();
    h.fits = false;
    expect(await makeRoomToListen(engine(), quiet)).toBe(true);
    expect(quiet).toHaveBeenCalledTimes(1);
  });
});
