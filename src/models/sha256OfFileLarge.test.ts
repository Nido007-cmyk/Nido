/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { createHash } from "crypto";

/**
 * sha256OfFileLarge.test.ts — D-06 (auditoría 2026-12-19).
 *
 * Before the fix, sha256OfFile read chunks through the LEGACY
 * expo-file-system API, whose `position` is a 32-bit Kotlin Int fed by a
 * Double.toInt() conversion: it saturates at 2,147,483,647, so for any
 * file over 2 GiB every chunk past that byte re-read the same bytes and
 * the digest could never match. Five catalog models are over 2 GiB
 * (Phi-3.5, Qwen2.5-7B, LFM2.5-8B, Gemma 4 E4B and E2B): none could be
 * verified after download, and the weekly re-verification would have
 * deleted a healthy one as corrupt.
 *
 * This suite hashes a VIRTUAL file with the exact size of the largest
 * affected class's entry (Gemma 4 E2B, from the served catalog): the
 * mock FileHandle serves a deterministic pattern tiled over the whole
 * size, so no 2.8 GB fixture ever exists in memory. The repo's pure-TS
 * SHA-256 is substituted by Node's crypto behind the same incremental
 * interface — the TS hasher's own correctness is pinned separately by
 * sha256.test.ts (NIST vectors + incremental equivalence) and by
 * verifyChecksum.test.ts at small sizes; what THIS suite pins is the
 * reading loop: exact sequential 64-bit offsets across the 2 GiB wall,
 * the digest over exactly those bytes, and zero legacy positional
 * reads.
 */

const hoisted = vi.hoisted(() => {
  const reads: Array<{ offset: number; length: number }> = [];
  const legacyReads: string[] = [];
  return { reads, legacyReads };
});

// The pattern block is exactly one verify chunk, so every full-chunk
// read is the same block and the tail is its prefix.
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

// Virtual file size: set per test from the catalog (see below).
let virtualSize = 0;
const VIRTUAL_PATH = "file:///docs/models/gemma-4-e2b-it-q4_0.gguf";

vi.mock("expo-file-system/legacy", () => ({
  default: undefined,
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: async (path: string) => {
    if (path === VIRTUAL_PATH) {
      return { exists: true, isDirectory: false, uri: path, size: virtualSize, modificationTime: 1000 };
    }
    return { exists: false, isDirectory: false, uri: path };
  },
  readAsStringAsync: async (path: string) => {
    hoisted.legacyReads.push(path);
    throw new Error(`legacy readAsStringAsync must not be used (${path})`);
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
          return uri === VIRTUAL_PATH ? virtualSize : null;
        },
        readBytes: (len: number) => {
          if (uri !== VIRTUAL_PATH) throw new Error(`no such file ${uri}`);
          hoisted.reads.push({ offset, length: len });
          const slice = patternSlice(offset, Math.min(len, virtualSize - offset));
          offset += slice.length;
          return slice;
        },
        close: () => {},
      };
    }
  },
}));

// Fast incremental hasher with the exact interface of ./sha256, over
// Node's crypto (see the suite doc comment for why this is sound).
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

import { sha256OfFile } from "./modelTrust";
import { MODEL_CATALOG } from "./manifest";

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
  hoisted.legacyReads.length = 0;
});

describe("sha256OfFile over the 2 GiB wall (D-06)", () => {
  it("hashes a file with Gemma 4 E2B's exact catalog size, byte for byte", async () => {
    const e2b = MODEL_CATALOG.find((m) => m.id === "gemma-4-e2b-it-q4_0");
    expect(e2b).toBeDefined();
    virtualSize = e2b!.sizeBytes;
    expect(virtualSize).toBeGreaterThan(2_147_483_647); // the legacy Int wall

    const progress: Array<[number, number]> = [];
    const digest = await sha256OfFile(VIRTUAL_PATH, {
      assetId: e2b!.id,
      onProgress: (done, total) => progress.push([done, total]),
    });

    // The digest is over exactly the virtual file's bytes.
    expect(digest).toBe(referenceDigest(virtualSize));

    // Every read happened at its exact sequential offset, including
    // hundreds of reads past the 2 GiB wall the legacy API saturated at.
    const expectedReads = Math.ceil(virtualSize / VERIFY_CHUNK_BYTES);
    expect(hoisted.reads.length).toBe(expectedReads);
    let at = 0;
    for (const r of hoisted.reads) {
      expect(r.offset).toBe(at);
      expect(r.length).toBe(Math.min(VERIFY_CHUNK_BYTES, virtualSize - at));
      at += r.length;
    }
    expect(at).toBe(virtualSize);
    expect(hoisted.reads.some((r) => r.offset > 2_147_483_647)).toBe(true);

    // The legacy positional reader was never touched.
    expect(hoisted.legacyReads).toEqual([]);

    // Progress ends exactly at the total.
    expect(progress[progress.length - 1]).toEqual([virtualSize, virtualSize]);
  }, 60_000);

  it("every catalog model over 2 GiB is in the class this loop now covers", () => {
    const large = MODEL_CATALOG.filter((m) => m.sizeBytes > 2_147_483_647);
    // Phi-3.5, Qwen2.5-7B, LFM2.5-8B, Gemma 4 E4B, Gemma 4 E2B. If the
    // catalog grows another one, this count is the tripwire that makes
    // whoever adds it re-check the verification path.
    expect(large.length).toBe(5);
    for (const m of large) expect(m.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});
