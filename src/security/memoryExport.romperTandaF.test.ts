/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ROMPER Tanda F (resto) — escudo permanente de F6-4: la importación
 * de la memoria portable fusionaba sin transacción: un fallo a mitad
 * dejaba la memoria a medias (lo ya fusionado se quedaba). Ahora la
 * fusión entera va dentro de UNA transacción de escritura (todo o
 * nada): si algo falla, la importación se revierte entera, el error
 * llega a la pantalla (que ya avisa «la importación falló») y la
 * memoria queda como estaba. El fallo se inyecta envolviendo
 * `saveNote` para que lance en una nota concreta a mitad de la lista.
 *
 * Arnés calcado de memoryExport.test.ts (la misma base real por
 * node:sqlite a través del driver de pruebas).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { copyFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

(globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;

const FIX = join(dirname(fileURLToPath(import.meta.url)), "..", "agent", "memory", "__fixtures__");
const fixturePath = (name: string): string => join(FIX, name);

// ---------------------------------------------------------------------------
// Mundo falso (hoisted)
// ---------------------------------------------------------------------------
const fx = vi.hoisted(() => {
  const DOC = "file:///docs/";
  return { DOC };
});

vi.mock("expo-sqlite", () => ({
  deleteDatabaseAsync: async () => {},
}));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: fx.DOC,
  getInfoAsync: async () => ({ exists: false }),
  moveAsync: async () => {
    throw new Error("move no usado en estos tests");
  },
  deleteAsync: async () => {},
}));

// keyManager: el handshake VERDADERO, importado por el arnés compartido
// (B-01, Pieza I) — ya no se re-teclea en cada suite.
vi.mock("../privacy/keyManager", async () => {
  const { fakeKeyManagerModule } = await import("./secureDbTestHarness");
  return fakeKeyManagerModule();
});

// Código REAL bajo prueba.
import { setSecureDbTestDriver } from "./secureDatabase";
import { makeNodeSqliteHandle } from "./secureDbTestHarness";
import { clearMemoryDb, saveFact, savePerson, saveReminder, logDay, getFacts, getPeople, listNotes, listReminders, getRecentLog, getPreference } from "../agent/memory/memoryStore";
import { ageDecrypt } from "./age";
import { collectMemory, decryptMemoryFile, exportMemoryEncrypted, importMemory, MemoryImportError } from "./memoryExport";
import { parseMemoryExport, serializeMemoryExport } from "./memoryExport.pure";

// ---------------------------------------------------------------------------
// Driver respaldado por el fixture real
// ---------------------------------------------------------------------------
let tmpDirs: string[] = [];

/** Copia el fixture a un temp (el test no-meta escribe el stamp; el fixture no se toca). */
function stageFixture(name: string): string {
  const dir = mkdtempSync(join(tmpdir(), "nido-l2-memory-"));
  tmpDirs.push(dir);
  const tmp = join(dir, "fixture.db");
  copyFileSync(fixturePath(name), tmp);
  return tmp;
}

/** El driver "ve" el fixture como la base existente (sin tmp ni marker). */
function useFixture(name: string): string {
  const dbPath = stageFixture(name);
  setSecureDbTestDriver({
    dbDir: () => `${fx.DOC}SQLite/`,
    openDb: async (path: string) => {
      if (!path.includes("nido_memory.db")) throw new Error(`DB inesperada: ${path}`);
      return makeNodeSqliteHandle(dbPath, { transactional: true });
    },
    exists: async (path: string) => !path.endsWith(".migtmp") && !path.endsWith(".sqlcipher"),
    remove: async () => {},
    rename: async () => {
      throw new Error("rename no usado en estos tests");
    },
    writeFile: async () => {
      throw new Error("writeFile no usado en estos tests");
    },
  });
  return dbPath;
}

beforeEach(async () => {
  tmpDirs = [];
  // Driver mínimo para el clearMemoryDb() de aislamiento (no necesita abrir DBs).
  setSecureDbTestDriver({
    dbDir: () => `${fx.DOC}SQLite/`,
    openDb: async () => { throw new Error("openDb no usado en beforeEach"); },
    exists: async () => false,
    remove: async () => {},
    rename: async () => {},
    writeFile: async () => {},
  });
  // Aislar la promesa cacheada entre tests (bump de epoch, sin sleeps).
  await clearMemoryDb();
});

afterEach(() => {
  setSecureDbTestDriver(null);
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
  tmpDirs = [];
});


// ---------------------------------------------------------------------------
// saveNote envuelto: la nota «BOOM-MITAD» hace fallar la fusión a mitad.
// ---------------------------------------------------------------------------
const outside = vi.hoisted(() => ({ write: null as Promise<unknown> | null }));
vi.mock("../agent/memory/memoryStore", async (orig) => {
  const real = await orig<typeof import("../agent/memory/memoryStore")>();
  return {
    ...real,
    saveNote: async (input: { title: string; body?: string; createdAt?: string; updatedAt?: string }) => {
      if (input.title === "MENSAJE-DE-FUERA") {
        // Lo que hace el store P2P cuando llega un mensaje: no espera a nadie.
        outside.write = real.writeMemoryTransaction(async (db) => {
          await db.runAsync("INSERT INTO preferences (key, value, updated_at) VALUES ('de-fuera', 'mensaje', datetime('now'))");
        });
        await Promise.resolve();
        await Promise.resolve();
      }
      if (input.title === "BOOM-MITAD") throw new Error("fallo inyectado a mitad de la importación");
      return real.saveNote(input);
    },
  };
});

import type { MemoryExportV1 } from "./memoryExport.pure";

const FIXTURE = "memory.v1.db";

function emptyMemory(): MemoryExportV1 {
  return {
    format: "nido-memory",
    version: 1,
    exportedAt: "2026-12-05T12:00:00.000Z",
    appVersion: "0.1.154",
    facts: [],
    people: [],
    notes: [],
    reminders: [],
    preferences: [],
    dailyLog: [],
  };
}

describe("F6-4 · la importación de memoria es todo o nada", () => {
  it("un fallo a mitad revierte la fusión entera: la memoria queda como estaba", async () => {
    useFixture(FIXTURE);
    await saveFact({ content: "dato previo que no se toca", category: "general", confidence: 1, source: "user" });
    const before = {
      facts: (await getFacts(100)).map((f) => f.content),
      notes: await listNotes(100),
      people: await getPeople(),
    };
    const m = emptyMemory();
    m.facts.push({ content: "hecho importado uno", category: "general", confidence: 1, source: "user", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" });
    m.notes.push(
      { title: "nota buena", body: "entra antes del fallo", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" },
      { title: "BOOM-MITAD", body: "aquí se rompe", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" },
      { title: "nota posterior", body: "nunca se alcanza", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" }
    );
    m.reminders.push({ text: "recordatorio importado", dueAt: null, repeat: null, createdAt: "2026-12-01T00:00:00.000Z" });
    await expect(importMemory(m)).rejects.toThrow("fallo inyectado");
    // Ni el hecho ni la nota buena quedaron: todo o nada.
    expect((await getFacts(100)).map((f) => f.content)).toEqual(before.facts);
    expect(await listNotes(100)).toEqual(before.notes);
    expect(await getPeople()).toEqual(before.people);
    expect(await listReminders(100)).toHaveLength(0);
  });

  it("N-09: lo que otro módulo escribe durante una importación que falla no se pierde con ella", async () => {
    useFixture(FIXTURE);
    const m = emptyMemory();
    const when = "2026-12-01T00:00:00.000Z";
    m.notes.push(
      { title: "MENSAJE-DE-FUERA", body: "", createdAt: when, updatedAt: when },
      { title: "BOOM-MITAD", body: "", createdAt: when, updatedAt: when }
    );
    await expect(importMemory(m)).rejects.toThrow("fallo inyectado");
    await outside.write;
    expect(await getPreference("de-fuera")).toBe("mensaje");
    expect(await listNotes(100)).toEqual([]);
  });

  it("una importación sin fallos se aplica entera (control)", async () => {
    useFixture(FIXTURE);
    const m = emptyMemory();
    m.facts.push({ content: "hecho importado uno", category: "general", confidence: 1, source: "user", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" });
    m.notes.push({ title: "nota buena", body: "entra", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" });
    const counts = await importMemory(m);
    expect(counts).toEqual({ facts: 1, people: 0, notes: 1, reminders: 0, preferences: 0, dailyLog: 0, skipped: 0 });
    expect((await listNotes(100)).map((n) => n.title)).toEqual(["nota buena"]);
  });
});
