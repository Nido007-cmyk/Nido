/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ROMPER Tanda F (resto) — escudo permanente: F6-1, F6-2 y F6-3.
 *
 * F6-1: `validateBundle` no calculaba SHA-256 ni comparaba el
 * fingerprint, y la pantalla lo usaba como puerta: un bundle con la
 * base manipulada (manifest intacto) pasaba la puerta y solo caía al
 * extraer. EC-5: la puerta usa el MISMO camino de validación completa
 * que la extracción (hash por bloques sobre los bytes decodificados +
 * fingerprint contra la clave de este teléfono).
 *
 * F6-2: `createBackup` solo borraba parciales ante excepción JS; la
 * muerte del proceso dejaba el parcial con el nombre definitivo y
 * `findLatestBackup` lo recogía sin validar. La creación escribe a
 * nombres temporales y renombra al completar.
 *
 * F6-3: ningún camino backup/restore comprobaba espacio libre al
 * restaurar: la restauración exige ~2× el tamaño de las bases (copia
 * previa + temporal de reemplazo) ANTES de tocar nada.
 */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  files: new Map<string, Uint8Array>(),
  freeDisk: null as number | null,
  failKnowledgeCopy: false,
  finalExistedAtKnowledgeCopy: null as boolean | null,
}));

const DEST = "/mock/nido-backup-2026-12-21T00-00-00.db";

function enc(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}
function dec(b: Uint8Array): string {
  return new TextDecoder().decode(b);
}
function pseudoRandom(n: number, seed: number): Uint8Array {
  const out = new Uint8Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    out[i] = (x >> 8) & 0xff;
  }
  return out;
}
const sha256Hex = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const DEK_HEX = "ab".repeat(32);
const FINGERPRINT = createHash("sha256").update(DEK_HEX, "utf8").digest("hex");

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "/mock/",
  EncodingType: { UTF8: "utf8", Base64: "base64" },
  getInfoAsync: async (uri: string) =>
    store.files.has(uri) ? { exists: true, size: store.files.get(uri)!.length } : { exists: false },
  getFreeDiskStorageAsync: async () => store.freeDisk ?? 2 ** 40,
  readAsStringAsync: async (uri: string, opts?: { encoding?: string; position?: number; length?: number }) => {
    const data = store.files.get(uri);
    if (!data) throw new Error("no file");
    const pos = opts?.position ?? 0;
    const len = opts?.length ?? Math.max(0, data.length - pos);
    const slice = data.subarray(pos, Math.min(data.length, pos + len));
    return opts?.encoding === "base64" ? Buffer.from(slice).toString("base64") : dec(slice);
  },
  writeAsStringAsync: async (uri: string, data: string, opts?: { encoding?: string }) => {
    store.files.set(uri, opts?.encoding === "base64" ? new Uint8Array(Buffer.from(data, "base64")) : enc(data));
  },
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    const d = store.files.get(from);
    if (d === undefined) throw new Error("no file");
    store.files.delete(from);
    store.files.set(to, d);
  },
  copyAsync: async ({ from, to }: { from: string; to: string }) => {
    if (store.failKnowledgeCopy && to.includes("knowledge")) {
      // El instante de la «muerte»: ¿ya existía un fichero con el
      // nombre definitivo del respaldo?
      store.finalExistedAtKnowledgeCopy = store.files.has(DEST);
      throw new Error("proceso muerto a mitad de la copia");
    }
    const d = store.files.get(from);
    if (d === undefined) throw new Error("no file");
    store.files.set(to, d);
  },
  deleteAsync: async (uri: string) => {
    store.files.delete(uri);
  },
  makeDirectoryAsync: async () => {},
  readDirectoryAsync: async (uri: string) =>
    [...store.files.keys()].filter((k) => k.startsWith(uri)).map((k) => k.slice(uri.length)),
}));

vi.mock("expo-file-system", () => ({
  FileMode: { ReadOnly: "r", ReadWrite: "rw", WriteOnly: "w", Append: "wa", Truncate: "wt" },
  File: class {
    uri: string;
    constructor(...uris: unknown[]) {
      this.uri = uris.map(String).join("");
    }
    get exists() {
      return store.files.has(this.uri);
    }
    create() {
      if (!store.files.has(this.uri)) store.files.set(this.uri, new Uint8Array(0));
    }
    open() {
      const uri = this.uri;
      let offset = 0;
      return {
        get offset() {
          return offset;
        },
        set offset(v: number) {
          offset = v;
        },
        get size() {
          return store.files.get(uri)?.length ?? 0;
        },
        readBytes(length: number) {
          const d = store.files.get(uri) ?? new Uint8Array(0);
          const out = d.subarray(offset, Math.min(d.length, offset + length));
          offset += out.length;
          return new Uint8Array(out);
        },
        writeBytes(bytes: Uint8Array) {
          const cur = store.files.get(uri) ?? new Uint8Array(0);
          const need = offset + bytes.length;
          const next = need > cur.length ? new Uint8Array(need) : cur.slice();
          if (need > cur.length) next.set(cur);
          next.set(bytes, offset);
          store.files.set(uri, next);
          offset = need;
        },
        close() {},
      };
    }
  },
}));

vi.mock("expo-crypto", () => ({
  default: {
    CryptoDigestAlgorithm: { SHA256: "SHA256" },
    CryptoEncoding: { HEX: "HEX" },
    digest: async (_a: string, data: Uint8Array) => {
      const d = createHash("sha256").update(data).digest();
      return d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength);
    },
    digestStringAsync: async (_a: string, s: string) =>
      createHash("sha256").update(s, "utf8").digest("hex"),
  },
}));

vi.mock("../privacy/keyManager", async () => {
  const { backupKeyManagerModule } = await import("./secureDbTestHarness");
  return backupKeyManagerModule({ dekHex: "ab".repeat(32) });
});

const fakeDb = {
  execAsync: async () => {},
  closeAsync: async () => {},
  getFirstAsync: async () => ({ n: 1 }),
  getAllAsync: async () => [{ integrity_check: "ok" }],
};
vi.mock("expo-sqlite", () => ({ openDatabaseAsync: async () => fakeDb }));
vi.mock("./secureDatabase", () => ({
  WAL_CHECKPOINT_SQL: "PRAGMA wal_checkpoint(TRUNCATE);",
  beginRestoreGate: () => {},
  endRestoreGate: () => {},
}));
vi.mock("./databaseManager", () => ({
  getDatabase: async () => fakeDb,
  closeDatabase: async () => {},
}));
vi.mock("../rag/db", () => ({
  getDb: async () => fakeDb,
  closeDb: async () => {},
}));

import { createBackup, createPortableBundle, restoreBackup, validateBackup } from "./backup";

beforeEach(() => {
  store.files.clear();
  store.freeDisk = null;
  store.failKnowledgeCopy = false;
  store.finalExistedAtKnowledgeCopy = null;
});

describe("F6-1 · EC-5: la puerta del bundle valida como la extracción", () => {
  const DB = pseudoRandom(3000, 42);
  const KB = pseudoRandom(2000, 7);

  function seedSources(manifest: Record<string, unknown>) {
    store.files.set("/mock/b.db", DB);
    store.files.set("/mock/b.knowledge.db", KB);
    store.files.set("/mock/b.db.manifest.json", enc(JSON.stringify(manifest)));
  }
  const goodManifest = () => ({
    version: 1,
    sha256: sha256Hex(DB),
    sha256Kind: "bytes",
    knowledgeSha256: sha256Hex(KB),
    dekFingerprint: FINGERPRINT,
  });

  it("un bundle bueno pasa la puerta", async () => {
    seedSources(goodManifest());
    const bundleUri = await createPortableBundle("/mock/b.db");
    expect((await validateBackup(bundleUri)).valid).toBe(true);
  });

  it("un bundle con la base manipulada se declara inválido EN LA PUERTA", async () => {
    seedSources(goodManifest());
    const bundleUri = await createPortableBundle("/mock/b.db");
    const parsed = JSON.parse(dec(store.files.get(bundleUri)!));
    // Se cambia un byte de la base sin tocar el manifest: el base64
    // sigue siendo válido y del mismo tamaño.
    const chars = parsed.db.split("");
    chars[120] = chars[120] === "A" ? "B" : "A";
    parsed.db = chars.join("");
    store.files.set(bundleUri, enc(JSON.stringify(parsed)));
    const v = await validateBackup(bundleUri);
    expect(v.valid).toBe(false);
    expect(v.reasonCode).toBe("corrupt");
  });

  it("un bundle con el conocimiento manipulado se declara inválido en la puerta", async () => {
    seedSources(goodManifest());
    const bundleUri = await createPortableBundle("/mock/b.db");
    const parsed = JSON.parse(dec(store.files.get(bundleUri)!));
    const chars = parsed.knowledge.split("");
    chars[80] = chars[80] === "A" ? "B" : "A";
    parsed.knowledge = chars.join("");
    store.files.set(bundleUri, enc(JSON.stringify(parsed)));
    expect((await validateBackup(bundleUri)).valid).toBe(false);
  });

  it("un bundle de otra instalación (fingerprint distinto) se declara inválido en la puerta", async () => {
    seedSources({ ...goodManifest(), dekFingerprint: "00".repeat(32) });
    const bundleUri = await createPortableBundle("/mock/b.db");
    const v = await validateBackup(bundleUri);
    expect(v.valid).toBe(false);
    expect(v.reasonCode).toBe("otherInstall");
  });
});

describe("F6-2 · el respaldo nace con nombre temporal y se renombra al completar", () => {
  function seedLive() {
    store.files.set("/mock/SQLite/nido_memory.db", pseudoRandom(3000, 11));
    store.files.set("/mock/SQLite/nido_knowledge.db", pseudoRandom(2000, 13));
  }

  it("si la creación muere a mitad, ningún fichero lleva aún el nombre definitivo", async () => {
    seedLive();
    store.failKnowledgeCopy = true;
    await expect(createBackup(DEST)).rejects.toThrow();
    expect(store.finalExistedAtKnowledgeCopy).toBe(false);
    expect(store.files.has(DEST)).toBe(false);
    expect(store.files.has(`${DEST}.manifest.json`)).toBe(false);
  });

  it("al completar, el grupo entero lleva el nombre definitivo y valida", async () => {
    seedLive();
    await createBackup(DEST);
    expect(store.files.has(DEST)).toBe(true);
    expect(store.files.has("/mock/nido-backup-2026-12-21T00-00-00.knowledge.db")).toBe(true);
    expect(store.files.has(`${DEST}.manifest.json`)).toBe(true);
    for (const name of store.files.keys()) {
      expect(name).not.toContain(".partial-");
    }
    const manifest = JSON.parse(dec(store.files.get(`${DEST}.manifest.json`)!));
    expect(manifest.sha256).toBe(sha256Hex(store.files.get(DEST)!));
    expect((await validateBackup(DEST)).valid).toBe(true);
  });
});

describe("F6-3 · restaurar comprueba el espacio antes de tocar nada", () => {
  it("con espacio insuficiente avisa antes de tocar nada y no deja copia previa", async () => {
    const LIVE = pseudoRandom(3000, 21);
    const BK = pseudoRandom(3000, 23);
    store.files.set("/mock/SQLite/nido_memory.db", LIVE);
    store.files.set("/mock/bk.db", BK);
    store.files.set(
      "/mock/bk.db.manifest.json",
      enc(JSON.stringify({ version: 1, sha256: sha256Hex(BK), sha256Kind: "bytes", dekFingerprint: FINGERPRINT }))
    );
    store.freeDisk = 100; // no cabe ni la copia previa
    await expect(restoreBackup("/mock/bk.db")).rejects.toMatchObject({ code: "storage" });
    expect(store.files.get("/mock/SQLite/nido_memory.db")).toEqual(LIVE);
    for (const name of store.files.keys()) {
      expect(name).not.toContain(".pre-restore-");
    }
  });
});
