/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * promoteVerified: el anterior nunca se pierde. Disco falso en
 * memoria; `failNextMoveTo` simula un renombrado que falla (disco
 * lleno, el sistema matando la app).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({
  files: new Map<string, string>(),
  failNextMoveTo: null as string | null,
}));

vi.mock("expo-file-system/legacy", () => ({
  getInfoAsync: async (p: string) => (disk.files.has(p) ? { exists: true, isDirectory: false, size: disk.files.get(p)!.length } : { exists: false }),
  deleteAsync: async (p: string) => {
    disk.files.delete(p);
  },
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    if (disk.failNextMoveTo === to) {
      disk.failNextMoveTo = null;
      throw new Error("disco falso: no se pudo mover");
    }
    if (!disk.files.has(from)) throw new Error(`disco falso: no existe ${from}`);
    disk.files.set(to, disk.files.get(from)!);
    disk.files.delete(from);
  },
}));

import { asidePathFor, promoteVerified, restoreAsideIfOrphaned } from "./promoteVerified";

const DEST = "file:///docs/corpus/pack.sqlite";
const STAGING = "file:///docs/corpus/pack.sqlite.partial";

beforeEach(() => {
  disk.files.clear();
  disk.failNextMoveTo = null;
});

describe("promoteVerified · el nuevo entra, el viejo nunca se pierde", () => {
  it("sin anterior: el verificado ocupa el destino", async () => {
    disk.files.set(STAGING, "nuevo");
    await promoteVerified(STAGING, DEST);
    expect(disk.files.get(DEST)).toBe("nuevo");
    expect(disk.files.has(STAGING)).toBe(false);
    expect(disk.files.has(asidePathFor(DEST))).toBe(false);
  });

  it("con anterior: lo sustituye y no deja apartado", async () => {
    disk.files.set(DEST, "viejo");
    disk.files.set(STAGING, "nuevo");
    await promoteVerified(STAGING, DEST);
    expect(disk.files.get(DEST)).toBe("nuevo");
    expect(disk.files.has(asidePathFor(DEST))).toBe(false);
  });

  it("si el nuevo no entra, el anterior sigue en su sitio y el error sube", async () => {
    disk.files.set(DEST, "viejo");
    disk.files.set(STAGING, "nuevo");
    disk.failNextMoveTo = DEST;
    await expect(promoteVerified(STAGING, DEST)).rejects.toThrow(/no se pudo mover/);
    expect(disk.files.get(DEST)).toBe("viejo");
    expect(disk.files.has(asidePathFor(DEST))).toBe(false);
  });

  it("un apartado de una vez anterior no estorba", async () => {
    disk.files.set(asidePathFor(DEST), "resto");
    disk.files.set(DEST, "viejo");
    disk.files.set(STAGING, "nuevo");
    await promoteVerified(STAGING, DEST);
    expect(disk.files.get(DEST)).toBe("nuevo");
    expect(disk.files.has(asidePathFor(DEST))).toBe(false);
  });
});

describe("restoreAsideIfOrphaned · el arranque tras un cierre en medio", () => {
  it("destino vacío y apartado presente: el anterior vuelve", async () => {
    disk.files.set(asidePathFor(DEST), "viejo");
    expect(await restoreAsideIfOrphaned(DEST)).toBe(true);
    expect(disk.files.get(DEST)).toBe("viejo");
  });

  it("destino presente: el apartado sobra y se borra", async () => {
    disk.files.set(DEST, "nuevo");
    disk.files.set(asidePathFor(DEST), "viejo");
    expect(await restoreAsideIfOrphaned(DEST)).toBe(false);
    expect(disk.files.get(DEST)).toBe("nuevo");
    expect(disk.files.has(asidePathFor(DEST))).toBe(false);
  });

  it("sin apartado no hace nada", async () => {
    expect(await restoreAsideIfOrphaned(DEST)).toBe(false);
    expect(disk.files.size).toBe(0);
  });
});
