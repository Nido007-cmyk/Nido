/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { createHash } from "crypto";

/**
 * sha256OfFileYield.test.ts — SP2-D06-N1 (segunda pasada de
 * descargas, 2026-12-19), regresión de la propia cura D-06.
 *
 * El bucle de sha256OfFile no contenía ningún await (readBytes
 * síncrono + hasher TS síncrono): hashear un fichero grande era
 * UN solo tramo síncrono del hilo JS. El progreso «verifying» no
 * se pintaba y la cancelación — la señal se comprueba entre
 * trozos, pero quien la levanta es código JS (un toque, un
 * AppState) que necesita el bucle de eventos — no podía
 * aterrizar hasta el digest final.
 *
 * La cura cede el hilo cada ~16 MiB (HASH_YIELD_EVERY_BYTES).
 * Estas pruebas lo fijan con el mismo fichero virtual de la
 * batería de D-06: un temporizador programado DESDE el primer
 * progreso (dentro del bucle) tiene que disparar antes de que el
 * hash termine, y un aborto levantado desde un temporizador a
 * mitad de hash tiene que acabar en DownloadFailure «cancelled».
 * Sin la cura, el temporizador no puede correr hasta que el
 * bucle acaba: ambas pruebas van en rojo.
 */

const hoisted = vi.hoisted(() => {
  const reads: Array<{ offset: number; length: number }> = [];
  return { reads };
});

import { VERIFY_CHUNK_BYTES } from "./modelTrust";

const PATTERN = new Uint8Array(VERIFY_CHUNK_BYTES);
for (let i = 0; i < PATTERN.length; i++) PATTERN[i] = (i * 31 + 7) & 0xff;

function patternSlice(offset: number, length: number): Uint8Array {
  const start = offset % PATTERN.length;
  if (start + length <= PATTERN.length) return PATTERN.subarray(start, start + length).slice();
  const out = new Uint8Array(length);
  let written = 0;
  let at = start;
  while (written < length) {
    const take = Math.min(PATTERN.length - at, length - written);
    out.set(PATTERN.subarray(at, at + take), written);
    written += take;
    at = 0;
  }
  return out;
}

// 64 MiB virtuales: 64 trozos, varias cesiones de 16 MiB.
const VIRTUAL_SIZE = 64 * 1024 * 1024;
const VIRTUAL_PATH = "file:///docs/models/virtual-64mib.gguf";

vi.mock("expo-file-system/legacy", () => ({
  default: undefined,
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: async (path: string) => {
    if (path === VIRTUAL_PATH) {
      return { exists: true, isDirectory: false, uri: path, size: VIRTUAL_SIZE, modificationTime: 1000 };
    }
    return { exists: false, isDirectory: false, uri: path };
  },
  readAsStringAsync: async () => {
    throw new Error("legacy readAsStringAsync must not be used");
  },
  writeAsStringAsync: async () => {},
  deleteAsync: async () => {},
  moveAsync: async () => {},
}));

vi.mock("expo-file-system", () => ({
  FileMode: { ReadOnly: "r" },
  File: class {
    constructor(private uri: string) {}
    open() {
      const uri = this.uri;
      let offset = 0;
      return {
        get offset() {
          return offset;
        },
        set offset(v: number | null) {
          if (v !== null) offset = v;
        },
        get size() {
          return uri === VIRTUAL_PATH ? VIRTUAL_SIZE : null;
        },
        readBytes: (len: number) => {
          if (uri !== VIRTUAL_PATH) throw new Error(`no such file ${uri}`);
          hoisted.reads.push({ offset, length: len });
          const slice = patternSlice(offset, Math.min(len, VIRTUAL_SIZE - offset));
          offset += slice.length;
          return slice;
        },
        close: () => {},
      };
    }
  },
}));

// Hasher incremental rápido sobre el crypto de Node (misma razón
// que en sha256OfFileLarge.test.ts: lo que aquí se fija es el
// bucle, no el hasher, cuya corrección vive en sha256.test.ts).
vi.mock("./sha256", async () => {
  const { createHash: nodeCreateHash } = await import("crypto");
  return {
    createSha256: () => {
      const h = nodeCreateHash("sha256");
      let done = false;
      return {
        update: (data: Uint8Array) => {
          if (done) throw new Error("sha256: update() called after digest()");
          h.update(data);
        },
        digest: () => {
          if (done) throw new Error("sha256: digest() called twice");
          done = true;
          return new Uint8Array(h.digest());
        },
      };
    },
    sha256Hex: (data: Uint8Array) => nodeCreateHash("sha256").update(data).digest("hex"),
  };
});

import { sha256OfFile, HASH_YIELD_EVERY_BYTES } from "./modelTrust";
import { DownloadFailure } from "./downloadErrors";

function referenceDigest(size: number): string {
  const h = createHash("sha256");
  let remaining = size;
  while (remaining > 0) {
    const take = Math.min(PATTERN.length, remaining);
    h.update(take === PATTERN.length ? PATTERN : PATTERN.subarray(0, take));
    remaining -= take;
  }
  return h.digest("hex");
}

beforeEach(() => {
  hoisted.reads.length = 0;
});

describe("sha256OfFile cede el hilo (SP2-D06-N1)", () => {
  it("la cesión está por debajo del tamaño del fichero de la prueba", () => {
    expect(HASH_YIELD_EVERY_BYTES).toBeGreaterThan(0);
    expect(HASH_YIELD_EVERY_BYTES).toBeLessThan(VIRTUAL_SIZE);
  });

  it("un temporizador programado dentro del bucle dispara ANTES de que el hash termine", async () => {
    let timerFired = false;
    let progressWhenTimerFired = -1;
    let progressCalls = 0;
    let timerArmed = false;
    const digest = await sha256OfFile(VIRTUAL_PATH, {
      assetId: "virtual-64mib",
      onProgress: () => {
        progressCalls += 1;
        if (!timerArmed) {
          timerArmed = true;
          setTimeout(() => {
            timerFired = true;
            progressWhenTimerFired = progressCalls;
          }, 0);
        }
      },
    });
    expect(digest).toBe(referenceDigest(VIRTUAL_SIZE));
    // Sin cesiones, el temporizador solo podría correr tras el
    // digest: timerFired seguiría en false al resolver.
    expect(timerFired).toBe(true);
    expect(progressWhenTimerFired).toBeGreaterThan(0);
    expect(progressWhenTimerFired).toBeLessThan(progressCalls);
  });

  it("un aborto levantado desde un temporizador a mitad de hash aterriza como «cancelled»", async () => {
    const controller = new AbortController();
    let abortArmed = false;
    let caught: unknown = null;
    try {
      await sha256OfFile(VIRTUAL_PATH, {
        assetId: "virtual-64mib",
        signal: controller.signal,
        onProgress: (done) => {
          if (!abortArmed && done >= VIRTUAL_SIZE / 2) {
            abortArmed = true;
            // El aborto llega como llegaría en la app: código JS
            // que solo puede correr si el bucle de eventos respira.
            setTimeout(() => controller.abort(), 0);
          }
        },
      });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(DownloadFailure);
    expect((caught as DownloadFailure).code).toBe("cancelled");
    expect((caught as DownloadFailure).bytesReceived).toBeLessThan(VIRTUAL_SIZE);
    expect((caught as DownloadFailure).bytesReceived).toBeGreaterThanOrEqual(VIRTUAL_SIZE / 2);
  });
});
