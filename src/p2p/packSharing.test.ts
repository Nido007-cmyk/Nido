/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Tests for P2P Pack Sharing (DR-7)
 */

import { describe, it, expect, vi } from "vitest";
import { createHash } from "crypto";

// Mock expo-crypto with Node's native crypto (Vitest cannot parse the
// React Native version of expo-crypto). The pack sharing logic is what's
// under test, not expo-crypto itself.
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA256" },
  digestStringAsync: async (algorithm: string, data: string) => {
    return createHash("sha256").update(data, "utf8").digest("hex");
  },
}));

import {
  chunkCountFor,
  reassembleChunks,
  createReceiveSession,
  addChunk,
  transferProgress,
  PACK_CHUNK_SIZE,
  MAX_CHUNKS,
  MAX_PACK_SIZE_BYTES,
  createSendSession,
  isValidAdvertisement,
  isValidChunk,
  PackAdvertisement,
  PackChunk,
} from "./packSharing";

describe("chunkCountFor", () => {
  it("calculates chunks correctly", () => {
    // Auditoría 2026-12-15 (MS2): los trozos se cuentan sobre el base64,
    // que ocupa 4/3 de los bytes. 48 KB de bytes llenan justo un trozo.
    expect(chunkCountFor(0)).toBe(0);
    expect(chunkCountFor(100)).toBe(1);
    expect(chunkCountFor((PACK_CHUNK_SIZE * 3) / 4)).toBe(1);
    expect(chunkCountFor((PACK_CHUNK_SIZE * 3) / 4 + 1)).toBe(2);
    expect(chunkCountFor(PACK_CHUNK_SIZE)).toBe(2);
    expect(chunkCountFor((PACK_CHUNK_SIZE * 9) / 4)).toBe(3);
  });
});

describe("reassembleChunks", () => {
  it("reassembles in order", () => {
    const chunks: PackChunk[] = [
      { packId: "p1", index: 0, total: 3, data: "aaa", hash: "h0" },
      { packId: "p1", index: 1, total: 3, data: "bbb", hash: "h1" },
      { packId: "p1", index: 2, total: 3, data: "ccc", hash: "h2" },
    ];
    expect(reassembleChunks(chunks)).toBe("aaabbbccc");
  });

  it("handles out-of-order chunks", () => {
    const chunks: PackChunk[] = [
      { packId: "p1", index: 2, total: 3, data: "ccc", hash: "h2" },
      { packId: "p1", index: 0, total: 3, data: "aaa", hash: "h0" },
      { packId: "p1", index: 1, total: 3, data: "bbb", hash: "h1" },
    ];
    expect(reassembleChunks(chunks)).toBe("aaabbbccc");
  });

  it("returns null for missing chunks", () => {
    const chunks: PackChunk[] = [
      { packId: "p1", index: 0, total: 3, data: "aaa", hash: "h0" },
      { packId: "p1", index: 2, total: 3, data: "ccc", hash: "h2" },
    ];
    expect(reassembleChunks(chunks)).toBeNull();
  });

  it("returns null for empty", () => {
    expect(reassembleChunks([])).toBeNull();
  });
});

describe("pack sharing session", () => {
  const adv: PackAdvertisement = {
    id: "pack1",
    name: "Test Pack",
    description: "A test",
    sizeBytes: (PACK_CHUNK_SIZE * 3) / 4 + 3, // base64: un trozo lleno y 4 caracteres
    hash: "abc123",
    chunkCount: 2,
    senderId: "device1",
  };

  it("creates receive session", () => {
    const session = createReceiveSession(adv, "device2");
    expect(session.packId).toBe("pack1");
    expect(session.received.size).toBe(0);
    expect(transferProgress(session)).toBe(0);
  });

  it("tracks progress", async () => {
    const session = createReceiveSession(adv, "device2");
    const chunk1: PackChunk = {
      packId: "pack1",
      index: 0,
      total: 2,
      data: "a".repeat(PACK_CHUNK_SIZE),
      hash: "h0",
    };
    const complete = await addChunk(session, chunk1);
    expect(complete).toBe(false);
    expect(transferProgress(session)).toBe(0.5);

    const chunk2: PackChunk = {
      packId: "pack1",
      index: 1,
      total: 2,
      data: "bbbb",
      hash: "h1",
    };
    const complete2 = await addChunk(session, chunk2);
    expect(complete2).toBe(true);
    expect(transferProgress(session)).toBe(1);
  });

  it("rejects wrong pack ID", async () => {
    const session = createReceiveSession(adv, "device2");
    const chunk: PackChunk = {
      packId: "wrong",
      index: 0,
      total: 2,
      data: "aaa",
      hash: "h0",
    };
    expect(await addChunk(session, chunk)).toBe(false);
  });
});

describe("auditoría 2026-12-15 (MS2/MS5): compartir packs de verdad", () => {
  it("un pack de 200 KB se trocea y el anuncio que sale lo acepta el receptor", async () => {
    const b64 = Buffer.alloc(200 * 1024, 7).toString("base64");
    const send = await createSendSession("s1", "p1", "Pack", "d", b64, "dev1", "peer");
    expect(send).not.toBeNull();
    expect(send!.advertisement.sizeBytes).toBe(200 * 1024);
    expect(isValidAdvertisement(send!.advertisement)).toBe(true);
    const recv = createReceiveSession(send!.advertisement, "dev2");
    let done = false;
    for (const c of send!.chunks) done = await addChunk(recv, c);
    expect(done).toBe(true);
    expect(reassembleChunks([...recv.received.values()])).toBe(b64);
  });

  it("el pack más grande permitido cabe en MAX_CHUNKS", () => {
    expect(chunkCountFor(MAX_PACK_SIZE_BYTES)).toBeLessThanOrEqual(MAX_CHUNKS);
  });

  const adv: PackAdvertisement = {
    id: "p1", name: "n", description: "", sizeBytes: (PACK_CHUNK_SIZE * 3) / 4 + 3,
    hash: "a".repeat(64), chunkCount: 2, senderId: "dev1",
  };
  const ok = { packId: "p1", index: 0, total: 2, data: "A".repeat(PACK_CHUNK_SIZE), hash: "" };
  it.each([
    ["índice no entero", { ...ok, index: 0.5 }],
    ["índice fuera del anuncio", { ...ok, index: 2 }],
    ["total distinto del anuncio", { ...ok, total: 99 }],
    ["trozo más largo de lo que toca", { ...ok, data: "A".repeat(PACK_CHUNK_SIZE + 4) }],
    ["último trozo con otra longitud", { ...ok, index: 1, data: "AAAAAAAA" }],
    ["texto que no es base64", { ...ok, data: "<".repeat(PACK_CHUNK_SIZE) }],
    ["datos que no son texto", { ...ok, data: 42 }],
  ])("rechaza: %s", (_n, chunk) => {
    expect(isValidChunk(chunk, adv)).toBe(false);
  });
  it("acepta el trozo correcto", () => {
    expect(isValidChunk(ok, adv)).toBe(true);
    expect(isValidChunk({ ...ok, index: 1, data: "AAAA" }, adv)).toBe(true);
  });
});

describe("VA-02 · el reloj de la sesión de recepción", () => {
  const adv: PackAdvertisement = {
    id: "pack1",
    name: "Test Pack",
    description: "A test",
    sizeBytes: (PACK_CHUNK_SIZE * 3) / 4 + 3,
    hash: "abc123",
    chunkCount: 2,
    senderId: "device1",
  };

  it("lastActivityAt nace con startedAt, se mueve con un trozo nuevo y NO con un duplicado", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(1_000_000);
      const session = createReceiveSession(adv, "device2");
      expect(session.lastActivityAt).toBe(session.startedAt);
      const chunk1: PackChunk = {
        packId: "pack1",
        index: 0,
        total: 2,
        data: "a".repeat(PACK_CHUNK_SIZE),
        hash: "h0",
      };
      vi.setSystemTime(2_000_000);
      await addChunk(session, chunk1);
      expect(session.lastActivityAt).toBe(2_000_000);
      vi.setSystemTime(3_000_000);
      await addChunk(session, chunk1); // duplicado: no es actividad
      expect(session.lastActivityAt).toBe(2_000_000);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("VA-03 · la forma del nombre del anuncio en la puerta", () => {
  const advConNombre = (name: string): PackAdvertisement => ({
    id: "pack1",
    name,
    description: "A test",
    sizeBytes: 100,
    hash: "a".repeat(64),
    chunkCount: 1,
    senderId: "device1",
  });

  it("un nombre de un megabyte no es un anuncio válido", () => {
    expect(isValidAdvertisement(advConNombre("x".repeat(1024 * 1024)))).toBe(false);
  });

  it("un nombre con U+202E (bidi) no es un anuncio válido", () => {
    expect(isValidAdvertisement(advConNombre("Pack\u202Eseguro"))).toBe(false);
    expect(isValidAdvertisement(advConNombre("Pack\u200Bseguro"))).toBe(false);
  });

  it("el nombre honesto, corto y limpio, sigue válido", () => {
    expect(isValidAdvertisement(advConNombre("NIDO Essentials"))).toBe(true);
    expect(isValidAdvertisement(advConNombre("x".repeat(120)))).toBe(true);
    expect(isValidAdvertisement(advConNombre("x".repeat(121)))).toBe(false);
  });
});
