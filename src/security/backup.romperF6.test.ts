/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ROMPER F6-5 (Tanda F-alto, 2026-12-21) — escudo permanente.
 *
 * La verificación V-MEMORIA replicó el hallazgo: `readFileBytes` hacía
 * coexistir base64 + string binario + Uint8Array = 3,33× el fichero
 * (+439 MB de RSS con 100 MB), y createPortableBundle /
 * extractPortableBundle / validateBundle cargaban el bundle entero en
 * strings varias veces más, sin ninguna puerta de presión.
 *
 * Este escudo convierte esa réplica en prueba:
 *  - ningún camino de respaldo pide ni recibe un trozo mayor que el
 *    bloque declarado (el pico queda acotado a los bloques, no al
 *    fichero): se instrumentan las lecturas y las escrituras;
 *  - el hash por bloques da IDÉNTICO resultado que el cálculo entero
 *    de antes, en sus dos clases (bytes reales y legacy de ≤0.1.61);
 *  - el bundle se crea y se extrae por partes y el contenido sale
 *    byte a byte igual;
 *  - la puerta EC-6 (almacenamiento) rechaza la operación ANTES de
 *    leer el fichero cuando el disco no tiene sitio para el resultado.
 */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Bloque sellado de la cura: ningún trozo supera este tamaño. */
const CHUNK = 3 * 349_524; // 1_048_572 bytes, múltiplo de 3 y de 4
const TEXT_CHUNK = 262_144;

const store = vi.hoisted(() => ({
  files: new Map<string, Uint8Array>(),
  readCalls: [] as Array<{ uri: string; length?: number; returned: number }>,
  writeLens: [] as number[],
  freeDisk: null as number | null,
}));

function enc(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}
function dec(b: Uint8Array): string {
  return new TextDecoder().decode(b);
}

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
    const out =
      opts?.encoding === "base64" ? Buffer.from(slice).toString("base64") : dec(slice);
    store.readCalls.push({ uri, length: opts?.length, returned: out.length });
    return out;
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
    const d = store.files.get(from);
    if (d === undefined) throw new Error("no file");
    store.files.set(to, d);
  },
  deleteAsync: async (uri: string) => {
    store.files.delete(uri);
  },
  makeDirectoryAsync: async () => {},
  readDirectoryAsync: async () => [],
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
          store.writeLens.push(bytes.length);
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

// Sin clave en el teléfono: la validación del .db se apoya en el manifest.
vi.mock("../privacy/keyManager", async () => {
  const { backupKeyManagerModule } = await import("./secureDbTestHarness");
  return backupKeyManagerModule({ dekHex: null });
});
vi.mock("expo-sqlite", () => ({ openDatabaseAsync: async () => undefined }));
vi.mock("./secureDatabase", () => ({
  WAL_CHECKPOINT_SQL: "PRAGMA wal_checkpoint(TRUNCATE);",
  beginRestoreGate: () => {},
  endRestoreGate: () => {},
}));
vi.mock("./databaseManager", () => ({ getDatabase: async () => ({}), closeDatabase: async () => {} }));

import { createPortableBundle, extractPortableBundle, knowledgeBackupUriFor, validateBackup } from "./backup";
import * as backupModule from "./backup";

const CHUNK_DECLARED = (backupModule as { BACKUP_CHUNK_BYTES?: number }).BACKUP_CHUNK_BYTES ?? CHUNK;

function pseudoRandom(n: number, seed: number): Uint8Array {
  const out = new Uint8Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    out[i] = (x >> 8) & 0xff;
  }
  return out;
}

beforeEach(() => {
  store.files.clear();
  store.readCalls.length = 0;
  store.writeLens.length = 0;
  store.freeDisk = null;
});

describe("F6-5 · el hash de respaldo va por bloques y da lo mismo", () => {
  const DB = pseudoRandom(3 * 1024 * 1024 + 123, 42);
  const REAL = createHash("sha256").update(DB).digest("hex");
  const LEGACY = createHash("sha256").update(Buffer.from(DB).toString("latin1"), "utf8").digest("hex");

  function putDb(manifest: Record<string, unknown>) {
    store.files.set("/mock/r.db", DB);
    store.files.set("/mock/r.db.manifest.json", enc(JSON.stringify(manifest)));
  }

  it("sha256Kind bytes: válido, y ninguna lectura supera el bloque", async () => {
    putDb({ version: 1, sha256: REAL, sha256Kind: "bytes" });
    const r = await validateBackup("/mock/r.db");
    expect(r.valid).toBe(true);
    const reads = store.readCalls.filter((c) => c.uri === "/mock/r.db");
    expect(reads.length).toBeGreaterThanOrEqual(3);
    for (const c of reads) {
      expect(c.length, "toda lectura del fichero entero va acotada al bloque").toBeDefined();
      expect(c.length!).toBeLessThanOrEqual(CHUNK_DECLARED);
      // La string base64 viva en el pico es como mucho la del bloque.
      expect(c.returned).toBeLessThanOrEqual(Math.ceil(CHUNK_DECLARED / 3) * 4);
    }
  });

  it("legacy (≤0.1.61): el hash por bloques coincide con el cálculo entero viejo", async () => {
    putDb({ version: 1, sha256: LEGACY });
    const r = await validateBackup("/mock/r.db");
    expect(r.valid).toBe(true);
    const reads = store.readCalls.filter((c) => c.uri === "/mock/r.db");
    expect(reads.length).toBeGreaterThanOrEqual(3);
  });

  it("un archivo cambiado sigue sin pasar (el hash nuevo no es un trámite)", async () => {
    putDb({ version: 1, sha256: REAL, sha256Kind: "bytes" });
    const changed = new Uint8Array(DB);
    changed[2_000_000] ^= 1;
    store.files.set("/mock/r.db", changed);
    expect((await validateBackup("/mock/r.db")).valid).toBe(false);
  });
});

describe("F6-5 · el bundle se crea y se extrae por partes", () => {
  const DB = pseudoRandom(2 * 1024 * 1024 + 77, 7);
  const KB = pseudoRandom(1024 * 1024 + 31, 99);
  // EC-5 (F6-1, Tanda F): la puerta del bundle comprueba el SHA del
  // manifest contra los bytes: el manifest declara las huellas
  // reales de las dos bases (sin clave en el teléfono, el
  // fingerprint no se contrasta).
  const MANIFEST = {
    version: 1,
    sha256: createHash("sha256").update(DB).digest("hex"),
    sha256Kind: "bytes",
    knowledgeSha256: createHash("sha256").update(KB).digest("hex"),
    dekFingerprint: "b".repeat(64),
    createdAt: "2026-12-01T00:00:00.000Z",
  };

  function putSources() {
    store.files.set("/mock/b.db", DB);
    store.files.set("/mock/b.knowledge.db", KB);
    store.files.set("/mock/b.db.manifest.json", enc(JSON.stringify(MANIFEST)));
  }

  it("createPortableBundle: lecturas y escrituras acotadas al bloque; contenido idéntico", async () => {
    putSources();
    const bundleUri = await createPortableBundle("/mock/b.db");
    const reads = store.readCalls.filter((c) => c.uri === "/mock/b.db" || c.uri === "/mock/b.knowledge.db");
    expect(reads.length).toBeGreaterThanOrEqual(3);
    for (const c of reads) {
      expect(c.length).toBeDefined();
      expect(c.length!).toBeLessThanOrEqual(CHUNK_DECLARED);
    }
    // La escritura del bundle va por partes (API de fichero), nunca un
    // solo string con el bundle entero.
    expect(store.writeLens.length).toBeGreaterThanOrEqual(3);
    for (const n of store.writeLens) expect(n).toBeLessThanOrEqual(CHUNK_DECLARED * 2);
    const bundle = JSON.parse(dec(store.files.get(bundleUri)!));
    expect(bundle.format).toBe("nidobackup");
    expect(bundle.manifest).toEqual(MANIFEST);
    expect(new Uint8Array(Buffer.from(bundle.db, "base64"))).toEqual(DB);
    expect(new Uint8Array(Buffer.from(bundle.knowledge, "base64"))).toEqual(KB);
  });

  it("extractPortableBundle: lecturas acotadas al bloque de texto; bytes idénticos", async () => {
    putSources();
    const bundleUri = await createPortableBundle("/mock/b.db");
    store.readCalls.length = 0;
    store.writeLens.length = 0;
    const dbUri = await extractPortableBundle(bundleUri, "/mock/");
    expect(store.files.get(dbUri)).toEqual(DB);
    const kbUri = knowledgeBackupUriFor(dbUri);
    expect(store.files.get(kbUri)).toEqual(KB);
    const reads = store.readCalls.filter((c) => c.uri === bundleUri);
    expect(reads.length).toBeGreaterThanOrEqual(3);
    for (const c of reads) {
      expect(c.length).toBeDefined();
      expect(c.length!).toBeLessThanOrEqual(TEXT_CHUNK);
    }
    for (const n of store.writeLens) expect(n).toBeLessThanOrEqual(CHUNK_DECLARED);
  });

  it("validateBundle no carga el bundle entero: lecturas acotadas y veredicto igual", async () => {
    putSources();
    const bundleUri = await createPortableBundle("/mock/b.db");
    store.readCalls.length = 0;
    const r = await validateBackup(bundleUri);
    expect(r.valid).toBe(true);
    const reads = store.readCalls.filter((c) => c.uri === bundleUri);
    expect(reads.length).toBeGreaterThanOrEqual(3);
    for (const c of reads) {
      expect(c.length).toBeDefined();
      expect(c.length!).toBeLessThanOrEqual(TEXT_CHUNK);
      expect(c.returned).toBeLessThanOrEqual(TEXT_CHUNK);
    }
  });

  it("un bundle manipulado se sigue declarando inválido en la puerta", async () => {
    putSources();
    const bundleUri = await createPortableBundle("/mock/b.db");
    const tampered = JSON.parse(dec(store.files.get(bundleUri)!));
    tampered.format = "otro";
    store.files.set(bundleUri, enc(JSON.stringify(tampered)));
    expect((await validateBackup(bundleUri)).valid).toBe(false);
  });
});

describe("F6-5 · puerta EC-6 de almacenamiento antes de la operación", () => {
  it("createPortableBundle con disco insuficiente se rechaza ANTES de leer los ficheros", async () => {
    store.files.set("/mock/b.db", pseudoRandom(1024 * 1024, 3));
    store.files.set("/mock/b.db.manifest.json", enc(JSON.stringify({ version: 1 })));
    store.freeDisk = 1024; // no cabe ni el bundle de salida
    await expect(createPortableBundle("/mock/b.db")).rejects.toMatchObject({ code: "storage" });
    expect(store.readCalls.filter((c) => c.uri === "/mock/b.db").length).toBe(0);
  });

  it("extractPortableBundle con disco insuficiente se rechaza ANTES de leer el bundle", async () => {
    const bundle = { format: "nidobackup", version: 1, manifest: { sha256: "a", dekFingerprint: "b" }, db: "QUJD".repeat(1000), knowledge: null };
    store.files.set("/mock/x.nidobackup.json", enc(JSON.stringify(bundle)));
    store.freeDisk = 1024;
    await expect(extractPortableBundle("/mock/x.nidobackup.json", "/mock/")).rejects.toMatchObject({ code: "storage" });
    expect(store.readCalls.filter((c) => c.uri === "/mock/x.nidobackup.json").length).toBe(0);
  });
});
