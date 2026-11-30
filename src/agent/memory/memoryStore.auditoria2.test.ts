/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · auditoría profesional n.º 2, frente A
 * (memoria) a nivel de ALMACÉN: los pares de corrección que la
 * Fase 1 midió conviviendo (2 filas, 2 servidas) deben cerrar en
 * UNA fila con el valor nuevo, por la ruta real de base de datos
 * (driver falso respaldado por node:sqlite, el patrón de
 * memoryStore.attribute.test.ts). La convivencia que la
 * auditoría dejó como legítima (hermano: puede haber dos) se
 * fixtura como control que NO se dirime.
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

import { setSecureDbTestDriver } from "../../security/secureDatabase";
import { makeNodeSqliteHandle } from "../../security/secureDbTestHarness";
import { getMemoryDb, clearMemoryDb, saveFact, getFacts, savePerson, getPeople } from "./memoryStore";

let tmpDirs: string[] = [];

function useFreshDb(): void {
  const dir = mkdtempSync(join(tmpdir(), "nido-aud2-memory-"));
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
  await getMemoryDb();
});

afterEach(() => {
  setSecureDbTestDriver(null);
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
  tmpDirs = [];
});

/** Guarda el par en orden y devuelve las filas que quedan. */
async function par(a: string, b: string) {
  await saveFact({ content: a, source: "user" });
  await saveFact({ content: b, source: "user" });
  return getFacts(100);
}

describe("0.1.132 A-1 · el cónyuge corregido queda en una fila y una ficha", () => {
  it("hechos es: Ana → María", async () => {
    const all = await par("mi esposa se llama Ana", "mi esposa se llama María");
    expect(all).toHaveLength(1);
    expect(all[0].content).toContain("María");
  });
  it("hechos pt formal: João → Carlos", async () => {
    const all = await par("o meu marido chama-se João", "o meu marido chama-se Carlos");
    expect(all).toHaveLength(1);
    expect(all[0].content).toContain("Carlos");
  });
  it("personas: la ficha de la esposa se renombra, no se duplica", async () => {
    await savePerson({ name: "Ana", relationship: "esposa" });
    await savePerson({ name: "María", relationship: "esposa" });
    const people = await getPeople();
    expect(people).toHaveLength(1);
    expect(people[0].name).toBe("María");
  });
  it("control S-1: dos hermanos conviven a propósito (ambigüedad legítima)", async () => {
    const all = await par("mi hermano se llama Pedro", "mi hermano se llama Juan");
    expect(all).toHaveLength(2);
  });
});

describe("0.1.132 A-2 · la mudanza sustituye a la residencia vieja", () => {
  it("es: Madrid → Berlín por mudanza", async () => {
    const all = await par("vivo en Madrid", "me mudé a Berlín");
    expect(all).toHaveLength(1);
    expect(all[0].content).toContain("Berlín");
  });
  it("en: Madrid → Berlin por «moved to»", async () => {
    const all = await par("I live in Madrid", "I moved to Berlin");
    expect(all).toHaveLength(1);
    expect(all[0].content).toContain("Berlin");
  });
  it("pt: Lisboa → Porto por «mudei-me para»", async () => {
    const all = await par("moro em Lisboa", "mudei-me para o Porto");
    expect(all).toHaveLength(1);
    expect(all[0].content).toContain("Porto");
  });
});

describe("0.1.132 A-3 · la cadena de corrección con negación cierra en un nombre", () => {
  it("Toby → negado a Max → Rocky: una fila, Rocky", async () => {
    await saveFact({ content: "mi perro se llama Toby", source: "user" });
    await saveFact({ content: "mi perro ya no se llama Toby, se llama Max", source: "user" });
    await saveFact({ content: "mi perro se llama Rocky", source: "user" });
    const all = await getFacts(100);
    expect(all).toHaveLength(1);
    expect(all[0].content).toContain("Rocky");
  });
});

describe("0.1.132 A-4 · conteo y estado civil se corrigen en una fila", () => {
  it("tengo dos hijos → tengo tres hijos", async () => {
    const all = await par("tengo dos hijos", "tengo tres hijos");
    expect(all).toHaveLength(1);
    expect(all[0].content).toContain("tres");
  });
  it("estoy casado → estoy divorciado", async () => {
    const all = await par("estoy casado", "estoy divorciado");
    expect(all).toHaveLength(1);
    expect(all[0].content).toContain("divorciado");
  });
});

describe("0.1.132 A-6/A-10 · dirección y dosis corregidas quedan en una fila", () => {
  it("my address is… → la nueva", async () => {
    const all = await par("my address is 12 Oak Street", "my address is 9 Pine Street");
    expect(all).toHaveLength(1);
    expect(all[0].content).toContain("Pine");
  });
  it("tomo metformina 500 mg → 850 mg", async () => {
    const all = await par("tomo metformina 500 mg", "tomo metformina 850 mg");
    expect(all).toHaveLength(1);
    expect(all[0].content).toContain("850");
  });
});
