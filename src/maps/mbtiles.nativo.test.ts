/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * MN-8 (auditoría 2026-12-23): el motor nativo de calles e imágenes va por
 * la llave de cada apertura del pack, no por la ruta del fichero. Cerrar la
 * apertura vieja de un mapa que se acaba de reabrir (tras actualizarlo, o al
 * volver a la pantalla) no suelta lo de la nueva. Aquí con un doble del
 * puente; el orden real de los hilos nativos se confirma en el teléfono.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogModel } from "../models/manifest";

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

const native = vi.hoisted(() => {
  let seq = 0;
  const alive = new Map<string, string>();
  return {
    alive,
    attachStreets: vi.fn((path: string) => {
      const key = `k${++seq}`;
      alive.set(key, path);
      return key;
    }),
    openStreets: vi.fn(async (key: string) => {
      if (!alive.has(key)) throw new Error("map pack closed");
      return 1;
    }),
    mapTile: vi.fn(async (key: string) => (alive.has(key) ? `data:image/png;base64,${key}` : null)),
    closeStreets: vi.fn(async (key: string) => {
      alive.delete(key);
    }),
    streetRoute: vi.fn(),
    searchStreetNames: vi.fn(async (key: string) => {
      if (!alive.has(key)) throw new Error("map pack closed");
      return [];
    }),
  };
});
vi.mock("nido-geo", () => ({
  hasStreets: () => true,
  attachStreets: native.attachStreets,
  openStreets: native.openStreets,
  mapTile: native.mapTile,
  closeStreets: native.closeStreets,
  streetRoute: native.streetRoute,
  searchStreetNames: native.searchStreetNames,
}));

import { openMapPack } from "./mbtiles";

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
  ["nido_graph", "1"],
].map(([name, value]) => ({ name, value }));

const ASSET = { id: "map-test", kind: "map", format: "mbtiles-raster", filename: "maps/test.mbtiles", sizeBytes: 10, sha256: "0".repeat(64) } as CatalogModel;

function fakeDb() {
  return {
    getAllAsync: vi.fn(async () => META),
    getFirstAsync: vi.fn(async () => null),
    closeAsync: vi.fn(async () => undefined),
    execAsync: vi.fn(async (_sql: string) => undefined),
  };
}

beforeEach(() => {
  trust.check.mockReset();
  trust.check.mockResolvedValue({ trusted: true, reason: "ok", deleteFile: false, sizeOnDiskBytes: 10 });
  sqlite.open.mockReset();
  sqlite.open.mockImplementation(async () => fakeDb());
  vi.clearAllMocks();
});

describe("MN-8: el motor nativo es de cada apertura", () => {
  it("cerrar la apertura vieja del mismo mapa no deja sin motor ni imágenes a la nueva", async () => {
    const old = await openMapPack(ASSET);
    const fresh = await openMapPack(ASSET);
    if (!old.ok || !fresh.ok) throw new Error("debían abrir");
    // Las dos aperturas son del mismo fichero, pero cada una con su llave.
    expect(native.attachStreets).toHaveBeenCalledTimes(2);
    const [k1, k2] = native.attachStreets.mock.results.map((r) => r.value as string);
    expect(k1).not.toBe(k2);
    const router = await fresh.pack.router();
    expect(router).not.toBeNull();
    // La pantalla cierra la vieja después de abrir la nueva (M-104 espera lo suyo en vuelo).
    await old.pack.close();
    expect(native.closeStreets).toHaveBeenCalledWith(k1);
    expect(native.closeStreets).not.toHaveBeenCalledWith(k2);
    // La nueva sigue con su red y sus imágenes, leídas por su propia llave.
    await expect(router!.searchStreets("calle", null, 5)).resolves.toEqual([]);
    expect(await fresh.pack.tile(1, 0, 0)).toBe(`data:image/png;base64,${k2}`);
    expect(native.mapTile.mock.calls.at(-1)?.[0]).toBe(k2);
    await fresh.pack.close();
    expect(native.closeStreets).toHaveBeenLastCalledWith(k2);
  });
});
