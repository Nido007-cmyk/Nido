/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * S4 (auditoría de Claude, verificada por la casa 2026-12-19):
 * la convergencia de una rotación cortada, cuando una base no abre
 * ni con la DEK nueva ni con la vieja, BORRABA el staging antes de
 * devolver el error — y el staging es la única copia de la DEK
 * nueva. Si otra base ya había convergido (abre con la nueva),
 * borrarlo la dejaba ilegible para siempre. La recuperación de PC
 * es fail-closed sin borrar; esta batería fija ese principio: el
 * error se devuelve igual, la DEK no se guarda, y el staging
 * SIGUE EXISTIENDO para el siguiente arranque.
 */

const fsx = vi.hoisted(() => ({
  files: new Map<string, string>(),
  deletes: [] as string[],
}));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "/mock/",
  getInfoAsync: async (path: string) => ({ exists: fsx.files.has(path) }),
  readAsStringAsync: async (path: string) => {
    const c = fsx.files.get(path);
    if (c === undefined) throw new Error(`no such file ${path}`);
    return c;
  },
  writeAsStringAsync: async (path: string, content: string) => {
    fsx.files.set(path, content);
  },
  deleteAsync: async (path: string) => {
    fsx.deletes.push(path);
    fsx.files.delete(path);
  },
}));

import { checkStaleRekeyStaging } from "./keyRotation";
import { sealStaging, type StagingKeyStore } from "./stagingSeal";

const NEW_DEK = "42".repeat(32);
const OLD_DEK = "aa".repeat(32);
const STAGING = "/mock/rekey-staging.json";
const DB_A = "/mock/SQLite/nido_memory.db";
const DB_B = "/mock/SQLite/nido_knowledge.db";

function memoryStagingKeys(): StagingKeyStore {
  let stored: string | null = null;
  return {
    get: async () => stored,
    set: async (hex: string) => {
      stored = hex;
    },
  };
}

type FakeDb = { exec: (sql: string) => Promise<void>; close: () => Promise<void> };
function openDbFor(opensWith: Map<string, string>): (path: string, dek: string) => Promise<FakeDb> {
  return async (path: string, dek: string) => {
    if (opensWith.get(path) !== dek) throw new Error("file is not a database");
    return { exec: async () => {}, close: async () => {} };
  };
}

async function writeStaging(keys: StagingKeyStore): Promise<void> {
  const raw = JSON.stringify({
    newDekHex: NEW_DEK,
    oldDekHex: OLD_DEK,
    dbPaths: [DB_A, DB_B],
    rekeyed: [DB_A],
    at: Date.now(),
  });
  fsx.files.set(STAGING, await sealStaging(raw, keys));
}

beforeEach(() => {
  fsx.files.clear();
  fsx.deletes.length = 0;
});

describe("checkStaleRekeyStaging — S4: fail-closed sin borrar la única copia de la DEK nueva", () => {
  it("una base que no abre con ninguna DEK: error, sin guardar la DEK y con el staging EN PIE", async () => {
    const keys = memoryStagingKeys();
    await writeStaging(keys);
    // A ya convergió (abre con la nueva); B no abre con ninguna.
    const openDb = openDbFor(new Map([[DB_A, NEW_DEK]]));
    const storeDek = vi.fn().mockResolvedValue(undefined);
    const res = await checkStaleRekeyStaging(STAGING, storeDek, openDb, keys);
    expect(res.recovered).toBe(false);
    expect(res.error).toContain("DB inaccesible");
    expect(storeDek).not.toHaveBeenCalled();
    // Lo que la cura cambia: el staging no se borra.
    expect(fsx.deletes).not.toContain(STAGING);
    expect(fsx.files.has(STAGING)).toBe(true);
  });

  it("control: cuando todas convergen, la DEK se guarda y el staging SÍ se borra", async () => {
    const keys = memoryStagingKeys();
    await writeStaging(keys);
    // A abre con la nueva; B abre con la vieja y se rekeya en el acto.
    const openDb = openDbFor(
      new Map([
        [DB_A, NEW_DEK],
        [DB_B, OLD_DEK],
      ]),
    );
    const storeDek = vi.fn().mockResolvedValue(undefined);
    const res = await checkStaleRekeyStaging(STAGING, storeDek, openDb, keys);
    expect(res.recovered).toBe(true);
    expect(storeDek).toHaveBeenCalledWith(NEW_DEK);
    expect(fsx.deletes).toContain(STAGING);
    expect(fsx.files.has(STAGING)).toBe(false);
  });
});
