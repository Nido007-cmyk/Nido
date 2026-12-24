/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogModel } from "../models/manifest";

/**
 * TANDA E · F5-1 (auditoría adversaria 2026-12-21): los conteos que la
 * tabla `metadata` DECLARA de un pack (`nido_pois`, `tile_count`) nunca
 * se contrastaban con las tablas reales, y gobernaban: un pack bien
 * firmado pero mal construido con `nido_pois=0` y la tabla `pois` llena
 * se abría «sin lugares» para siempre, porque places() ni consultaba la
 * tabla. La cura: al abrir, los conteos se contrastan con COUNT(*) y
 * manda la tabla. Si la tabla no se puede contar (no existe o la
 * lectura falla), manda la metadata como antes: la apertura no se
 * rompe por el contraste.
 */

const trust = vi.hoisted(() => ({ check: vi.fn() }));
vi.mock("../models/modelTrust", () => ({
  checkModelTrust: trust.check,
  assetPath: (a: { filename: string }) => `file:///docs/${a.filename}`,
}));

const sqlite = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock("expo-sqlite", () => ({ openDatabaseAsync: sqlite.open }));
// B-13: el pack se abre en solo lectura y solo si el fichero está.
const fsInfo = vi.hoisted(() => ({ exists: true, isDirectory: false, size: 10 }));
vi.mock("expo-file-system/legacy", () => ({
  getInfoAsync: vi.fn(async () => fsInfo),
  deleteAsync: vi.fn(async () => undefined),
}));

import { openMapPack } from "./mbtiles";

const META_BASE = [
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
];

const POI_ROWS = [
  { kind: "hospital", name: "Banner", lat: 32.22, lon: -110.97 },
  { kind: "pharmacy", name: "Farmacia", lat: 32.23, lon: -110.96 },
];

function fakeDb(opts: {
  metaExtra: Array<[string, string]>;
  poiCount: number | null; // null = la tabla pois no existe (COUNT lanza)
  tileCount: number | null;
  poiRows?: typeof POI_ROWS;
}) {
  const meta = [...META_BASE, ...opts.metaExtra].map(([name, value]) => ({ name, value }));
  return {
    getAllAsync: vi.fn(async (sql: string): Promise<unknown[]> => {
      if (sql.includes("FROM pois")) return opts.poiRows ?? POI_ROWS;
      return meta;
    }),
    getFirstAsync: vi.fn(async (sql: string): Promise<{ n: number } | { tile_data: unknown } | null> => {
      if (sql.includes("COUNT(*)") && sql.includes("pois")) {
        if (opts.poiCount === null) throw new Error("no such table: pois");
        return { n: opts.poiCount };
      }
      if (sql.includes("COUNT(*)") && sql.includes("tiles")) {
        if (opts.tileCount === null) throw new Error("no such table: tiles");
        return { n: opts.tileCount };
      }
      return null;
    }),
    closeAsync: vi.fn(async () => undefined),
    execAsync: vi.fn(async (_sql: string) => undefined),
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
  trust.check.mockReset();
  trust.check.mockResolvedValue({ trusted: true, reason: "ok", deleteFile: false, sizeOnDiskBytes: 10 });
  sqlite.open.mockReset();
});

describe("F5-1: al abrir, los conteos se contrastan con las tablas y manda la tabla", () => {
  it("nido_pois=0 falso con filas reales: el pack lista sus lugares", async () => {
    const db = fakeDb({
      metaExtra: [
        ["nido_pois", "0"],
        ["tile_count", "0"],
      ],
      poiCount: 2,
      tileCount: 7,
    });
    sqlite.open.mockResolvedValue(db);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    expect(r.pack.meta.poiCount).toBe(2);
    expect(r.pack.meta.tileCount).toBe(7);
    const places = await r.pack.places();
    expect(places.map((p) => p.name)).toEqual(["Banner", "Farmacia"]);
  });

  it("la tabla también manda a la baja: metadata dice 5, la tabla tiene 0", async () => {
    const db = fakeDb({
      metaExtra: [
        ["nido_pois", "5"],
        ["tile_count", "9"],
      ],
      poiCount: 0,
      tileCount: 0,
      poiRows: [],
    });
    sqlite.open.mockResolvedValue(db);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    expect(r.pack.meta.poiCount).toBe(0);
    expect(r.pack.meta.tileCount).toBe(0);
    expect(await r.pack.places()).toEqual([]);
  });

  it("control: conteos que ya casan quedan como estaban", async () => {
    const db = fakeDb({
      metaExtra: [
        ["nido_pois", "2"],
        ["tile_count", "7"],
      ],
      poiCount: 2,
      tileCount: 7,
    });
    sqlite.open.mockResolvedValue(db);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    expect(r.pack.meta.poiCount).toBe(2);
    expect(r.pack.meta.tileCount).toBe(7);
    expect((await r.pack.places()).length).toBe(2);
  });

  it("sin tabla pois (COUNT lanza) el pack abre y manda la metadata, como antes", async () => {
    const db = fakeDb({
      metaExtra: [
        ["nido_pois", "3"],
        ["tile_count", "4"],
      ],
      poiCount: null,
      tileCount: null,
    });
    sqlite.open.mockResolvedValue(db);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    expect(r.pack.meta.poiCount).toBe(3);
    expect(r.pack.meta.tileCount).toBe(4);
    warn.mockRestore();
  });
});
