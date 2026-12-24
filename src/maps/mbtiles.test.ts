/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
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

import { openMapPack, STREETS_RETRY_MS, TileCache } from "./mbtiles";
import { FLAG_CAR_BWD, FLAG_CAR_FWD, FLAG_FOOT, ROUTE_CLASSES } from "./routing";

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

const META_FULL = [...META, { name: "nido_pois", value: "2" }, { name: "nido_graph", value: "1" }];

/** Filas `graph` de una red mínima válida: dos vértices y un tramo. */
function graphRows() {
  const res = ROUTE_CLASSES.indexOf("residential");
  const all = FLAG_FOOT | FLAG_CAR_FWD | FLAG_CAR_BWD;
  const enc = (a: number[], C: typeof Int32Array | typeof Float32Array) => new Uint8Array(new C(a).buffer);
  return [
    { name: "v", data: enc([0, 0, 10000, 0], Int32Array) },
    { name: "e", data: enc([0, 1, 0, 0, 0, (res << 8) | all], Int32Array) },
    { name: "el", data: enc([111.19], Float32Array) },
    { name: "g", data: new Uint8Array(0) },
    { name: "names", data: new TextEncoder().encode(JSON.stringify(["Calle 0"])) },
  ];
}

function fakeDb(tiles: Record<string, unknown>) {
  return {
    getAllAsync: vi.fn(async (_sql: string): Promise<unknown[]> => META),
    getFirstAsync: vi.fn(async (_sql: string, params: number[]): Promise<{ tile_data: unknown } | null> => {
      const [z, x, row] = params;
      const v = tiles[`${z}/${x}/${row}`];
      return v === undefined ? null : { tile_data: v };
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

describe("openMapPack", () => {
  it("B-13: si el fichero ya no está al abrirlo, dice «missing» y no abre SQLite", async () => {
    fsInfo.exists = false;
    try {
      const r = await openMapPack(ASSET);
      expect(r).toMatchObject({ ok: false, reason: "missing" });
      expect(sqlite.open).not.toHaveBeenCalled();
    } finally {
      fsInfo.exists = true;
    }
  });

  it("no abre nada que no sea un pack de mapa", async () => {
    expect(await openMapPack({ ...ASSET, kind: "corpus" } as CatalogModel)).toEqual({ ok: false, reason: "not-a-map-pack" });
    expect(trust.check).not.toHaveBeenCalled();
  });

  it("comprueba los bytes antes de abrir el SQLite", async () => {
    trust.check.mockResolvedValue({ trusted: false, reason: "hash-mismatch", deleteFile: true, sizeOnDiskBytes: 10 });
    const r = await openMapPack(ASSET);
    expect(r).toMatchObject({ ok: false, reason: "untrusted" });
    expect(sqlite.open).not.toHaveBeenCalled();
  });

  it("0.1.151: un mapa de una versión anterior, verificado al instalarlo, se abre", async () => {
    trust.check.mockResolvedValue({ trusted: false, reason: "outdated-pack", deleteFile: false, sizeOnDiskBytes: 10, outdated: true });
    sqlite.open.mockResolvedValue(fakeDb({}));
    const r = await openMapPack(ASSET);
    expect(sqlite.open).toHaveBeenCalled();
    expect(r.ok || r.reason === "not-a-map-pack").toBe(true);
  });

  it("si comprobar lanza, no se abre", async () => {
    trust.check.mockRejectedValue(new Error("io"));
    expect(await openMapPack(ASSET)).toMatchObject({ ok: false, reason: "untrusted" });
    expect(sqlite.open).not.toHaveBeenCalled();
  });

  it("un pack que falta dice missing", async () => {
    trust.check.mockResolvedValue({ trusted: false, reason: "missing", deleteFile: false, sizeOnDiskBytes: 0 });
    expect(await openMapPack(ASSET)).toMatchObject({ ok: false, reason: "missing" });
  });

  it("abre en la carpeta del pack y lee la tesela por fila TMS", async () => {
    const db = fakeDb({ "2/1/2": PNG });
    sqlite.open.mockResolvedValue(db);
    const r = await openMapPack(ASSET);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(sqlite.open).toHaveBeenCalledWith("test.mbtiles", { useNewConnection: true, finalizeUnusedStatementsBeforeClosing: false }, "/docs/maps");
    // XYZ (2, 1, 1) es TMS (2, 1, 2).
    const uri = await r.pack.tile(2, 1, 1);
    expect(uri).toBe(`data:image/png;base64,${Buffer.from(PNG).toString("base64")}`);
    // La segunda vez sale de la caché. (F5-1: la apertura hace además
    // sus COUNT(*) de contraste por getFirstAsync; la vara cuenta solo
    // las lecturas de tesela.)
    await r.pack.tile(2, 1, 1);
    expect(db.getFirstAsync.mock.calls.filter(([sql]) => String(sql).includes("FROM tiles WHERE"))).toHaveLength(1);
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

  it("busca por nombre solo si el pack trae la tabla (constructor 11), y un fallo da vacío", async () => {
    const old = fakeDb({});
    sqlite.open.mockResolvedValue(old);
    const before = await openMapPack(ASSET);
    if (!before.ok) throw new Error(before.reason);
    old.getAllAsync.mockClear();
    expect(await before.pack.named("balboa", (k) => k, null)).toEqual([]);
    expect(old.getAllAsync).not.toHaveBeenCalled();

    const db = fakeDb({});
    db.getAllAsync.mockImplementation(async (sql: string) =>
      sql.includes("FROM named") ? [{ kind: "park", name: "Balboa Park", key: " balboa park", lat: 32.73, lon: -117.14 }] : [...META, { name: "nido_named", value: "1" }]
    );
    sqlite.open.mockResolvedValue(db);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error(r.reason);
    expect((await r.pack.named("balboa", (k) => k, null))[0].hit).toMatchObject({ kind: "park", name: "Balboa Park", source: "place" });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    db.getAllAsync.mockRejectedValue(new Error("io"));
    expect(await r.pack.named("balboa", (k) => k, null)).toEqual([]);
    warn.mockRestore();
    await r.pack.close();
    expect(await r.pack.named("balboa", (k) => k, null)).toEqual([]);
  });

  it("M-104: close() espera a las lecturas en vuelo antes de cerrar la base", async () => {
    let releaseTile!: (v: { tile_data: unknown } | null) => void;
    let releaseGraph!: (v: Array<{ name: unknown; data: unknown }>) => void;
    const tileP = new Promise<{ tile_data: unknown } | null>((r) => { releaseTile = r; });
    const graphP = new Promise<Array<{ name: unknown; data: unknown }>>((r) => { releaseGraph = r; });
    const db = fakeDb({});
    // F5-1: los COUNT(*) de contraste de la apertura resuelven al
    // momento; la promesa en vuelo es solo la de la tesela.
    db.getFirstAsync.mockImplementation((sql: string) =>
      sql.includes("COUNT(*)") ? Promise.resolve({ n: 0 } as unknown as { tile_data: unknown }) : tileP
    );
    db.getAllAsync.mockImplementation(async (sql: string) => (sql.includes("FROM graph") ? graphP : META_FULL));
    sqlite.open.mockResolvedValue(db);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    const tile = r.pack.tile(2, 1, 1);
    const router = r.pack.router();
    let closedFlag = false;
    const closing = r.pack.close().then(() => { closedFlag = true; });
    await new Promise((res) => setTimeout(res, 10));
    expect(closedFlag).toBe(false);
    expect(db.closeAsync).not.toHaveBeenCalled();
    releaseTile(null);
    releaseGraph([]);
    await closing;
    await tile;
    await router;
    expect(db.closeAsync).toHaveBeenCalledTimes(1);
  });

  it("M-105: un fallo pasajero de lugares no se queda cacheado; el acierto sí", async () => {
    const db = fakeDb({});
    let poisCalls = 0;
    db.getAllAsync.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM pois")) {
        poisCalls++;
        if (poisCalls === 1) throw new Error("ocupada");
        return [{ kind: "hospital", name: "Banner", lat: 32.22, lon: -110.97 }];
      }
      if (sql.includes("FROM graph")) return graphRows();
      return META_FULL;
    });
    sqlite.open.mockResolvedValue(db);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    expect(await r.pack.places()).toEqual([]);
    const second = await r.pack.places();
    expect(second.length).toBe(1);
    expect(poisCalls).toBe(2);
    await r.pack.places();
    expect(poisCalls).toBe(2);
    warn.mockRestore();
  });

  it("M-105: un fallo pasajero de la red no se queda cacheado; el acierto sí", async () => {
    const db = fakeDb({});
    let graphCalls = 0;
    db.getAllAsync.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM graph")) {
        graphCalls++;
        if (graphCalls === 1) throw new Error("ocupada");
        return graphRows();
      }
      if (sql.includes("FROM pois")) return [];
      return META_FULL;
    });
    sqlite.open.mockResolvedValue(db);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    expect(await r.pack.router()).toBeNull();
    const second = await r.pack.router();
    expect(second).not.toBeNull();
    expect(graphCalls).toBe(2);
    await r.pack.router();
    expect(graphCalls).toBe(2);
    warn.mockRestore();
  });
});

describe("MN-2: una red de calles que falla siempre", () => {
  /** Una red que no decodifica nunca (largos NaN): como un constructor con un fallo. */
  function brokenGraph() {
    return graphRows().map((r) => (r.name === "el" ? { name: "el", data: new Uint8Array(new Float32Array([Number.NaN]).buffer) } : r));
  }

  it("no se relee en cada búsqueda: tras el primer fallo se reintenta una vez, luego se espera, y al final no se relee", async () => {
    const db = fakeDb({});
    let graphReads = 0;
    db.getAllAsync.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM graph")) {
        graphReads++;
        return brokenGraph();
      }
      return META_FULL;
    });
    sqlite.open.mockResolvedValue(db);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    let now = 1_000_000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
    try {
      const r = await openMapPack(ASSET);
      if (!r.ok) throw new Error("debía abrir");
      // Cinco teclas seguidas: dos lecturas (el fallo pasajero de M-105 se reintenta enseguida), no cinco.
      for (let i = 0; i < 5; i++) expect(await r.pack.router()).toBeNull();
      expect(graphReads).toBe(2);
      // Pasada la espera, un último intento; después ya no se relee aunque pase el tiempo.
      now += STREETS_RETRY_MS[1] + 1;
      expect(await r.pack.router()).toBeNull();
      expect(graphReads).toBe(3);
      now += 3_600_000;
      for (let i = 0; i < 5; i++) expect(await r.pack.router()).toBeNull();
      expect(graphReads).toBe(3);
      // Abrir el mapa de nuevo vuelve a probar (lo que el aviso de la pantalla propone).
      const again = await openMapPack(ASSET);
      if (!again.ok) throw new Error("debía abrir");
      await again.pack.router();
      expect(graphReads).toBe(4);
    } finally {
      clock.mockRestore();
      warn.mockRestore();
    }
  });

  it("un acierto tras un fallo limpia la cuenta", async () => {
    const db = fakeDb({});
    let graphReads = 0;
    db.getAllAsync.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM graph")) {
        graphReads++;
        if (graphReads === 1) throw new Error("ocupada");
        return graphRows();
      }
      return META_FULL;
    });
    sqlite.open.mockResolvedValue(db);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    expect(await r.pack.router()).toBeNull();
    expect(await r.pack.router()).not.toBeNull();
    expect(graphReads).toBe(2);
    warn.mockRestore();
  });
});

describe("MN-4: nido_named se contrasta con la tabla named", () => {
  it("con nido_named=0 y la tabla llena, manda la tabla y la búsqueda por nombre consulta", async () => {
    const db = fakeDb({});
    db.getAllAsync.mockImplementation(async (sql: string) =>
      sql.includes("FROM named")
        ? [{ kind: "park", name: "Balboa Park", key: " balboa park", lat: 0.1, lon: 0.1 }]
        : [...META, { name: "nido_named", value: "0" }]
    );
    db.getFirstAsync.mockImplementation(async (sql: string) =>
      (sql.includes("FROM named") ? { n: 1 } : null) as unknown as { tile_data: unknown } | null
    );
    sqlite.open.mockResolvedValue(db);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    expect(r.pack.meta.namedCount).toBe(1);
    expect((await r.pack.named("balboa", (k) => k, null))[0]?.hit).toMatchObject({ name: "Balboa Park" });
  });

  it("sin tabla que contar, manda la metadata como antes", async () => {
    const db = fakeDb({});
    db.getAllAsync.mockImplementation(async () => [...META, { name: "nido_named", value: "7" }]);
    db.getFirstAsync.mockImplementation(async () => {
      throw new Error("no such table: named");
    });
    sqlite.open.mockResolvedValue(db);
    const r = await openMapPack(ASSET);
    if (!r.ok) throw new Error("debía abrir");
    expect(r.pack.meta.namedCount).toBe(7);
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
