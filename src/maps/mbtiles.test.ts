/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogModel } from "../models/manifest";

const trust = vi.hoisted(() => ({ assert: vi.fn() }));
vi.mock("../models/modelTrust", () => ({
  assertTrustedModelFile: trust.assert,
  assetPath: (a: { filename: string }) => `file:///docs/${a.filename}`,
}));

const sqlite = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock("expo-sqlite", () => ({ openDatabaseAsync: sqlite.open }));

import { openMapPack, TileCache } from "./mbtiles";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const META = [
  ["name", "Prueba"],
  ["format", "png"],
  ["nido_format", "nido-map-pack"],
  ["nido_format_version", "1"],
  ["bounds", "-1,-1,1,1"],
  ["center", "0,0,2"],
  ["minzoom", "0"],
  ["maxzoom", "4"],
  ["tile_size", "512"],
  ["attribution", "© OpenStreetMap contributors"],
  ["license", "ODbL 1.0"],
].map(([name, value]) => ({ name, value }));

function fakeDb(tiles: Record<string, unknown>) {
  return {
    getAllAsync: vi.fn(async () => META),
    getFirstAsync: vi.fn(async (_sql: string, params: number[]) => {
      const [z, x, row] = params;
      const v = tiles[`${z}/${x}/${row}`];
      return v === undefined ? null : { tile_data: v };
    }),
    closeAsync: vi.fn(async () => undefined),
  };
}

const ASSET = {
  id: "map-test",
  kind: "map",
  format: "mbtiles-raster",
  filename: "maps/test.mbtiles",
  sizeBytes: 10,
  sha256: "0".repeat(64),
} as CatalogModel;

beforeEach(() => {
  trust.assert.mockReset();
  sqlite.open.mockReset();
});

describe("openMapPack", () => {
  it("no abre nada que no sea un pack de mapa", async () => {
    expect(await openMapPack({ ...ASSET, kind: "corpus" } as CatalogModel)).toEqual({ ok: false, reason: "not-a-map-pack" });
    expect(trust.assert).not.toHaveBeenCalled();
  });

  it("comprueba los bytes antes de abrir el SQLite", async () => {
    trust.assert.mockRejectedValue(Object.assign(new Error("x"), { reason: "hash-mismatch" }));
    const r = await openMapPack(ASSET);
    expect(r).toMatchObject({ ok: false, reason: "untrusted" });
    expect(sqlite.open).not.toHaveBeenCalled();
  });

  it("un pack que falta dice missing", async () => {
    trust.assert.mockRejectedValue(Object.assign(new Error("x"), { reason: "missing" }));
    expect(await openMapPack(ASSET)).toMatchObject({ ok: false, reason: "missing" });
  });

  it("abre en la carpeta del pack y lee la tesela por fila TMS", async () => {
    const db = fakeDb({ "2/1/2": PNG });
    sqlite.open.mockResolvedValue(db);
    const r = await openMapPack(ASSET);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(sqlite.open).toHaveBeenCalledWith("test.mbtiles", { useNewConnection: true }, "/docs/maps");
    // XYZ (2, 1, 1) es TMS (2, 1, 2).
    const uri = await r.pack.tile(2, 1, 1);
    expect(uri).toBe(`data:image/png;base64,${Buffer.from(PNG).toString("base64")}`);
    // La segunda vez sale de la caché.
    await r.pack.tile(2, 1, 1);
    expect(db.getFirstAsync).toHaveBeenCalledTimes(1);
  });

  it("no enseña lo que no es PNG ni lo que está fuera de zoom", async () => {
    const db = fakeDb({ "1/0/0": Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]) });
    sqlite.open.mockResolvedValue(db);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    expect(await r.pack.tile(1, 0, 1)).toBeNull();
    expect(await r.pack.tile(9, 0, 0)).toBeNull();
    expect(await r.pack.tile(0, 0, 0)).toBeNull();
  });

  it("cierra y rechaza un SQLite que no es pack de mapa", async () => {
    const db = fakeDb({});
    db.getAllAsync.mockResolvedValue([{ name: "format", value: "pbf" }]);
    sqlite.open.mockResolvedValue(db);
    expect(await openMapPack(ASSET)).toMatchObject({ ok: false, reason: "not-a-map-pack", detail: "not-a-map-pack" });
    expect(db.closeAsync).toHaveBeenCalled();
  });

  it("una lectura que falla da null, no una excepción", async () => {
    const db = fakeDb({});
    db.getFirstAsync.mockRejectedValue(new Error("disk"));
    sqlite.open.mockResolvedValue(db);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    expect(await r.pack.tile(1, 0, 0)).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    await r.pack.close();
    await r.pack.close();
    expect(db.closeAsync).toHaveBeenCalledTimes(1);
    expect(await r.pack.tile(1, 0, 0)).toBeNull();
  });
});

describe("TileCache", () => {
  it("echa la menos usada", () => {
    const c = new TileCache(2);
    c.set("a", "1");
    c.set("b", "2");
    expect(c.get("a")).toBe("1");
    c.set("c", "3");
    expect(c.get("b")).toBeUndefined();
    expect(c.get("a")).toBe("1");
    expect(c.size).toBe(2);
  });

  it("el presupuesto de bytes manda aunque quepan por cuenta (M-4)", () => {
    const c = new TileCache(64, 10);
    c.set("a", "123456");
    c.set("b", "123456");
    expect(c.get("a")).toBeUndefined();
    expect(c.get("b")).toBe("123456");
    expect(c.byteSize).toBe(6);
  });
});
