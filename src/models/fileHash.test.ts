/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 2026-12-21 (el dueño: «se quedó colgada luego de usar mapas y no abre»):
 * comprobar un mapa de 398 MB calculaba su huella en el hilo de la pantalla.
 * La huella de un fichero va en nativo; si un build no lo trae, la de
 * JavaScript no puede ocupar el hilo más que un parpadeo seguido.
 */
import { createHash } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({
  present: true,
  sha256: vi.fn(),
}));
vi.mock("download-wake-lock", () => ({
  canHashNatively: () => native.present,
  sha256FileNative: native.sha256,
}));
const disk = vi.hoisted(() => ({ bytes: new Uint8Array(0), opened: 0 }));
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64" },
  getInfoAsync: async () => ({ exists: true, isDirectory: false, size: disk.bytes.length }),
}));
vi.mock("expo-file-system", () => ({
  FileMode: { ReadOnly: "r" },
  File: class {
    open() {
      disk.opened++;
      let offset = 0;
      return {
        get offset() {
          return offset;
        },
        set offset(v: number) {
          offset = v;
        },
        get size() {
          return disk.bytes.length;
        },
        readBytes(n: number) {
          const out = disk.bytes.slice(offset, offset + n);
          offset += out.length;
          return out;
        },
        close() {},
      };
    }
  },
}));
vi.mock("ram-monitor", () => ({ getDeviceTotalRamBytes: () => 8 * 1024 ** 3, getMemoryInfo: () => ({ rssBytes: 0 }) }));

import { hashFileNatively, JS_HASH_SLICE_MS, makeYielder } from "./fileHash";
import { sha256OfFile } from "./modelTrust";

const HASH = "ab".repeat(32);

beforeEach(() => {
  native.present = true;
  native.sha256.mockReset();
  disk.bytes = Uint8Array.from({ length: 3 * 1024 * 1024 }, (_, i) => (i * 31) & 255);
  disk.opened = 0;
});

describe("la huella de un fichero grande", () => {
  it("la calcula el nativo: JavaScript ni siquiera abre el fichero", async () => {
    native.sha256.mockImplementation(async (_path: string, o: { onProgress?: (a: number, b: number) => void }) => {
      o.onProgress?.(5, 10);
      return HASH;
    });
    const onProgress = vi.fn();
    expect(await sha256OfFile("file:///docs/maps/m.mbtiles", { onProgress })).toBe(HASH);
    expect(disk.opened).toBe(0);
    expect(onProgress).toHaveBeenCalledWith(5, 10);
  });

  it("cancelar no es un fallo del fichero: se puede volver a intentar", async () => {
    native.sha256.mockResolvedValue(null);
    await expect(sha256OfFile("file:///docs/m", { assetId: "m" })).rejects.toMatchObject({ code: "cancelled", canResume: true });
  });

  it("un fichero que el nativo no puede leer entero no da una huella", async () => {
    native.sha256.mockRejectedValue(new Error("size changed"));
    await expect(sha256OfFile("file:///docs/m")).rejects.toThrow("size changed");
    native.sha256.mockResolvedValue("no es una huella");
    await expect(hashFileNatively("file:///docs/m")).rejects.toThrow();
  });

  it("sin el nativo da la misma huella, y cede el hilo a menudo", async () => {
    native.present = false;
    let longest = 0;
    let last = performance.now();
    const beat = setInterval(() => {
      const now = performance.now();
      longest = Math.max(longest, now - last);
      last = now;
    }, 1);
    try {
      expect(await sha256OfFile("file:///docs/m")).toBe(createHash("sha256").update(disk.bytes).digest("hex"));
    } finally {
      clearInterval(beat);
    }
    expect(disk.opened).toBe(1);
    // Con margen de sobra para una máquina de CI ocupada: antes eran segundos.
    expect(longest).toBeLessThan(400);
  });

  it("makeYielder solo cede cuando el tramo ya duró bastante", async () => {
    const clock = vi.spyOn(performance, "now");
    let now = 1000;
    clock.mockImplementation(() => now);
    try {
      const breathe = makeYielder();
      expect(breathe()).toBeNull();
      now += JS_HASH_SLICE_MS + 1;
      const pause = breathe();
      expect(pause).toBeInstanceOf(Promise);
      await pause;
      expect(breathe()).toBeNull();
    } finally {
      clock.mockRestore();
    }
  });
});
