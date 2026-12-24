/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * SN-3 (auditoría 2026-12-23): si una base viva no se deja cerrar (cierre
 * estricto, DbCloseError), la rotación no recifra nada: sale con «busy»,
 * borra su staging (ninguna base cambió) y reabre lo que sí cerró. Antes,
 * desde de678793, el cierre nunca fallaba y la rotación seguía con la
 * conexión vieja abierta. Los gestores se simulan; su cierre estricto real
 * se prueba en databaseManager.lifecycle.test.ts y rag/db.lifecycle.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { DbCloseError } from "../utils/closeOrWarn";

const fsx = vi.hoisted(() => ({ files: new Map<string, string>(), deletes: [] as string[] }));
const mgr = vi.hoisted(() => ({
  closeDatabase: vi.fn(async (_o?: { strict?: boolean }) => {}),
  getDatabase: vi.fn(async () => ({})),
  closeDb: vi.fn(async (_o?: { strict?: boolean }) => {}),
  getDb: vi.fn(async () => ({})),
}));

vi.mock("../privacy/keyManager", () => ({ getDatabaseKeyHex: vi.fn().mockResolvedValue("a".repeat(64)) }));
vi.mock("./biometricGate", () => ({ requireUnlock: vi.fn().mockResolvedValue(undefined) }));
vi.mock("./databaseManager", () => ({ closeDatabase: mgr.closeDatabase, getDatabase: mgr.getDatabase }));
vi.mock("../rag/db", () => ({ closeDb: mgr.closeDb, getDb: mgr.getDb }));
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
  writeAsStringAsync: async (p: string, c: string) => void fsx.files.set(p, c),
  deleteAsync: async (p: string) => {
    fsx.deletes.push(p);
    fsx.files.delete(p);
  },
}));

import { rotateAllDatabaseKeys } from "./keyRotation";

const keys = () => {
  let k: string | null = null;
  return { get: async () => k, set: async (h: string) => void (k = h) };
};

beforeEach(() => {
  fsx.files.clear();
  fsx.deletes.length = 0;
  for (const f of Object.values(mgr)) f.mockClear();
});

describe("SN-3: rotar con una base que no se deja cerrar", () => {
  it("los cierres se piden en modo estricto", async () => {
    const openDb = vi.fn(async () => ({ exec: async () => {}, close: async () => {} }));
    const r = await rotateAllDatabaseKeys(openDb, async () => {}, "/d/rekey-staging.json", "rotar", keys(), true);
    expect(r.ok).toBe(true);
    expect(mgr.closeDatabase).toHaveBeenCalledWith({ strict: true });
    expect(mgr.closeDb).toHaveBeenCalledWith({ strict: true });
  });

  it("sale con «busy» sin recifrar ninguna base, sin staging y reabriendo la que cerró", async () => {
    mgr.closeDb.mockImplementationOnce(async () => {
      throw new DbCloseError("los documentos", new Error("unable to close due to unfinalized statements"));
    });
    const openDb = vi.fn(async () => ({ exec: async () => {}, close: async () => {} }));
    const storeDek = vi.fn(async () => {});
    const r = await rotateAllDatabaseKeys(openDb, storeDek, "/d/rekey-staging.json", "rotar", keys(), true);
    expect(r.ok).toBe(false);
    expect(r.code).toBe("busy");
    expect(openDb).not.toHaveBeenCalled();
    expect(storeDek).not.toHaveBeenCalled();
    expect(fsx.files.has("/d/rekey-staging.json")).toBe(false);
    // La memoria sí cerró: se reabre.
    expect(mgr.getDatabase).toHaveBeenCalled();
  });
});
