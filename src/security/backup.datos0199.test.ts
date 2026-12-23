/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Tanda T-03 de la 0.1.99 (auditoría de la app 2026-11-14, carril 06,
 * asiento M-31): el censo del acta dijo que cleanupAfterSuccessfulRestore
 * no tenía llamadores, pero SÍ lo tiene (ChatScreen.tsx, efecto de
 * montaje) y su verificación de integridad ya estaba probada (F3-16).
 * El hueco real que queda dentro de la misma función: verifica SOLO
 * la base de memoria y sin embargo borra también las copias previas
 * de la base de conocimiento. Con la memoria sana y el conocimiento
 * corrupto, la única copia buena de conocimiento se perdía — el
 * «borrar ante una restauración fallida» que F3-16 quiso cerrar,
 * cerrado a medias. La pareja de copias es la red de UNA sola
 * restauración: no se desmonta mientras cualquiera de las dos bases
 * no verifique íntegra (puerta «todo o nada» sobre las dos).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const W = vi.hoisted(() => ({
  deleted: [] as string[],
  memoryIntegrity: "ok",
  knowledgeIntegrity: "ok",
  knowledgeFails: false,
  closedKnowledge: false,
}));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "/mock/",
  EncodingType: { UTF8: "utf8", Base64: "base64" },
  getInfoAsync: vi.fn(),
  copyAsync: vi.fn(),
  moveAsync: vi.fn(),
  readDirectoryAsync: vi.fn(async (uri: string) => {
    if (uri === "/mock/SQLite/") {
      return [
        "nido_memory.db.pre-restore-2026-01-01",
        "nido_knowledge.db.pre-restore-2026-01-01",
        "nido_memory.db",
        "nido_knowledge.db",
      ];
    }
    return ["restored.db", "restored.knowledge.db", "settings.json"];
  }),
  writeAsStringAsync: vi.fn(),
  readAsStringAsync: vi.fn(),
  deleteAsync: vi.fn(async (uri: string) => {
    W.deleted.push(uri);
  }),
}));

vi.mock("../privacy/keyManager", () => ({
  getDatabaseKeyHex: async () => "ab".repeat(32),
}));

vi.mock("./secureDatabase", () => ({
  WAL_CHECKPOINT_SQL: "PRAGMA wal_checkpoint(TRUNCATE);",
  // SP3-S1-N1: la barrera de restauración existe también en este
  // doble (la suite ejerce rollbackLastRestore, que la levanta).
  beginRestoreGate: () => {},
  endRestoreGate: () => {},
  getRestoreGate: () => null,
}));

vi.mock("./databaseManager", () => ({
  getDatabase: vi.fn(async () => ({
    execAsync: vi.fn(),
    getFirstAsync: async () => ({ n: 10 }),
    getAllAsync: async () => [{ integrity_check: W.memoryIntegrity }],
  })),
  closeDatabase: vi.fn(async () => {}),
}));

vi.mock("../rag/db", () => ({
  closeDb: async () => {
    W.closedKnowledge = true;
  },
  getDb: async () => {
    if (W.knowledgeFails) throw new Error("la base de conocimiento no abre");
    return {
      execAsync: vi.fn(),
      getFirstAsync: async () => ({ n: 10 }),
      getAllAsync: async () => [{ integrity_check: W.knowledgeIntegrity }],
    };
  },
}));

import { cleanupAfterSuccessfulRestore } from "./backup";

const MEM_COPY = "/mock/SQLite/nido_memory.db.pre-restore-2026-01-01";
const KB_COPY = "/mock/SQLite/nido_knowledge.db.pre-restore-2026-01-01";

beforeEach(() => {
  vi.clearAllMocks();
  W.deleted.length = 0;
  W.memoryIntegrity = "ok";
  W.knowledgeIntegrity = "ok";
  W.knowledgeFails = false;
  W.closedKnowledge = false;
});

describe("M-31: la limpieza post-restauración verifica CADA base antes de borrar su copia", () => {
  it("con las dos bases íntegras borra las copias de ambas y los restos de extracción", async () => {
    await expect(cleanupAfterSuccessfulRestore()).resolves.toBe(4);
    expect(W.deleted).toEqual(expect.arrayContaining([MEM_COPY, KB_COPY, "/mock/restored.db", "/mock/restored.knowledge.db"]));
  });

  it("con el conocimiento corrupto no se borra NADA: la pareja de copias es una sola red", async () => {
    W.knowledgeIntegrity = "database disk image is malformed";
    await expect(cleanupAfterSuccessfulRestore()).resolves.toBe(0);
    expect(W.deleted).toEqual([]);
  });

  it("con la memoria corrupta no se borra nada (doctrina F3-16 intacta)", async () => {
    W.memoryIntegrity = "database disk image is malformed";
    await expect(cleanupAfterSuccessfulRestore()).resolves.toBe(0);
    expect(W.deleted).toEqual([]);
  });

  it("si la base de conocimiento no se puede ni abrir, tampoco se borra nada (fail-safe)", async () => {
    W.knowledgeFails = true;
    await expect(cleanupAfterSuccessfulRestore()).resolves.toBe(0);
    expect(W.deleted).toEqual([]);
  });
});

describe("auditoría 0.1.146 (B-2): base restaurada dañada → se ofrece volver atrás con un toque", () => {
  it("con una base dañada el estado lo dice y nombra cuál", async () => {
    const { checkRestoredDatabases } = await import("./backup");
    W.memoryIntegrity = "database disk image is malformed";
    await expect(checkRestoredDatabases()).resolves.toEqual({ state: "unhealthy", bases: ["memory"] });
    W.memoryIntegrity = "ok";
    W.knowledgeFails = true;
    await expect(checkRestoredDatabases()).resolves.toEqual({ state: "unhealthy", bases: ["knowledge"] });
    expect(W.deleted).toEqual([]);
  });

  it("con las dos sanas el estado es «healthy» y borra las copias", async () => {
    const { checkRestoredDatabases } = await import("./backup");
    await expect(checkRestoredDatabases()).resolves.toEqual({ state: "healthy", deleted: 4 });
  });

  it("volver atrás: cierra, quita -wal/-shm y renombra la copia previa sobre la base, sin borrar la copia", async () => {
    const FS = await import("expo-file-system/legacy");
    const { rollbackLastRestore } = await import("./backup");
    const { closeDatabase } = await import("./databaseManager");
    await rollbackLastRestore(["memory", "knowledge"]);
    expect(closeDatabase).toHaveBeenCalled();
    expect(W.closedKnowledge).toBe(true);
    const copies = (FS.copyAsync as any).mock.calls.map((c: any[]) => c[0]);
    const moves = (FS.moveAsync as any).mock.calls.map((c: any[]) => c[0]);
    expect(copies.map((c: any) => c.from)).toEqual([MEM_COPY, KB_COPY]);
    expect(moves.map((m: any) => m.to)).toEqual(["/mock/SQLite/nido_memory.db", "/mock/SQLite/nido_knowledge.db"]);
    expect(moves.every((m: any) => String(m.from).includes("nido-restore-back-"))).toBe(true);
    expect(W.deleted).toEqual(expect.arrayContaining(["/mock/SQLite/nido_memory.db-wal", "/mock/SQLite/nido_knowledge.db-shm"]));
    expect(W.deleted).not.toContain(MEM_COPY);
    expect(W.deleted).not.toContain(KB_COPY);
  });

  it("si el renombrado falla, lanza y limpia el temporal", async () => {
    const FS = await import("expo-file-system/legacy");
    // M-01: si la copia no se puede colocar se renombra la previa; solo
    // lanza cuando tampoco eso funciona.
    (FS.moveAsync as any).mockRejectedValueOnce(new Error("sin espacio")).mockRejectedValueOnce(new Error("sin espacio"));
    const { rollbackLastRestore } = await import("./backup");
    await expect(rollbackLastRestore(["memory"])).rejects.toThrow(/volver a la base anterior/);
    expect(W.deleted.some((d) => d.includes("nido-restore-back-memory-"))).toBe(true);
  });
});
