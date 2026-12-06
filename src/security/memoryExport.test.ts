/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * memoryExport: the whole path on a real memory database (the L2 fixture
 * opened with node:sqlite through the real getMemoryDb), from the memory
 * to an age file and back into a fresh database. Harness copied from
 * memoryStore.fixture.test.ts.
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
import { clearMemoryDb, saveFact, savePerson, saveNote, saveReminder, logDay, getFacts, getPeople, listNotes, listReminders, getRecentLog } from "../agent/memory/memoryStore";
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
      return makeNodeSqliteHandle(dbPath);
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


const FIXTURE = "memory.v1.db";

async function seed(): Promise<void> {
  await saveFact({ content: "my sister is called Ana", category: "general", confidence: 1, source: "user" });
  await saveFact({ content: "likes green tea", category: "preference", confidence: 0.6, source: "inferred" });
  await saveFact({ content: "peer:abc: something a contact wrote", category: "general", confidence: 1, source: "peer" });
  await savePerson({ name: "Ana", relationship: "sister", notes: "lives in Tucson" });
  await saveNote({ title: "Shopping", body: "rice, beans" });
  await saveNote({ title: "Idea", body: "" });
  await saveReminder({ text: "call mom", dueAt: "2099-01-01T15:00:00.000Z", repeat: "week" });
  await saveReminder({ text: "buy stamps", dueAt: null });
  await logDay("walked 5 km", "2026-12-04");
}

async function freshDb(): Promise<void> {
  await clearMemoryDb();
  useFixture(FIXTURE);
}

describe("memory export: from the database to an age file and back", () => {
  it("exports the owner's memory, never a peer's facts", async () => {
    useFixture(FIXTURE);
    await seed();
    const m = await collectMemory(new Date("2026-12-05T12:00:00Z"));
    expect(m.format).toBe("nido-memory");
    expect(m.version).toBe(1);
    expect(m.facts.map((f) => f.content).sort()).toEqual(["likes green tea", "my sister is called Ana"]);
    expect(m.facts.every((f) => f.source !== ("peer" as string))).toBe(true);
    expect(m.people).toEqual([expect.objectContaining({ name: "Ana", relationship: "sister", notes: "lives in Tucson" })]);
    expect(m.notes.map((n) => n.title).sort()).toEqual(["Idea", "Shopping"]);
    expect(m.reminders).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ text: "call mom", dueAt: "2099-01-01T15:00:00.000Z", repeat: "week" }),
        expect.objectContaining({ text: "buy stamps", dueAt: null, repeat: null }),
      ]),
    );
    expect(m.dailyLog).toEqual([expect.objectContaining({ day: "2026-12-04", entry: "walked 5 km" })]);
    // What it writes is what the validator accepts.
    expect(parseMemoryExport(serializeMemoryExport(m))).toEqual(m);
  });

  it("the file opens only with its key, and contains readable JSON", async () => {
    useFixture(FIXTURE);
    await seed();
    const out = await exportMemoryEncrypted();
    expect(out.identity).toMatch(/^AGE-SECRET-KEY-1[0-9A-Z]+$/);
    expect(out.counts).toEqual({ facts: 2, people: 1, notes: 2, reminders: 2, preferences: 0, dailyLog: 1 });
    // The file is not JSON in the clear.
    expect(new TextDecoder().decode(out.file.subarray(0, 21))).toBe("age-encryption.org/v1");
    expect(new TextDecoder().decode(out.file)).not.toContain("Tucson");
    const json = JSON.parse(new TextDecoder().decode(ageDecrypt(out.file, out.identity)));
    expect(json.people[0].notes).toBe("lives in Tucson");
    expect(() => decryptMemoryFile(out.file, "AGE-SECRET-KEY-1QQQQ")).toThrow(MemoryImportError);
  });

  it("imports into a fresh memory, then a second import adds nothing", async () => {
    useFixture(FIXTURE);
    await seed();
    const notesBefore = await listNotes(100);
    const out = await exportMemoryEncrypted();

    await freshDb();
    expect(await getPeople()).toEqual([]);
    const memory = decryptMemoryFile(out.file, `# a key file\n${out.identity}\n`);
    const scheduled: string[] = [];
    const first = await importMemory(memory, async (_id, text) => {
      scheduled.push(text);
    });
    expect(first).toEqual({ facts: 2, people: 1, notes: 2, reminders: 2, preferences: 0, dailyLog: 1, skipped: 0 });
    expect(scheduled).toEqual(["call mom"]); // only the one with a time
    expect((await getFacts(100)).map((f) => f.content).sort()).toEqual(["likes green tea", "my sister is called Ana"]);
    expect((await getPeople())[0]).toEqual(expect.objectContaining({ name: "Ana", notes: "lives in Tucson" }));
    // Notes keep their original dates.
    const shopping = (await listNotes(100)).find((n) => n.title === "Shopping")!;
    expect(shopping.created_at).toBe(notesBefore.find((n) => n.title === "Shopping")!.created_at);
    expect((await listReminders(100)).find((r) => r.text === "call mom")!.repeat).toBe("week");
    expect(await getRecentLog(100)).toEqual([expect.objectContaining({ day: "2026-12-04", entry: "walked 5 km" })]);

    // A second import of the same file adds nothing, and says so: the
    // facts and the person merge into the rows already here.
    const second = await importMemory(memory);
    expect(second).toEqual({ facts: 0, people: 0, notes: 0, reminders: 0, preferences: 0, dailyLog: 0, skipped: 8 });
    expect(await listNotes(100)).toHaveLength(2);
    expect(await listReminders(100)).toHaveLength(2);
    expect(await getPeople()).toHaveLength(1);
    expect(await getFacts(100)).toHaveLength(2);
  });

  it("does not duplicate a reminder already pending beyond the first 50", async () => {
    useFixture(FIXTURE);
    for (let i = 0; i < 60; i++) await saveReminder({ text: `task ${i}`, dueAt: null });
    // "task 59" sorts after the first 50 pending (all without a time).
    const out = await exportMemoryEncrypted();
    const memory = decryptMemoryFile(out.file, out.identity);
    const again = await importMemory(memory);
    expect(again.reminders).toBe(0);
    expect(again.skipped).toBe(60);
    expect(await listReminders(1000)).toHaveLength(60);
  });
});
