/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogModel } from "../models/manifest";

/**
 * La puerta «Agregar mapa» de principio a fin, con un sistema de
 * ficheros en memoria (el mismo patrón que packImporter.test.ts).
 * El catálogo se inyecta por la costura de la puerta con la huella
 * REAL de un fichero de mapa pequeño construido aquí: así la
 * aceptación ejerce el camino entero (huella → pin → meta →
 * promoción → diario) sin arrastrar los 398 MB de San Diego a la
 * suite. Que los pins publicados nombran sus mapas lo ata
 * models/mapPackImport.test.ts contra el catálogo firmado real.
 */

const DOCS = "file:///docs/";
const CACHE = "file:///cache/";
const MAPS_DIR = `${DOCS}maps/`;

const h = vi.hoisted(() => ({
  DOCS: "file:///docs/",
  CACHE: "file:///cache/",
  files: new Map<string, Uint8Array>(),
  metas: new Map<string, Record<string, string>>(),
  mtimes: new Map<string, number>(),
  state: {
    pickerResult: null as unknown,
    pickerResults: [] as unknown[],
  },
}));

function fsMock() {
  const files = h.files;
  const mtimes = h.mtimes;
  const info = (uri: string) => {
    const bytes = files.get(uri);
    return bytes
      ? { exists: true, isDirectory: false, uri, size: bytes.length, modificationTime: (mtimes.get(uri) ?? 1_700_000_000_000) / 1000 }
      : { exists: false, isDirectory: false, uri, size: 0 };
  };
  return {
    documentDirectory: h.DOCS,
    cacheDirectory: h.CACHE,
    EncodingType: { UTF8: "utf8", Base64: "base64" },
    getInfoAsync: async (uri: string) => info(uri),
    makeDirectoryAsync: async () => {},
    writeAsStringAsync: async (uri: string, text: string) => {
      files.set(uri, new TextEncoder().encode(text));
      mtimes.set(uri, Date.now());
    },
    readAsStringAsync: async (uri: string) => {
      const bytes = files.get(uri);
      if (!bytes) throw new Error(`mock FS: no such file ${uri}`);
      return new TextDecoder().decode(bytes);
    },
    copyAsync: async ({ from, to }: { from: string; to: string }) => {
      const bytes = files.get(from);
      if (!bytes) throw new Error(`mock FS: no such file ${from}`);
      files.set(to, bytes);
      mtimes.set(to, Date.now());
    },
    moveAsync: async ({ from, to }: { from: string; to: string }) => {
      const bytes = files.get(from);
      if (!bytes) throw new Error(`mock FS: no such file ${from}`);
      files.set(to, bytes);
      files.delete(from);
      mtimes.set(to, Date.now());
    },
    deleteAsync: async (uri: string, opts?: { idempotent?: boolean }) => {
      if (!files.delete(uri) && !opts?.idempotent) throw new Error(`mock FS: no such file ${uri}`);
    },
    getContentUriAsync: async (uri: string) => uri,
  };
}
vi.mock("expo-file-system/legacy", () => fsMock());

vi.mock("expo-file-system", () => ({
  FileMode: { Interleaved: 0 },
  File: class {
    constructor(private readonly uri: string) {}
    open() {
      const uri = this.uri;
      let offset = 0;
      return {
        set offset(v: number | null) {
          if (v !== null) offset = v;
        },
        get size() {
          return h.files.get(uri)?.length ?? null;
        },
        readBytes: (len: number) => {
          const bytes = h.files.get(uri);
          if (!bytes) throw new Error(`mock FS: no such file ${uri}`);
          const slice = bytes.subarray(offset, offset + len);
          offset += slice.length;
          return slice.slice();
        },
        close: () => {},
      };
    }
  },
}));

vi.mock("expo-sqlite", () => ({
  openDatabaseAsync: async (name: string, _opts: unknown, dir: string) => {
    const uri = `file://${dir}/${name}`;
    const meta = h.metas.get(uri);
    if (!meta) throw new Error("file is not a database");
    return {
      getAllAsync: async (sql: string) => {
        if (/FROM metadata/.test(sql)) return Object.entries(meta).map(([n, value]) => ({ name: n, value }));
        return [];
      },
      // B-13: la apertura de solo lectura pone la conexión en query_only.
      execAsync: async () => {},
      closeAsync: async () => {},
    };
  },
}));

vi.mock("expo-document-picker", () => ({
  getDocumentAsync: async () =>
    h.state.pickerResults.length > 0 ? h.state.pickerResults.shift() : h.state.pickerResult,
}));

import { importMapFromFile } from "./mapPackImporter";
import { assetPath, packFileState, resetInstallReconcileForTests } from "../models/modelTrust";
import { getInstallRecord } from "../models/installState";

// ---------------------------------------------------------------------------
// Fixtures: un pack de mapa pequeño pero con la forma real
// ---------------------------------------------------------------------------

const MAP_META: Record<string, string> = {
  name: "Prueba",
  format: "png",
  nido_format: "nido-map-pack",
  nido_format_version: "1",
  bounds: "-1,-1,1,1",
  center: "0,0,2",
  minzoom: "0",
  maxzoom: "4",
  tile_size: "512",
  attribution: "© OpenStreetMap contributors",
  license: "ODbL 1.0",
};

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** Un «pack» de bytes con su meta registrada, como lo dejaría el selector. */
function stageMapFile(name: string, bytes: Uint8Array, meta: Record<string, string> | null = MAP_META): string {
  const uri = `${CACHE}DocumentPicker/${name}`;
  h.files.set(uri, bytes);
  if (meta) h.metas.set(uri, meta);
  h.state.pickerResult = { canceled: false, assets: [{ uri, name, size: bytes.length }] };
  return uri;
}

function mapEntry(bytes: Uint8Array, overrides: Partial<CatalogModel> = {}): CatalogModel {
  return {
    id: "map-prueba",
    kind: "map",
    format: "mbtiles-raster",
    filename: "maps/map-prueba.mbtiles",
    sizeBytes: bytes.length,
    sha256: sha256(bytes),
    license: "ODbL 1.0",
    licenseUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
    sourceUrl: "https://example.invalid/prueba.mbtiles",
    languages: [],
    mapBounds: [-1, -1, 1, 1],
    ...overrides,
  } as CatalogModel;
}

const DEST = `${MAPS_DIR}map-prueba.mbtiles`;
const acceptAll = async () => true;

beforeEach(() => {
  h.files.clear();
  h.metas.clear();
  h.mtimes.clear();
  h.state.pickerResult = null;
  h.state.pickerResults = [];
  resetInstallReconcileForTests();
});

// ---------------------------------------------------------------------------

describe("importMapFromFile: aceptación", () => {
  it("instala un mapa verificado en su sitio, con su asiento de diario", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const entry = mapEntry(bytes);
    const pickedUri = stageMapFile("map-prueba.mbtiles", bytes);

    const outcome = await importMapFromFile(acceptAll, [entry]);

    expect(outcome).toEqual({ status: "imported", entry });
    expect(h.files.get(DEST)).toEqual(bytes);
    // La copia del selector se borra: no queda el fichero en claro en la caché.
    expect(h.files.has(pickedUri)).toBe(false);
    const rec = await getInstallRecord("map-prueba");
    expect(rec?.status).toBe("installed");
    expect(rec?.sha256).toBe(entry.sha256);
    // Y la puerta de confianza lo ve como el fichero vigente del catálogo.
    expect(await packFileState(entry)).toBe("current");
  });

  it("la persona puede cancelar en la confirmación y no se copia nada", async () => {
    const bytes = new Uint8Array([9, 9, 9]);
    const entry = mapEntry(bytes);
    stageMapFile("map-prueba.mbtiles", bytes);

    const outcome = await importMapFromFile(async () => false, [entry]);

    expect(outcome).toEqual({ status: "cancelled" });
    expect(h.files.has(DEST)).toBe(false);
  });

  it("M-05: un selector que falla lo dice; no se confunde con cancelar", async () => {
    h.state.pickerResults = [Promise.reject(new Error("ENOSPC: no space left on device"))];
    await expect(importMapFromFile(acceptAll, [mapEntry(new Uint8Array([1]))])).rejects.toThrow("ENOSPC");
    expect(h.files.has(DEST)).toBe(false);
  });

  it("N-05: un mapa del catálogo firmado nunca es «demasiado grande»", async () => {
    const bytes = new Uint8Array([5, 5, 5]);
    const big = 700 * 1024 * 1024;
    const entry = { ...mapEntry(bytes), sizeBytes: big };
    stageMapFile("map-prueba.mbtiles", bytes);
    (h.state.pickerResult as { assets: Array<{ size: number }> }).assets[0]!.size = big;
    const outcome = await importMapFromFile(async () => false, [entry]);
    expect(outcome).toEqual({ status: "cancelled" }); // llegó a la confirmación
  });

  it("cancelar el selector no toca nada", async () => {
    h.state.pickerResult = { canceled: true, assets: [] };
    const outcome = await importMapFromFile(acceptAll, [mapEntry(new Uint8Array([1]))]);
    expect(outcome).toEqual({ status: "cancelled" });
  });
});

describe("importMapFromFile: rechazos (no se instala nada)", () => {
  it("un byte alterado rompe la huella: no firmado por nosotros", async () => {
    const good = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const entry = mapEntry(good);
    const altered = new Uint8Array(good);
    altered[3] = 0xff;
    stageMapFile("map-prueba.mbtiles", altered);

    const outcome = await importMapFromFile(acceptAll, [entry]);

    expect(outcome).toEqual({ status: "rejected", reason: "not-signed-by-us" });
    expect(h.files.has(DEST)).toBe(false);
    expect(await getInstallRecord("map-prueba")).toBeNull();
  });

  it("un fichero que no es .mbtiles no es un pack de mapa", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    stageMapFile("notas.txt", bytes);
    const outcome = await importMapFromFile(acceptAll, [mapEntry(bytes)]);
    expect(outcome).toEqual({ status: "rejected", reason: "not-a-map-pack" });
    expect(h.files.has(DEST)).toBe(false);
  });

  it("huella firmada pero meta que no es de un pack de NIDO: no es un pack de mapa", async () => {
    const bytes = new Uint8Array([4, 2, 0]);
    const entry = mapEntry(bytes);
    stageMapFile("map-prueba.mbtiles", bytes, { name: "Otra cosa", format: "png" });

    const outcome = await importMapFromFile(acceptAll, [entry]);

    expect(outcome).toEqual({ status: "rejected", reason: "not-a-map-pack" });
    expect(h.files.has(DEST)).toBe(false);
  });

  it("un fichero ilegible como base de datos está dañado", async () => {
    const bytes = new Uint8Array([7, 7, 7]);
    const entry = mapEntry(bytes);
    stageMapFile("map-prueba.mbtiles", bytes, null);

    const outcome = await importMapFromFile(acceptAll, [entry]);

    expect(outcome).toEqual({ status: "rejected", reason: "damaged" });
    expect(h.files.has(DEST)).toBe(false);
  });

  it("un fichero por encima del tope se rechaza antes de hashearlo", async () => {
    const entry = mapEntry(new Uint8Array([1]));
    const uri = `${CACHE}DocumentPicker/enorme.mbtiles`;
    h.files.set(uri, new Uint8Array([1]));
    h.state.pickerResult = {
      canceled: false,
      assets: [{ uri, name: "enorme.mbtiles", size: 600 * 1024 * 1024 }],
    };
    const outcome = await importMapFromFile(acceptAll, [entry]);
    expect(outcome).toEqual({ status: "rejected", reason: "too-large" });
    expect(h.files.has(DEST)).toBe(false);
  });
});

describe("importMapFromFile: ya al día y actualización", () => {
  it("el mismo mapa y los mismos bytes: ya está al día, sin confirmación ni copia", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    const entry = mapEntry(bytes);
    stageMapFile("map-prueba.mbtiles", bytes);
    await importMapFromFile(acceptAll, [entry]);
    expect(h.files.get(DEST)).toEqual(bytes);

    stageMapFile("map-prueba.mbtiles", bytes);
    const confirm = vi.fn(async () => true);
    const outcome = await importMapFromFile(confirm, [entry]);

    expect(outcome).toEqual({ status: "already-current", entry });
    expect(confirm).not.toHaveBeenCalled();
  });

  it("una versión nueva del mismo mapa actualiza: el sitio queda con los bytes nuevos y el diario al día", async () => {
    const v1 = new Uint8Array([1, 1, 1, 1]);
    const v2 = new Uint8Array([2, 2, 2, 2, 2]);
    const entryV1 = mapEntry(v1);
    stageMapFile("map-prueba.mbtiles", v1);
    await importMapFromFile(acceptAll, [entryV1]);
    expect(h.files.get(DEST)).toEqual(v1);

    // La casa firma la v2 (mismo id, otra huella): el fichero que la
    // persona trae es la v2 y la puerta lo trata como actualización.
    const entryV2 = mapEntry(v2);
    stageMapFile("map-prueba.mbtiles", v2);
    const seen: string[] = [];
    const outcome = await importMapFromFile(
      async (_e, kind) => {
        seen.push(kind);
        return true;
      },
      [entryV2]
    );

    expect(outcome).toEqual({ status: "updated", entry: entryV2 });
    expect(seen).toEqual(["update"]);
    expect(h.files.get(DEST)).toEqual(v2);
    expect(await getInstallRecord("map-prueba")).toMatchObject({ sha256: entryV2.sha256 });
    expect(await packFileState(entryV2)).toBe("current");
  });

  it("una actualización que no verifica deja el mapa viejo intacto", async () => {
    const v1 = new Uint8Array([1, 1, 1, 1]);
    const v2 = new Uint8Array([2, 2, 2, 2, 2]);
    const entryV1 = mapEntry(v1);
    stageMapFile("map-prueba.mbtiles", v1);
    await importMapFromFile(acceptAll, [entryV1]);

    // La persona trae un fichero que dice ser la v2 pero viene
    // alterado: la huella no es el pin de la v2 y se rechaza.
    const entryV2 = mapEntry(v2);
    const altered = new Uint8Array(v2);
    altered[0] = 0xee;
    stageMapFile("map-prueba.mbtiles", altered);
    const outcome = await importMapFromFile(acceptAll, [entryV2]);

    expect(outcome).toEqual({ status: "rejected", reason: "not-signed-by-us" });
    expect(h.files.get(DEST)).toEqual(v1);
    expect(await packFileState(entryV1)).toBe("current");
  });

  it("el mapa agregado se reconoce como el mismo cuando el catálogo firma una versión nueva: queda «desactualizado», no extraño", async () => {
    const v1 = new Uint8Array([1, 1, 1, 1]);
    const v2 = new Uint8Array([2, 2, 2, 2, 2]);
    const entryV1 = mapEntry(v1);
    stageMapFile("map-prueba.mbtiles", v1);
    await importMapFromFile(acceptAll, [entryV1]);

    // Una versión futura de la app trae el pin de la v2 para el
    // mismo id: la ficha del mapa debe ofrecer «Actualizar» (el
    // patrón de la 0.1.151), no tratar el fichero como ajeno.
    const entryV2 = mapEntry(v2);
    expect(await packFileState(entryV2)).toBe("outdated");
    // Y el destino que la puerta de ficheros usa es el mismo sitio.
    expect(assetPath(entryV2)).toBe(`file:///docs/maps/map-prueba.mbtiles`);
  });
});
