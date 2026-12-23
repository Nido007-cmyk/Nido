/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { at } from "../testing/at";

// FIX 2026-10-09 (CR2-PATH, CR2-MULTIDB): tests para rotateAllDatabaseKeys.
// Verifica que:
// 1. Rota TODAS las DBs de MANAGED_DB_NAMES con el mismo DEK nuevo
// 2. El staging lista todas las rutas (no una sola)
// 3. Si el keystore falla, revierte TODAS las DBs

const vaultSettings = vi.hoisted(() => new Map<string, string>());
vi.mock("../privacy/keyManager", () => ({
  getDatabaseKeyHex: vi.fn().mockResolvedValue("a".repeat(64)),
  // El archivo de rotación va cifrado con una llave en SecureStore.
  readVaultSetting: async (k: string) => vaultSettings.get(k) ?? null,
  writeVaultSetting: async (k: string, v: string | null) => {
    if (v === null) vaultSettings.delete(k);
    else vaultSettings.set(k, v);
  },
}));

vi.mock("./biometricGate", () => ({
  requireUnlock: vi.fn().mockResolvedValue(undefined),
}));

// S5: los gestores vivos, con un registro de eventos compartido.
// La puerta de rekey del mock de secureDatabase reproduce la real
// (mismo contrato: begin instala una promesa, end la resuelve, get
// la expone) y los gestores simulados la consultan al abrir, igual
// que los de producción consultan getRekeyGate().
const liveEvents = vi.hoisted(() => [] as string[]);
const rekeyGateState = vi.hoisted(() => ({
  gate: null as Promise<void> | null,
  resolve: null as (() => void) | null,
}));
vi.mock("./databaseManager", () => ({
  closeDatabase: vi.fn(async () => { liveEvents.push("close:memory"); }),
  getDatabase: vi.fn(async () => {
    if (rekeyGateState.gate) await rekeyGateState.gate;
    liveEvents.push("open:memory");
    return {};
  }),
}));
vi.mock("../rag/db", () => ({
  closeDb: vi.fn(async () => { liveEvents.push("close:knowledge"); }),
  getDb: vi.fn(async () => {
    if (rekeyGateState.gate) await rekeyGateState.gate;
    liveEvents.push("open:knowledge");
    return {};
  }),
}));

vi.mock("./secureDatabase", () => ({
  MANAGED_DB_NAMES: ["nido_memory.db", "nido_knowledge.db", "aoair_knowledge.db"],
  getCurrentDriver: vi.fn().mockReturnValue({
    dbDir: () => "/data/data/app/SQLite/",
    exists: vi.fn().mockResolvedValue(true),
  }),
  beginRekeyGate: () => {
    if (rekeyGateState.gate) return;
    rekeyGateState.gate = new Promise<void>((resolve) => { rekeyGateState.resolve = resolve; });
  },
  endRekeyGate: () => {
    const resolve = rekeyGateState.resolve;
    rekeyGateState.gate = null;
    rekeyGateState.resolve = null;
    resolve?.();
  },
  getRekeyGate: () => rekeyGateState.gate,
}));

vi.mock("expo-crypto", () => ({
  getRandomBytesAsync: vi.fn().mockResolvedValue(new Uint8Array(32).fill(0x42)),
}));

const mockWrite = vi.fn();
const mockDelete = vi.fn();
vi.mock("expo-file-system/legacy", () => ({
  writeAsStringAsync: (...args: unknown[]) => mockWrite(...args),
  deleteAsync: (...args: unknown[]) => mockDelete(...args),
  documentDirectory: "/data/data/app/",
}));

describe("rotateAllDatabaseKeys — S9: la puerta de secretos se pasa una sola vez", () => {
  afterEach(async () => {
    const gate = await import("./biometricGate");
    (gate.requireUnlock as any).mockReset();
    (gate.requireUnlock as any).mockResolvedValue(undefined);
  });

  const openDbOk = () =>
    vi.fn().mockResolvedValue({
      exec: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    });

  it("sin la atestación, un teléfono sin bloqueo sigue muriendo en authFailed (la forma vieja)", async () => {
    const gate = await import("./biometricGate");
    (gate.requireUnlock as any).mockRejectedValue(
      new Error("Este dispositivo no tiene biometría ni credencial del sistema configurada.")
    );
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const result = await rotateAllDatabaseKeys(openDbOk(), vi.fn().mockResolvedValue(undefined), "/tmp/staging.json");
    expect(result.ok).toBe(false);
    expect(result.code).toBe("authFailed");
  });

  it("con la puerta ya pasada por el llamante, la rotación no vuelve a pedir desbloqueo y rota", async () => {
    const gate = await import("./biometricGate");
    (gate.requireUnlock as any).mockRejectedValue(
      new Error("Este dispositivo no tiene biometría ni credencial del sistema configurada.")
    );
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const openDb = openDbOk();
    const result = await rotateAllDatabaseKeys(
      openDb,
      vi.fn().mockResolvedValue(undefined),
      "/tmp/staging.json",
      "Rotar clave de cifrado",
      undefined,
      true
    );
    expect(result.ok).toBe(true);
    expect(openDb).toHaveBeenCalledTimes(3);
    expect(gate.requireUnlock).not.toHaveBeenCalled();
  });
});

describe("rotateAllDatabaseKeys — S5: la rotación cierra las bases vivas antes y las reabre después", () => {
  beforeEach(() => {
    liveEvents.length = 0;
    rekeyGateState.gate = null;
    rekeyGateState.resolve = null;
  });

  it("cierra memoria y conocimiento antes del primer rekey y las reabre al terminar", async () => {
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const openDb = vi.fn().mockImplementation(async (path: string) => {
      liveEvents.push(`rekey:${path.split("/").pop()}`);
      return {
        exec: vi.fn().mockResolvedValue(undefined),
        close: vi.fn().mockResolvedValue(undefined),
      };
    });
    const result = await rotateAllDatabaseKeys(openDb, vi.fn().mockResolvedValue(undefined), "/tmp/staging.json");
    expect(result.ok).toBe(true);
    const firstRekey = liveEvents.findIndex((e) => e.startsWith("rekey:"));
    expect(liveEvents.indexOf("close:memory")).toBeGreaterThanOrEqual(0);
    expect(at(liveEvents, "close:memory")).toBeLessThan(firstRekey);
    expect(at(liveEvents, "close:knowledge")).toBeLessThan(firstRekey);
    expect(liveEvents.indexOf("open:memory")).toBeGreaterThan(firstRekey);
    expect(liveEvents.indexOf("open:knowledge")).toBeGreaterThan(firstRekey);
  });

  it("barrera S5: una apertura de un gestor NO atraviesa la rotación en curso; espera y abre detrás de ella", async () => {
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const { getDatabase } = await import("./databaseManager");
    let releaseRekey!: () => void;
    const rekeyHeld = new Promise<void>((r) => { releaseRekey = r; });
    let rekeyStarted!: () => void;
    const rekeyInFlight = new Promise<void>((r) => { rekeyStarted = r; });
    const openDb = vi.fn().mockImplementation(async (path: string) => {
      liveEvents.push(`rekey:${path.split("/").pop()}`);
      return {
        exec: vi.fn().mockImplementation(async () => { rekeyStarted(); await rekeyHeld; }),
        close: vi.fn().mockResolvedValue(undefined),
      };
    });
    const rotation = rotateAllDatabaseKeys(openDb, vi.fn().mockResolvedValue(undefined), "/tmp/staging.json");
    await rekeyInFlight; // la rotación está recifrando, con la puerta subida

    let opened = false;
    const opening = getDatabase().then(() => { opened = true; });
    // Varios ciclos de microtareas: sin barrera, la apertura se
    // colaría aquí con la clave vieja a mitad del recifrado.
    await new Promise((r) => setTimeout(r, 20));
    expect(opened).toBe(false);
    expect(liveEvents).not.toContain("open:memory");

    releaseRekey();
    const result = await rotation;
    expect(result.ok).toBe(true);
    await opening;
    expect(opened).toBe(true);
    const lastRekey = liveEvents.map((e, i) => [e, i] as const).filter(([e]) => e.startsWith("rekey:")).pop()![1];
    expect(liveEvents.indexOf("open:memory")).toBeGreaterThan(lastRekey);
  });

  it("si el rekey falla a mitad, las bases se reabren igual con la clave de antes", async () => {
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const openDb = vi.fn().mockResolvedValue({
      exec: vi.fn().mockRejectedValue(new Error("rekey imposible")),
      close: vi.fn().mockResolvedValue(undefined),
    });
    const result = await rotateAllDatabaseKeys(openDb, vi.fn().mockResolvedValue(undefined), "/tmp/staging.json");
    expect(result.ok).toBe(false);
    expect(liveEvents).toContain("close:memory");
    expect(liveEvents).toContain("open:memory");
    expect(liveEvents).toContain("open:knowledge");
  });
});

describe("rotateAllDatabaseKeys", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rota las 3 DBs con el mismo DEK nuevo", async () => {
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const execCalls: { path: string; sql: string }[] = [];
    const openDb = vi.fn().mockImplementation(async (path: string) => ({
      exec: vi.fn().mockImplementation(async (sql: string) => {
        execCalls.push({ path, sql });
      }),
      close: vi.fn().mockResolvedValue(undefined),
    }));
    const storeDek = vi.fn().mockResolvedValue(undefined);

    const result = await rotateAllDatabaseKeys(openDb, storeDek, "/tmp/staging.json");

    expect(result.ok).toBe(true);
    // 3 DBs abiertas
    expect(openDb).toHaveBeenCalledTimes(3);
    // Cada una recibió PRAGMA rekey con el mismo DEK
    const rekeySqls = execCalls.filter(c => c.sql.includes("PRAGMA rekey"));
    expect(rekeySqls).toHaveLength(3);
    const deks = new Set(rekeySqls.map(c => c.sql));
    expect(deks.size).toBe(1); // mismo DEK para las 3
    // Keystore guardado una vez
    expect(storeDek).toHaveBeenCalledTimes(1);
  });

  it("el staging lista todas las rutas", async () => {
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const openDb = vi.fn().mockResolvedValue({
      exec: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    });
    const storeDek = vi.fn().mockResolvedValue(undefined);

    await rotateAllDatabaseKeys(openDb, storeDek, "/tmp/staging.json");

    // 1 staging inicial + 3 actualizaciones de progreso (una por DB)
    expect(mockWrite).toHaveBeenCalledTimes(4);
    const [, content] = mockWrite.mock.calls[0];
    // En disco no hay claves en claro: el contenido va cifrado.
    expect(content as string).not.toContain("a".repeat(64));
    expect(content as string).not.toContain("42".repeat(32));
    const { openStaging } = await import("./stagingSeal");
    const parsed = JSON.parse(await openStaging(content as string));
    expect(parsed.dbPaths).toHaveLength(3);
    expect(parsed.dbPaths[0]).toContain("nido_memory.db");
    // El último staging debe listar las 3 como rekeyed
    const [, lastContent] = mockWrite.mock.calls[3];
    const lastParsed = JSON.parse(await openStaging(lastContent as string));
    expect(lastParsed.rekeyed).toHaveLength(3);
  });

  it("si el keystore falla, revierte las 3 DBs", async () => {
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const execCalls: string[] = [];
    const openDb = vi.fn().mockResolvedValue({
      exec: vi.fn().mockImplementation(async (sql: string) => {
        execCalls.push(sql);
      }),
      close: vi.fn().mockResolvedValue(undefined),
    });
    const storeDek = vi.fn().mockRejectedValue(new Error("keystore fail"));

    const result = await rotateAllDatabaseKeys(openDb, storeDek, "/tmp/staging.json");

    expect(result.ok).toBe(false);
    // 3 rekeys + 3 reverts = 6 PRAGMA rekey
    const rekeys = execCalls.filter(s => s.includes("PRAGMA rekey"));
    expect(rekeys).toHaveLength(6);
  });

  it("si una base falla a mitad, las ya rotadas vuelven a la clave de antes y el staging se borra", async () => {
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const perDb: Record<string, string[]> = {};
    const openDb = vi.fn().mockImplementation(async (path: string) => {
      const name = path.split("/").pop()!;
      perDb[name] = perDb[name] ?? [];
      return {
        exec: vi.fn().mockImplementation(async (sql: string) => {
          if (name === "nido_knowledge.db" && sql.includes("PRAGMA rekey")) throw new Error("rekey imposible");
          perDb[name].push(sql);
        }),
        close: vi.fn().mockResolvedValue(undefined),
      };
    });
    mockDelete.mockClear();
    const result = await rotateAllDatabaseKeys(openDb, vi.fn().mockResolvedValue(undefined), "/tmp/staging.json");
    expect(result.ok).toBe(false);
    // La primera base pasó a la nueva y vuelve a la vieja ("a" * 64).
    expect(perDb["nido_memory.db"]).toHaveLength(2);
    expect(perDb["nido_memory.db"][0]).toMatch(/^PRAGMA rekey = "x'[0-9a-f]{64}'";$/);
    expect(perDb["nido_memory.db"][0]).not.toContain("a".repeat(64));
    expect(perDb["nido_memory.db"][1]).toBe(`PRAGMA rekey = "x'${"a".repeat(64)}'";`);
    // La tercera ni se tocó.
    expect(perDb["aoair_knowledge.db"]).toBeUndefined();
    expect(mockDelete).toHaveBeenCalledWith("/tmp/staging.json", { idempotent: true });
  });

  it("si una base ya rotada no puede volver, el staging se conserva para la recuperación", async () => {
    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const oldKey = `PRAGMA rekey = "x'${"a".repeat(64)}'";`;
    const openDb = vi.fn().mockImplementation(async (path: string) => {
      const name = path.split("/").pop()!;
      return {
        exec: vi.fn().mockImplementation(async (sql: string) => {
          if (name === "nido_knowledge.db" && sql.includes("PRAGMA rekey")) throw new Error("rekey imposible");
          if (name === "nido_memory.db" && sql === oldKey) throw new Error("no vuelve");
        }),
        close: vi.fn().mockResolvedValue(undefined),
      };
    });
    mockDelete.mockClear();
    const result = await rotateAllDatabaseKeys(openDb, vi.fn().mockResolvedValue(undefined), "/tmp/staging.json");
    expect(result.ok).toBe(false);
    expect(mockDelete).not.toHaveBeenCalledWith("/tmp/staging.json", expect.anything());
  });

  it("solo rota las DBs que existen", async () => {
    const { getCurrentDriver } = await import("./secureDatabase");
    const driver = getCurrentDriver() as unknown as { exists: ReturnType<typeof vi.fn> };
    driver.exists.mockImplementation(async (path: string) =>
      path.includes("nido_memory.db")
    );

    const { rotateAllDatabaseKeys } = await import("./keyRotation");
    const openDb = vi.fn().mockResolvedValue({
      exec: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    });
    const storeDek = vi.fn().mockResolvedValue(undefined);

    const result = await rotateAllDatabaseKeys(openDb, storeDek, "/tmp/staging.json");

    expect(result.ok).toBe(true);
    expect(openDb).toHaveBeenCalledTimes(1);
  });
});
