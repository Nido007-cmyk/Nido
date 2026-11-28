/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * memoryStore.negation.test.ts — 0.1.128 (auditoría profunda M-4): la negación en el dedup.
 *
 * Con la ruta REAL de base de datos (driver falso sobre node:sqlite), la
 * tabla de pares gobierna: ninguna fusión deja una negación que el usuario
 * acaba de desmentir (ni una negación desnuda en lugar de su afirmación), y
 * dos filas que se contradicen no conviven: gana lo último dicho, en la
 * misma fila. Los compatibles de distinta polaridad conviven sin fusión.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

(globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;

const fx = vi.hoisted(() => ({ DOC: "file:///docs/" }));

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

vi.mock("../../privacy/keyManager", async () => {
  const { fakeKeyManagerModule } = await import("../../security/secureDbTestHarness");
  return fakeKeyManagerModule();
});

// Código REAL bajo prueba.
import { setSecureDbTestDriver } from "../../security/secureDatabase";
import { makeNodeSqliteHandle } from "../../security/secureDbTestHarness";
import { getMemoryDb, clearMemoryDb, saveFact, getFacts, negationContradiction, polarityDiffers, mergeFactContent, containsWithWordBoundary, dropContradictedFacts, getOwnerFacts } from "./memoryStore";

let tmpDirs: string[] = [];


/** Base fresca por test: el migrate real crea el schema. */
function useFreshDb(): void {
  const dir = mkdtempSync(join(tmpdir(), "nido-neg-memory-"));
  tmpDirs.push(dir);
  const dbPath = join(dir, "nido_memory.db");
  setSecureDbTestDriver({
    dbDir: () => `${fx.DOC}SQLite/`,
    openDb: async (path: string) => {
      if (!path.includes("nido_memory.db")) throw new Error(`DB inesperada: ${path}`);
      return makeNodeSqliteHandle(dbPath);
    },
    exists: async (path: string) =>
      path.includes("nido_memory.db") ? existsSync(dbPath) : false,
    remove: async () => {},
    rename: async () => {
      throw new Error("rename no usado en estos tests");
    },
    writeFile: async () => {
      throw new Error("writeFile no usado en estos tests");
    },
  });
}

beforeEach(async () => {
  tmpDirs = [];
  setSecureDbTestDriver({
    dbDir: () => `${fx.DOC}SQLite/`,
    openDb: async () => {
      throw new Error("openDb no usado en beforeEach");
    },
    exists: async () => false,
    remove: async () => {},
    rename: async () => {},
    writeFile: async () => {},
  });
  await clearMemoryDb();
  useFreshDb();
  await clearMemoryDb();
  // Fuerza el migrate real sobre la base fresca.
  await getMemoryDb();
});

afterEach(() => {
  setSecureDbTestDriver(null);
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
  tmpDirs = [];
});

/** [guardado, entrante, desenlace]: «replace» = misma fila con lo entrante; «coexist» = dos filas. */
const TABLE: Array<[string, string, "replace" | "coexist"]> = [
  // Medidos por la auditoría (0,83–0,88 y el par con detalle a 0,56).
  ["mi perro se llama Toby", "mi perro no se llama Toby", "replace"],
  ["mi perro no se llama Toby", "mi perro se llama Toby", "replace"],
  ["mi perro se llama Toby y es café", "mi perro no se llama Toby", "replace"],
  ["mi perro no se llama Toby", "mi perro se llama Toby y es café", "replace"],
  // La negación al frente que se tragaba la afirmación por contención.
  ["no tomo café", "tomo café", "replace"],
  ["tomo café", "no tomo café", "replace"],
  // La negación en medio, a 0,60–0,80 (los tres idiomas).
  ["yo vivo en Tucson", "yo ya no vivo en Tucson", "replace"],
  ["I like coffee", "I don't like coffee", "replace"],
  ["I never drink tea", "I drink tea every morning", "replace"],
  ["eu moro em Lisboa", "eu não moro em Lisboa", "replace"],
  ["mi hija no come gluten", "mi hija come gluten los domingos", "replace"],
  // Compatibles o distintos: conviven, sin fusión.
  ["no me gusta el café frío", "me gusta el café", "coexist"],
  ["no tomo café", "no tomo té", "coexist"],
  ["mi perro se llama Toby", "mi gato no se llama Toby", "coexist"],
  ["vivo en Madrid", "no vivo en Barcelona", "coexist"],
];

describe("M-4 — tabla de pares de negación (saveFact con la base real)", () => {
  it.each(TABLE)("«%s» + «%s» → %s", async (stored, incoming, outcome) => {
    const a = await saveFact({ content: stored, source: "user" });
    const b = await saveFact({ content: incoming, source: "user" });
    const rows = await getFacts(50);
    if (outcome === "replace") {
      expect(b.id).toBe(a.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].content).toBe(incoming);
    } else {
      expect(b.id).not.toBe(a.id);
      expect(rows.map((r) => r.content).sort()).toEqual([stored, incoming].sort());
    }
  });

  it("un peer nunca desmiente al dueño (la acotación por fuente sigue)", async () => {
    await saveFact({ content: "mi perro se llama Toby", source: "user" });
    await saveFact({ content: "mi perro no se llama Toby", source: "peer" as never });
    const rows = await getFacts(50);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.source === "user")?.content).toBe("mi perro se llama Toby");
  });
});

describe("M-4 — las piezas puras", () => {
  it("negationContradiction: al frente, en medio, contracciones, sin acentos; nunca entre dos negados", () => {
    expect(negationContradiction("no tomo café", "tomo café")).toBe(true);
    expect(negationContradiction("yo ya no vivo en Tucson", "yo vivo en Tucson")).toBe(true);
    expect(negationContradiction("I don't like coffee", "I like coffee")).toBe(true);
    expect(negationContradiction("eu não moro em Lisboa", "eu moro em Lisboa")).toBe(true);
    expect(negationContradiction("no tomo café", "no tomo té")).toBe(false);
    expect(negationContradiction("tomo café", "tomo café")).toBe(false);
    // El detalle solo vale en el lado afirmado.
    expect(negationContradiction("no me gusta el café frío", "me gusta el café")).toBe(false);
  });

  it("mergeFactContent: con distinta polaridad manda lo último; contención con frontera de palabra", () => {
    expect(mergeFactContent("tomo café", "no tomo café")).toBe("tomo café");
    expect(polarityDiffers("tomo café", "no tomo café")).toBe(true);
    expect(containsWithWordBoundary("como carnet", "como carne")).toBe(false);
    expect(mergeFactContent("mi perro se llama Toby", "mi perro se llama Toby y es café")).toBe("mi perro se llama Toby y es café");
  });
});

describe("M-4 — las filas contradictorias heredadas no entran juntas al contexto", () => {
  it("dropContradictedFacts: gana la más reciente de la misma fuente; lo demás queda", () => {
    const f = (id: string, content: string, source = "user") =>
      ({ id, content, source, category: "general", confidence: 1, createdAt: "", updatedAt: "" }) as never;
    const out = dropContradictedFacts([
      f("3", "mi perro no se llama Toby"),
      f("2", "vivo en Madrid"),
      f("1", "mi perro se llama Toby y es café"),
    ]);
    expect(out.map((x: { id: string }) => x.id)).toEqual(["3", "2"]);
  });

  it("getOwnerFacts aplica el dirimen sobre lo guardado", async () => {
    const db = await getMemoryDb();
    // Dos filas que una versión anterior dejó conviviendo.
    await db.runAsync(
      "INSERT INTO facts (id, content, category, confidence, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?);",
      ["old", "yo vivo en Tucson", "general", 1, "user", "2026-01-01T00:00:00Z", "2026-01-01T00:00:00Z"],
    );
    await db.runAsync(
      "INSERT INTO facts (id, content, category, confidence, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?);",
      ["new", "yo ya no vivo en Tucson", "general", 1, "user", "2026-02-01T00:00:00Z", "2026-02-01T00:00:00Z"],
    );
    const owner = await getOwnerFacts(50);
    expect(owner.map((x) => x.id)).toEqual(["new"]);
  });
});
