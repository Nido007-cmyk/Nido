/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Cada guía se lee entera y en un solo idioma. Con el fichero REAL que viaja
 * en la app: «Terremoto», «Tornados», «Tsunami» y «Alergia grave
 * (anafilaxia)» se titulan igual en dos idiomas, y juntar los trozos por el
 * título metía la guía en portugués detrás de la española (2026-12-22).
 */
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeAll, describe, expect, it, vi } from "vitest";

const PACK = "nido-esencial-e5";
const FILE = join(__dirname, "..", "..", "assets", "bundled-packs", `${PACK}.sqlite`);
const db = new DatabaseSync(FILE, { readOnly: true });
const world = vi.hoisted(() => ({ filename: "", size: 0, journal: "", v1: false }));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: async (uri: string) =>
    uri.endsWith("nido-install-state.json")
      ? { exists: true, size: world.journal.length, modificationTime: 1 }
      : uri.endsWith(world.filename)
        ? { exists: true, size: world.size, modificationTime: 4242 }
        : { exists: false },
  readAsStringAsync: async (uri: string) => {
    if (uri.endsWith("nido-install-state.json")) return world.journal;
    throw new Error(`ENOENT ${uri}`);
  },
  readDirectoryAsync: async () => [],
}));
vi.mock("expo-sqlite", () => ({
  openDatabaseAsync: async () => ({
    getAllAsync: async (sql: string, params: never[] = []) => {
      const rows = db.prepare(sql).all(...params) as Array<{ key?: string; value?: string }>;
      return world.v1 && /FROM meta/.test(sql) ? rows.map((r) => (r.key === "formatVersion" ? { ...r, value: "1" } : r)) : rows;
    },
    getFirstAsync: async (sql: string, params: never[] = []) => db.prepare(sql).get(...params) ?? null,
    closeAsync: async () => {},
  }),
}));

let packs: typeof import("./packs");
beforeAll(async () => {
  packs = await import("./packs");
  const { CORPUS_CATALOG } = await import("../models/manifest");
  const pack = CORPUS_CATALOG.find((c) => c.id === PACK)!;
  world.filename = pack.filename;
  world.size = pack.sizeBytes;
  world.journal = JSON.stringify({
    version: 1,
    records: { [pack.id]: { assetId: pack.id, status: "installed", sizeBytes: pack.sizeBytes, sha256: pack.sha256, mtimeMs: 4242 * 1000, updatedAt: 1 } },
  });
});

const rowsOf = (guide: number): number[] =>
  (db.prepare("SELECT id FROM chunks WHERE guide = ? ORDER BY id").all(guide) as Array<{ id: number }>).map((r) => r.id);

describe.each([
  ["por el número de la guía", false],
  ["en un pack sin ese enlace, por el tramo seguido", true],
])("%s", (_, v1) => {
  it("las 174 guías, desde cualquiera de sus trozos", async () => {
    world.v1 = v1;
    await packs.closeAllPacks();
    const guides = db.prepare("SELECT id, title FROM guides ORDER BY id").all() as Array<{ id: number; title: string }>;
    expect(guides).toHaveLength(174);
    for (const g of guides) {
      const rows = rowsOf(g.id);
      for (const id of rows) {
        const doc = await packs.readPackSource(`pack:${PACK}:${id}`);
        expect(doc?.parts.map((p) => p.id), `${g.title} desde ${id}`).toEqual(rows);
        expect(doc?.parts.filter((p) => p.used).map((p) => p.id)).toEqual([id]);
      }
    }
  });

  it("la de terremotos en español no trae una palabra en portugués", async () => {
    world.v1 = v1;
    await packs.closeAllPacks();
    const id = (db.prepare("SELECT id FROM chunks WHERE title = 'Terremoto — Antes' ORDER BY id").get() as { id: number }).id;
    const text = (await packs.readPackSource(`pack:${PACK}:${id}`))!.parts.map((p) => p.body).join("\n");
    expect(text).toContain("Agáchate");
    expect(text).not.toMatch(/ã|õ|ç|Abaixe/);
  });
});
