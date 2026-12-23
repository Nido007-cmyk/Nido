/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * SN-2 (auditoría 2026-12-23): rotar la clave con un Keystore que no
 * guarda la DEK nueva (rama storeFailed). Si una base no se deja volver a
 * la clave vieja (disco lleno, base ocupada), el staging NO se borra: es la
 * única copia de la DEK nueva con la que quedó cifrada. La recuperación del
 * siguiente arranque la converge. Con SQLCipher simulado: cada base es un
 * estado «old»/«new» según el último PRAGMA rekey que aceptó.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const fsx = vi.hoisted(() => ({ files: new Map<string, string>(), deletes: [] as string[] }));

vi.mock("../privacy/keyManager", () => ({
  getDatabaseKeyHex: vi.fn().mockResolvedValue("a".repeat(64)),
}));
vi.mock("./biometricGate", () => ({ requireUnlock: vi.fn().mockResolvedValue(undefined) }));
vi.mock("./databaseManager", () => ({ closeDatabase: vi.fn(async () => {}), getDatabase: vi.fn(async () => ({})) }));
vi.mock("../rag/db", () => ({ closeDb: vi.fn(async () => {}), getDb: vi.fn(async () => ({})) }));
vi.mock("./secureDatabase", () => ({
  MANAGED_DB_NAMES: ["nido_memory.db", "nido_knowledge.db"],
  getCurrentDriver: () => ({ dbDir: () => "/d/SQLite/", exists: async () => true }),
  beginRekeyGate: () => {},
  endRekeyGate: () => {},
  getRekeyGate: () => null,
}));
vi.mock("expo-crypto", () => ({ getRandomBytesAsync: vi.fn().mockResolvedValue(new Uint8Array(32).fill(0x42)) }));
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "/d/",
  getInfoAsync: async (p: string) => ({ exists: fsx.files.has(p) }),
  readAsStringAsync: async (p: string) => {
    const c = fsx.files.get(p);
    if (c === undefined) throw new Error(`no such file ${p}`);
    return c;
  },
  writeAsStringAsync: async (p: string, c: string) => void fsx.files.set(p, c),
  deleteAsync: async (p: string) => {
    fsx.deletes.push(p);
    fsx.files.delete(p);
  },
}));

import { checkStaleRekeyStaging, rotateAllDatabaseKeys } from "./keyRotation";

const OLD = "a".repeat(64);
const NEW = "42".repeat(32);
const STAGING = "/d/rekey-staging.json";
const MEM = "/d/SQLite/nido_memory.db";
const KB = "/d/SQLite/nido_knowledge.db";

function stagingKeys() {
  let k: string | null = null;
  return { get: async () => k, set: async (h: string) => void (k = h) };
}

/** Bases simuladas: abren solo con la clave que tienen; el rekey la cambia. */
function fakeDbs(failRevertFor: string | null) {
  const state = new Map<string, string>([
    [MEM, OLD],
    [KB, OLD],
  ]);
  let reverting = false;
  const openDb = async (path: string, dek: string) => {
    if (state.get(path) !== dek) throw new Error("file is not a database");
    return {
      exec: async (sql: string) => {
        const m = /x'([0-9a-f]{64})'/.exec(sql);
        if (!m) return;
        if (m[1] === OLD && reverting && path === failRevertFor) throw new Error("database or disk is full");
        state.set(path, m[1]);
      },
      close: async () => {},
    };
  };
  return { state, openDb, startReverting: () => void (reverting = true) };
}

beforeEach(() => {
  fsx.files.clear();
  fsx.deletes.length = 0;
});

describe("SN-2: storeFailed no borra la única copia de la DEK nueva", () => {
  it("una base que no vuelve conserva el staging, y el arranque siguiente la recupera", async () => {
    const keys = stagingKeys();
    const dbs = fakeDbs(KB);
    let keystore = OLD;
    const r = await rotateAllDatabaseKeys(
      dbs.openDb,
      async () => {
        dbs.startReverting();
        throw new Error("keystore no disponible");
      },
      STAGING,
      "rotar",
      keys,
      true,
    );
    expect(r.ok).toBe(false);
    expect(r.code).toBe("storeFailedPending");
    expect(dbs.state.get(KB)).toBe(NEW);
    expect(dbs.state.get(MEM)).toBe(OLD);
    expect(fsx.files.has(STAGING)).toBe(true);

    // Siguiente arranque, con el Keystore ya sano: converge las dos.
    const rec = await checkStaleRekeyStaging(STAGING, async (hex) => void (keystore = hex), dbs.openDb, keys);
    expect(rec.recovered).toBe(true);
    expect(keystore).toBe(NEW);
    expect(dbs.state.get(KB)).toBe(NEW);
    expect(dbs.state.get(MEM)).toBe(NEW);
    expect(fsx.files.has(STAGING)).toBe(false);
  });

  it("si todas vuelven, el staging sobra y se borra, y el código sigue siendo storeFailed", async () => {
    const keys = stagingKeys();
    const dbs = fakeDbs(null);
    const r = await rotateAllDatabaseKeys(
      dbs.openDb,
      async () => {
        dbs.startReverting();
        throw new Error("keystore no disponible");
      },
      STAGING,
      "rotar",
      keys,
      true,
    );
    expect(r.code).toBe("storeFailed");
    expect(dbs.state.get(KB)).toBe(OLD);
    expect(dbs.state.get(MEM)).toBe(OLD);
    expect(fsx.files.has(STAGING)).toBe(false);
  });
});
