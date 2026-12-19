/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * S5 (auditoría de Claude, verificada por la casa 2026-12-19):
 * la rotación de la DEK corría con las conexiones vivas abiertas.
 * El único llamante pasa un abridor de conexiones NUEVAS, así que
 * los ficheros se rekeyeaban mientras databaseManager (memoria)
 * y rag/db (conocimiento) seguían con sus conexiones sobre los
 * mismos ficheros. La cura cierra las dos conexiones vivas tras
 * escribir el staging y ANTES del primer rekey; si un cierre
 * falla, la rotación no empieza (fail-closed).
 */

const events = vi.hoisted(() => [] as string[]);
const vaultSettings = vi.hoisted(() => new Map<string, string>());
// Qué cierre vivo falla en cada caso (null = ninguno): la prueba
// fail-closed lo arma antes de llamar a la rotación.
const closeFailure = vi.hoisted(() => ({ failOn: null as null | "memoria" | "conocimiento" }));

vi.mock("../privacy/keyManager", () => ({
  getDatabaseKeyHex: vi.fn().mockResolvedValue("a".repeat(64)),
  readVaultSetting: async (k: string) => vaultSettings.get(k) ?? null,
  writeVaultSetting: async (k: string, v: string | null) => {
    if (v === null) vaultSettings.delete(k);
    else vaultSettings.set(k, v);
  },
}));

vi.mock("./biometricGate", () => ({
  requireUnlock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("./secureDatabase", () => ({
  MANAGED_DB_NAMES: ["nido_memory.db", "nido_knowledge.db", "aoair_knowledge.db"],
  getCurrentDriver: vi.fn().mockReturnValue({
    dbDir: () => "/data/data/app/SQLite/",
    exists: vi.fn().mockResolvedValue(true),
  }),
}));

vi.mock("expo-crypto", () => ({
  getRandomBytesAsync: vi.fn().mockResolvedValue(new Uint8Array(32).fill(0x42)),
}));

vi.mock("expo-file-system/legacy", () => ({
  writeAsStringAsync: vi.fn().mockImplementation(async () => {
    events.push("staging-write");
  }),
  deleteAsync: vi.fn().mockImplementation(async () => {
    events.push("staging-delete");
  }),
  documentDirectory: "/data/data/app/",
}));

vi.mock("./databaseManager", () => ({
  closeDatabase: async () => {
    if (closeFailure.failOn === "memoria") throw new Error("cierre de memoria fallido");
    events.push("cierre-memoria");
  },
}));

vi.mock("../rag/db", () => ({
  closeDb: async () => {
    if (closeFailure.failOn === "conocimiento") throw new Error("cierre de conocimiento fallido");
    events.push("cierre-conocimiento");
  },
}));

beforeEach(() => {
  events.length = 0;
  vaultSettings.clear();
  closeFailure.failOn = null;
});

describe("rotateAllDatabaseKeys — S5: las conexiones vivas se cierran antes del rekey", () => {
  it("cierre de memoria y de conocimiento preceden a la primera apertura de rekey", async () => {
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const openDb = vi.fn().mockImplementation(async (path: string) => {
      events.push(`open:${path.split("/").pop()}`);
      return {
        exec: vi.fn().mockImplementation(async (sql: string) => {
          if (sql.includes("PRAGMA rekey")) events.push(`rekey:${path.split("/").pop()}`);
        }),
        close: vi.fn().mockResolvedValue(undefined),
      };
    });
    const storeDek = vi.fn().mockResolvedValue(undefined);
    const result = await rotateAllDatabaseKeys(openDb, storeDek, "/tmp/staging.json");
    expect(result.ok).toBe(true);
    const cMem = events.indexOf("cierre-memoria");
    const cKb = events.indexOf("cierre-conocimiento");
    const firstOpen = events.findIndex((e) => e.startsWith("open:"));
    expect(cMem, "la conexión de memoria se cierra").toBeGreaterThanOrEqual(0);
    expect(cKb, "la conexión de conocimiento se cierra").toBeGreaterThanOrEqual(0);
    expect(cMem).toBeLessThan(firstOpen);
    expect(cKb).toBeLessThan(firstOpen);
    // Y la rotación completa su curso: 3 rekeys y la DEK guardada.
    expect(events.filter((e) => e.startsWith("rekey:")).length).toBe(3);
    expect(storeDek).toHaveBeenCalledTimes(1);
  });

  it("fail-closed · si el cierre de memoria falla, la rotación no empieza: ni una apertura, ni un rekey, ni DEK guardada, y el staging queda escrito", async () => {
    closeFailure.failOn = "memoria";
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const openDb = vi.fn().mockImplementation(async (path: string) => {
      events.push(`open:${path.split("/").pop()}`);
      return {
        exec: vi.fn().mockImplementation(async (sql: string) => {
          if (sql.includes("PRAGMA rekey")) events.push(`rekey:${path.split("/").pop()}`);
        }),
        close: vi.fn().mockResolvedValue(undefined),
      };
    });
    const storeDek = vi.fn().mockResolvedValue(undefined);
    const result = await rotateAllDatabaseKeys(openDb, storeDek, "/tmp/staging.json");
    expect(result.ok).toBe(false);
    expect(result.code).toBe("closeFailed");
    // Nada se abrió ni se rekeyeó: la rotación no empezó.
    expect(openDb).not.toHaveBeenCalled();
    expect(events.some((e) => e.startsWith("open:"))).toBe(false);
    expect(events.some((e) => e.startsWith("rekey:"))).toBe(false);
    expect(storeDek).not.toHaveBeenCalled();
    // El staging SÍ quedó escrito (paso 5, antes del cierre) y no
    // se borró: la convergencia del arranque lo resuelve sin
    // tocar el keystore.
    expect(events).toContain("staging-write");
    expect(events).not.toContain("staging-delete");
  });

  it("fail-closed · si el cierre de conocimiento falla tras cerrar memoria, tampoco se rekeya nada y el staging queda en pie", async () => {
    closeFailure.failOn = "conocimiento";
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const openDb = vi.fn().mockImplementation(async (path: string) => {
      events.push(`open:${path.split("/").pop()}`);
      return {
        exec: vi.fn().mockImplementation(async (sql: string) => {
          if (sql.includes("PRAGMA rekey")) events.push(`rekey:${path.split("/").pop()}`);
        }),
        close: vi.fn().mockResolvedValue(undefined),
      };
    });
    const storeDek = vi.fn().mockResolvedValue(undefined);
    const result = await rotateAllDatabaseKeys(openDb, storeDek, "/tmp/staging.json");
    expect(result.ok).toBe(false);
    expect(result.code).toBe("closeFailed");
    // Memoria sí cerró; conocimiento falló; la rotación no siguió.
    expect(events).toContain("cierre-memoria");
    expect(openDb).not.toHaveBeenCalled();
    expect(events.some((e) => e.startsWith("rekey:"))).toBe(false);
    expect(storeDek).not.toHaveBeenCalled();
    expect(events).toContain("staging-write");
    expect(events).not.toContain("staging-delete");
  });
});
