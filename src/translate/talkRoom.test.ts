/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Por turnos en la memoria: el modelo del chat solo se va si el de oír no cabe con él. */
import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ installed: [{ id: "whisper-base" }] as unknown[], fits: true }));
vi.mock("../inference/ramBudget", () => ({ readRamSnapshot: () => null }));
vi.mock("../voice/VoiceInput", () => ({ installedWhisper: async () => h.installed, whisperSlowIds: async () => [] }));
vi.mock("../voice/whisperDictation", () => ({ whisperToUse: () => (h.fits ? {} : null) }));
import { makeRoomToListen } from "./talkRoom";

const engine = (over = {}) => ({ isLoaded: true, isGenerating: () => false, unload: vi.fn(async () => {}), ...over });
beforeEach(() => {
  h.installed = [{ id: "whisper-base" }];
  h.fits = false;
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
});
