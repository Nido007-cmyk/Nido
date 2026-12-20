/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * importedPacksRegistry.test.ts — H-M2: el registro de packs
 * importados, que es el pin de los packs que no son del catálogo.
 *
 * Sin prueba hasta aquí: nadie afirmaba que lo que la puerta
 * escribió es lo que el motor lee, ni que un registro ausente o
 * corrupto se lee vacío (la dirección cerrada: sin registro, sin
 * pack). El doble de expo-file-system es un Map en memoria propio
 * de la suite, y la escritura pasa por el writeFileAtomic real:
 * la atomicidad (temporal + renombrado) se afirma como
 * comportamiento, no como comentario.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const fsx = vi.hoisted(() => {
  const files = new Map<string, string>();
  const sabotage = { failMove: false };
  return { files, sabotage };
});

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  readAsStringAsync: async (uri: string) => {
    const content = fsx.files.get(uri);
    if (content === undefined) throw new Error(`no existe: ${uri}`);
    return content;
  },
  writeAsStringAsync: async (uri: string, content: string) => {
    fsx.files.set(uri, content);
  },
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    if (fsx.sabotage.failMove) throw new Error("renombrado simulado: EBUSY");
    const content = fsx.files.get(from);
    if (content === undefined) throw new Error(`no existe: ${from}`);
    fsx.files.set(to, content);
    fsx.files.delete(from);
  },
  getInfoAsync: async (uri: string) => ({ exists: fsx.files.has(uri) }),
  deleteAsync: async (uri: string) => {
    fsx.files.delete(uri);
  },
  makeDirectoryAsync: async () => {},
}));

import {
  readImportedPacks,
  writeImportedPacks,
  importedPacksRegistryUri,
  type ImportedPackRecord,
} from "./importedPacksRegistry";

const REC_A: ImportedPackRecord = {
  origin: "nido",
  sha256: "ab".repeat(32),
  sizeBytes: 123_456,
  name: "Pack A",
  importedAt: "2026-12-01T00:00:00.000Z",
};
const REC_B: ImportedPackRecord = {
  origin: "salvora",
  sha256: "cd".repeat(32),
  sizeBytes: 789,
  name: "Pack B",
  importedAt: "2026-12-02T00:00:00.000Z",
};

beforeEach(() => {
  fsx.files.clear();
  fsx.sabotage.failMove = false;
});

describe("importedPacksRegistry", () => {
  it("1 · roundtrip con el pin intacto: sha256 y tamaño byte a byte", async () => {
    await writeImportedPacks({ "a.sqlite": REC_A });
    const read = await readImportedPacks();
    expect(read).toEqual({ "a.sqlite": REC_A });
    expect(read["a.sqlite"].sha256).toBe(REC_A.sha256);
    expect(read["a.sqlite"].sizeBytes).toBe(REC_A.sizeBytes);
  });

  it("2 · sin registro: se lee {} y no lanza", async () => {
    await expect(readImportedPacks()).resolves.toEqual({});
  });

  it("3 · registro corrupto: se lee {} y no lanza", async () => {
    fsx.files.set(importedPacksRegistryUri(), "not json {{{");
    await expect(readImportedPacks()).resolves.toEqual({});
  });

  it("4a · forma válida sin packs ({version:1}): se lee {}", async () => {
    fsx.files.set(importedPacksRegistryUri(), JSON.stringify({ version: 1 }));
    await expect(readImportedPacks()).resolves.toEqual({});
  });

  it("4b · packs que no es objeto (42): se lee {}", async () => {
    fsx.files.set(
      importedPacksRegistryUri(),
      JSON.stringify({ version: 1, packs: 42 }),
    );
    await expect(readImportedPacks()).resolves.toEqual({});
  });

  it("4c · packs nulo: se lee {}", async () => {
    fsx.files.set(
      importedPacksRegistryUri(),
      JSON.stringify({ version: 1, packs: null }),
    );
    await expect(readImportedPacks()).resolves.toEqual({});
  });

  it("5 · la escritura sustituye entera y con su formato {version:1, packs}", async () => {
    await writeImportedPacks({ "a.sqlite": REC_A });
    await writeImportedPacks({ "b.sqlite": REC_B });
    await expect(readImportedPacks()).resolves.toEqual({ "b.sqlite": REC_B });
    const raw = fsx.files.get(importedPacksRegistryUri());
    expect(raw).toBeDefined();
    expect(JSON.parse(raw as string)).toEqual({
      version: 1,
      packs: { "b.sqlite": REC_B },
    });
  });

  it("6 · escritura fallida a mitad: el registro anterior queda íntegro", async () => {
    await writeImportedPacks({ "a.sqlite": REC_A });
    fsx.sabotage.failMove = true;
    await expect(
      writeImportedPacks({ "b.sqlite": REC_B }),
    ).rejects.toThrow();
    await expect(readImportedPacks()).resolves.toEqual({
      "a.sqlite": REC_A,
    });
  });
});
