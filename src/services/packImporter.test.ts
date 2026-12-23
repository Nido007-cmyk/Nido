/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * packImporter.test.ts — the signed-pack door, end to end over an
 * in-memory filesystem, with the REAL bytes of the store's SALVORA pack 1
 * and of NIDO's Esencial (read from the store zips in the workspace; the
 * pack-1 zip resolves from the SALVORA_PACK1_ZIP environment variable
 * when set, else from the house default path. The blocks skip visibly
 * when the zips are absent, since packs are never committed to the repo).
 *
 * The invariant under test is PI-2's: a rejection — for signature, for
 * hash, for format, for a missing manifest — copies NOTHING into corpus/
 * and writes NO origin record. Only a fully verified pack is promoted,
 * and only after the caller's confirmation.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("ram-monitor", () => ({
  getDeviceTotalRamBytes: () => 8 * 1024 ** 3,
  getMemoryInfo: () => ({ rssBytes: 0 }),
}));

// ---------------------------------------------------------------------------
// In-memory filesystem + native-module mocks (shared via vi.hoisted).
// ---------------------------------------------------------------------------

const h = vi.hoisted(() => {
  const DOCS = "file:///docs/";
  const CACHE = "file:///cache/";
  const files = new Map<string, Uint8Array>();
  const metas = new Map<string, Record<string, string>>();
  const state = {
    pickerResult: null as null | { canceled: boolean; assets: Array<{ uri: string; name: string; size?: number }> },
    // 0.1.86: cola de resultados del selector. Cuando hay cola, cada
    // getDocumentAsync consume el siguiente (el primer gesto y, si
    // hace falta, el segundo selector del manifiesto); sin cola, el
    // comportamiento de siempre: pickerResult para toda llamada.
    pickerResults: [] as Array<null | { canceled: boolean; assets: Array<{ uri: string; name: string; size?: number }> }>,
    moves: 0,
    closePackCalls: [] as string[],
  };
  return { DOCS, CACHE, files, metas, state };
});

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: h.DOCS,
  cacheDirectory: h.CACHE,
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: async (uri: string) => {
    const f = h.files.get(uri);
    return f
      ? { exists: true, isDirectory: false, size: f.length, modificationTime: 1000 }
      : { exists: false, isDirectory: false, size: 0 };
  },
  readAsStringAsync: async (
    uri: string,
    opts?: { encoding?: string; position?: number; length?: number }
  ) => {
    const f = h.files.get(uri);
    if (!f) throw new Error(`ENOENT ${uri}`);
    if (opts?.encoding === "base64") {
      const start = opts.position ?? 0;
      const len = opts.length ?? f.length - start;
      return Buffer.from(f.subarray(start, start + len)).toString("base64");
    }
    return Buffer.from(f).toString("utf8");
  },
  writeAsStringAsync: async (uri: string, text: string) => {
    h.files.set(uri, new TextEncoder().encode(text));
  },
  deleteAsync: async (uri: string, opts?: { idempotent?: boolean }) => {
    if (!h.files.delete(uri) && !opts?.idempotent) throw new Error(`ENOENT ${uri}`);
  },
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    const f = h.files.get(from);
    if (!f) throw new Error(`ENOENT ${from}`);
    h.files.set(to, f);
    h.files.delete(from);
    h.state.moves++;
  },
  makeDirectoryAsync: async () => {},
  readDirectoryAsync: async (uri: string) =>
    [...h.files.keys()].filter((k) => k.startsWith(uri)).map((k) => k.slice(uri.length)),
}));

// D-06 (auditoría 2026-12-19): la verificación de origen hashea con la
// API NUEVA de expo-file-system (FileHandle, offset de 64 bits); la
// legada satura la posición en 2 GiB. Doble sobre el mismo almacén.
vi.mock("expo-file-system", () => ({
  FileMode: { ReadOnly: "r" },
  File: class {
    constructor(private uri: string) {}
    open() {
      const uri = this.uri;
      let offset = 0;
      return {
        get offset() {
          return offset;
        },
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
        if (/FROM meta/.test(sql)) return Object.entries(meta).map(([key, value]) => ({ key, value }));
        // M-35/m-91: the door's step 5 reads the internal schema. This
        // mock answers it from the REAL bytes (node:sqlite), the same
        // way realMeta below reads a staged pack's meta — a synthetic
        // schema here would let the step pass packs it should reject.
        const pragma = /PRAGMA table_info\((\w+)\)/.exec(sql);
        if (pragma) return (realPackSchema(uri).tables[pragma[1]] ?? []).map((n) => ({ name: n }));
        const count = /SELECT COUNT\(\*\) AS n FROM (\w+)/.exec(sql);
        if (count) return [{ n: realPackSchema(uri).counts[count[1]] ?? 0 }];
        return Object.entries(meta).map(([key, value]) => ({ key, value }));
      },
      closeAsync: async () => {},
    };
  },
}));

/**
 * The real schema (tables, columns, row counts) of the pack file staged
 * at `uri`, read from its actual bytes with node:sqlite and cached per
 * URI. Empty when the bytes are not a readable database.
 */
const realSchemaCache = new Map<string, { tables: Record<string, string[]>; counts: Record<string, number> }>();
function realPackSchema(uri: string): { tables: Record<string, string[]>; counts: Record<string, number> } {
  const bytes = h.files.get(uri);
  if (!bytes) return { tables: {}, counts: {} };
  // Keyed by a fingerprint of the bytes, not just the URI: a test that
  // stages different bytes at the same URI (an updated edition) must
  // not read the previous file's schema.
  const key = `${uri}:${bytes.length}:${createHash("sha256").update(bytes.subarray(0, 4096)).digest("hex")}`;
  const cached = realSchemaCache.get(key);
  if (cached) return cached;
  const empty = { tables: {} as Record<string, string[]>, counts: {} as Record<string, number> };
  const fs = require("node:fs") as typeof import("node:fs");
  const os = require("node:os") as typeof import("node:os");
  const path = require("node:path") as typeof import("node:path");
  const tmp = path.join(os.tmpdir(), `.packimporter-schema-${process.pid}-${realSchemaCache.size}.sqlite`);
  fs.writeFileSync(tmp, bytes);
  try {
    const db = new DatabaseSync(tmp, { readOnly: true });
    const tables: Record<string, string[]> = {};
    for (const t of ["meta", "chunks", "guides", "regions", "facts"]) {
      const cols = db.prepare(`PRAGMA table_info(${t})`).all() as Array<{ name: string }>;
      if (cols.length > 0) tables[t] = cols.map((c) => c.name);
    }
    const counts: Record<string, number> = {};
    for (const t of ["chunks", "guides", "regions", "facts"]) {
      if (tables[t]) {
        const row = db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number };
        counts[t] = Number(row.n);
      }
    }
    db.close();
    const out = { tables, counts };
    realSchemaCache.set(key, out);
    return out;
  } catch {
    return empty;
  } finally {
    fs.unlinkSync(tmp);
  }
}

vi.mock("expo-document-picker", () => ({
  getDocumentAsync: async () =>
    h.state.pickerResults.length > 0 ? h.state.pickerResults.shift() : h.state.pickerResult,
}));

vi.mock("../rag/packs", () => ({
  closePack: async (id: string) => {
    h.state.closePackCalls.push(id);
  },
}));
vi.mock("../rag/vectorIndex", () => ({ deletePackIndexes: async () => {} }));

import { importPackFromFile, listImportedPacks, packFileUri, removeImportedPack, verifiedImportedPacks } from "./packImporter";
import { resetInstallReconcileForTests } from "../models/modelTrust";

// ---------------------------------------------------------------------------
// Real store fixtures
// ---------------------------------------------------------------------------

const STORE_DIR = join(homedir(), "workspace/your_files/salvora-packs");
const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), "../models/fixtures");
/** Env override → store zip (the real paid bytes, local only) → repo fixture. */
function resolvePackZip(envValue: string | undefined, name: string): { path: string; fromStore: boolean } {
  if (envValue) return { path: envValue, fromStore: false };
  const store = join(STORE_DIR, name);
  if (existsSync(store)) return { path: store, fromStore: true };
  return { path: join(FIXTURES_DIR, name), fromStore: false };
}
const SALVORA_RES = resolvePackZip(process.env.SALVORA_PACK1_ZIP, "salvora-emergencias-casa-edicion-2026-11.zip");
const ESENCIAL_RES = resolvePackZip(process.env.NIDO_ESENCIAL_ZIP, "salvora-esencial-edicion-2026-11.zip");
const SALVORA_ZIP = SALVORA_RES.path;
const ESENCIAL_ZIP = ESENCIAL_RES.path;
const REAL_ZIPS_PRESENT = existsSync(SALVORA_ZIP) && existsSync(ESENCIAL_ZIP);
if (!REAL_ZIPS_PRESENT) {
  // Declared skip, never a failure: the real-bytes suite below is
  // skipped by describe.runIf and this line is the visible notice.
  console.warn(
    `[packImporter.test] real pack zips NOT found (pack 1: ${SALVORA_ZIP}; esencial: ${ESENCIAL_ZIP})` +
      " — real-bytes cases SKIPPED. Set SALVORA_PACK1_ZIP / NIDO_ESENCIAL_ZIP to run them."
  );
} else if (!SALVORA_RES.fromStore || !ESENCIAL_RES.fromStore) {
  // Visible notice, not a skip: in CI the suite runs against the
  // committed fixtures (scripts/build-pack-fixtures.mjs; 0.1.111,
  // audit §6.1) — the SALVORA one signed with the real store key,
  // the Esencial one the real free bytes.
  console.warn("[packImporter.test] real-bytes suite running against the repo fixtures (store zips not present here).");
}

function zipEntries(zipPath: string): Map<string, Buffer> {
  const buf = readFileSync(zipPath);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65536); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error(`no end-of-central-directory in ${zipPath}`);
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  for (let n = 0; n < count; n++) {
    const method = buf.readUInt16LE(off + 10);
    const csize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString("utf8", off + 46, off + 46 + nameLen);
    const dataStart = localOff + 30 + buf.readUInt16LE(localOff + 26) + buf.readUInt16LE(localOff + 28);
    const raw = buf.subarray(dataStart, dataStart + csize);
    out.set(name, method === 8 ? inflateRawSync(raw) : Buffer.from(raw));
    off += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function realMeta(sqliteBytes: Buffer): Record<string, string> {
  const tmp = join(tmpdir(), `.packimporter-test-${process.pid}.sqlite`);
  const fs = require("node:fs") as typeof import("node:fs");
  fs.writeFileSync(tmp, sqliteBytes);
  try {
    const db = new DatabaseSync(tmp, { readOnly: true });
    const rows = db.prepare("SELECT key, value FROM meta").all() as Array<{ key: string; value: string }>;
    db.close();
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  } finally {
    fs.unlinkSync(tmp);
  }
}

const corpusFiles = () =>
  [...h.files.keys()].filter((k) => k.startsWith(`${h.DOCS}corpus/`)).sort();

/** Stages a picked pair in the mock cache and points the picker at it. */
function stagePick(sqliteName: string, sqliteBytes: Uint8Array, manifestText: string | null, meta?: Record<string, string>) {
  const sqliteUri = `${h.CACHE}picked/${sqliteName}`;
  h.files.set(sqliteUri, sqliteBytes);
  if (meta) h.metas.set(sqliteUri, meta);
  const assets: Array<{ uri: string; name: string; size?: number }> = [
    { uri: sqliteUri, name: sqliteName, size: sqliteBytes.length },
  ];
  if (manifestText !== null) {
    const manifestUri = `${sqliteUri}.json`;
    h.files.set(manifestUri, new TextEncoder().encode(manifestText));
    assets.push({ uri: manifestUri, name: `${sqliteName}.json`, size: manifestText.length });
  }
  h.state.pickerResult = { canceled: false, assets };
  return sqliteUri;
}

/**
 * 0.1.86: stages the two-gesture pick — the first selection brings only
 * the .sqlite; the second picker (the manifest ask) gets `second`
 * (a staged manifest asset, another file, or a cancellation).
 */
function stagePickTwoGestures(
  sqliteName: string,
  sqliteBytes: Uint8Array,
  second: "manifest" | "other" | "cancelled",
  manifestText: string,
  meta?: Record<string, string>
) {
  const sqliteUri = stagePick(sqliteName, sqliteBytes, null, meta);
  if (second === "cancelled") {
    h.state.pickerResults = [h.state.pickerResult, { canceled: true, assets: [] }];
    return sqliteUri;
  }
  const secondName = second === "manifest" ? `${sqliteName}.json` : "notas.txt";
  const secondUri = `${h.CACHE}picked/${secondName}`;
  h.files.set(
    secondUri,
    new TextEncoder().encode(second === "manifest" ? manifestText : "hola")
  );
  h.state.pickerResults = [
    h.state.pickerResult,
    { canceled: false, assets: [{ uri: secondUri, name: secondName, size: manifestText.length }] },
  ];
  return sqliteUri;
}

// Estos casos hashean los bytes reales de la tienda (SHA-256 en JS sobre
// ~1 MB por pase, varias veces por caso): con la suite entera en paralelo
// el timeout por defecto de 5 s los mata por carga, no por aserción (en
// solitario tardan 2-5 s). Margen explícito y declarado, como los casos
// pesados de cpr.
const REAL_BYTES_TIMEOUT = { timeout: 180_000 };

describe.runIf(REAL_ZIPS_PRESENT)("packImporter · the door with real store bytes", () => {
  const STD = "salvora-emergencias-casa.sqlite";
  const E5 = "salvora-emergencias-casa-e5.sqlite";
  const ES = "nido-esencial.sqlite";
  // The zips load in beforeAll, never in this suite body: Vitest
  // executes the body at collection time even when runIf skips the
  // suite, and reading the files here is what failed CI with ENOENT on
  // machines without the store fixtures.
  let salvora: Map<string, Buffer>;
  let esencial: Map<string, Buffer>;
  let stdBytes: Buffer;
  let stdManifest: string;
  let stdMeta: Record<string, string>;
  const yes = async () => true;

  beforeAll(() => {
    salvora = zipEntries(SALVORA_ZIP);
    esencial = zipEntries(ESENCIAL_ZIP);
    stdBytes = salvora.get(STD)!;
    stdManifest = salvora.get(`${STD}.json`)!.toString("utf8");
    stdMeta = realMeta(stdBytes);
  });

  beforeEach(() => {
    h.files.clear();
    h.metas.clear();
    h.state.moves = 0;
    h.state.closePackCalls = [];
    h.state.pickerResult = null;
    h.state.pickerResults = [];
  });

  it("imports the SALVORA pack after confirmation: file promoted, origin recorded", REAL_BYTES_TIMEOUT, async () => {
    stagePick(STD, stdBytes, stdManifest, stdMeta);
    const out = await importPackFromFile(yes);
    expect(out.status).toBe("imported");
    if (out.status !== "imported") return;
    expect(out.item.origin).toBe("salvora");
    expect(out.item.name).toBe(stdMeta.name);
    expect(h.files.get(`${h.DOCS}corpus/${STD}`)).toEqual(stdBytes);
    expect(await listImportedPacks()).toMatchObject([{ filename: STD, origin: "salvora" }]);
  });

  it("without confirmation it cancels and copies nothing", REAL_BYTES_TIMEOUT, async () => {
    stagePick(STD, stdBytes, stdManifest, stdMeta);
    expect(await importPackFromFile(async () => false)).toEqual({ status: "cancelled" });
    expect(corpusFiles()).toEqual([]);
  });

  it("rejects a byte-changed pack (hash-mismatch) and copies nothing", REAL_BYTES_TIMEOUT, async () => {
    const tampered = Buffer.from(stdBytes);
    tampered[12345] ^= 0x01;
    stagePick(STD, tampered, stdManifest, stdMeta);
    expect(await importPackFromFile(yes)).toEqual({ status: "rejected", reason: "hash-mismatch" });
    expect(corpusFiles()).toEqual([]);
    expect(await listImportedPacks()).toEqual([]);
  });

  it("rejects the pack without its manifest (missing-manifest) and copies nothing — the second picker is cancelled too", REAL_BYTES_TIMEOUT, async () => {
    // 0.1.86: sin manifiesto en la primera selección, la puerta abre
    // el segundo selector; cancelado también, el rechazo queda.
    stagePickTwoGestures(STD, stdBytes, "cancelled", stdManifest, stdMeta);
    expect(await importPackFromFile(yes)).toEqual({ status: "rejected", reason: "missing-manifest" });
    expect(corpusFiles()).toEqual([]);
  });

  it("imports when the manifest arrives in the second picker (0.1.86)", REAL_BYTES_TIMEOUT, async () => {
    stagePickTwoGestures(STD, stdBytes, "manifest", stdManifest, stdMeta);
    const out = await importPackFromFile(yes);
    expect(out.status).toBe("imported");
    if (out.status !== "imported") return;
    expect(out.item.origin).toBe("salvora");
    expect(h.files.get(`${h.DOCS}corpus/${STD}`)).toEqual(stdBytes);
    expect(await listImportedPacks()).toMatchObject([{ filename: STD, origin: "salvora" }]);
  });

  it("a second pick with any other name is still missing-manifest (0.1.86)", REAL_BYTES_TIMEOUT, async () => {
    stagePickTwoGestures(STD, stdBytes, "other", stdManifest, stdMeta);
    expect(await importPackFromFile(yes)).toEqual({ status: "rejected", reason: "missing-manifest" });
    expect(corpusFiles()).toEqual([]);
  });

  it("rejects a pack whose meta is not a knowledge pack (not-a-pack)", REAL_BYTES_TIMEOUT, async () => {
    stagePick(STD, stdBytes, stdManifest, { format: "something-else" });
    expect(await importPackFromFile(yes)).toEqual({ status: "rejected", reason: "not-a-pack" });
    expect(corpusFiles()).toEqual([]);
  });

  it("rejects an unreadable database (damaged) once origin checks passed", REAL_BYTES_TIMEOUT, async () => {
    stagePick(STD, stdBytes, stdManifest); // no meta seeded → sqlite open fails
    expect(await importPackFromFile(yes)).toEqual({ status: "rejected", reason: "damaged" });
    expect(corpusFiles()).toEqual([]);
  });

  it("importing the same verified bytes twice is already-imported, not a second copy", REAL_BYTES_TIMEOUT, async () => {
    stagePick(STD, stdBytes, stdManifest, stdMeta);
    await importPackFromFile(yes);
    const movesAfterFirst = h.state.moves;
    stagePick(STD, stdBytes, stdManifest, stdMeta);
    expect((await importPackFromFile(yes)).status).toBe("already-imported");
    expect(h.state.moves).toBe(movesAfterFirst);
  });

  it("different verified bytes under the same name replace the old pack (updated edition)", REAL_BYTES_TIMEOUT, async () => {
    stagePick(STD, stdBytes, stdManifest, stdMeta);
    await importPackFromFile(yes);
    const e5Bytes = salvora.get(E5)!;
    const e5Manifest = salvora.get(`${E5}.json`)!.toString("utf8");
    // The e5 edition offered under the standard edition's file name.
    stagePick(STD, e5Bytes, e5Manifest, realMeta(e5Bytes));
    const out = await importPackFromFile(yes);
    expect(out.status).toBe("imported");
    expect(h.files.get(`${h.DOCS}corpus/${STD}`)).toEqual(e5Bytes);
    const items = await listImportedPacks();
    expect(items).toHaveLength(1);
    expect(items[0].sha256).toBe(createHash("sha256").update(e5Bytes).digest("hex"));
  });

  it("imports NIDO's Esencial with origin nido; it presents as its catalog item, not in the added list", REAL_BYTES_TIMEOUT, async () => {
    const esBytes = esencial.get(ES)!;
    stagePick(ES, esBytes, esencial.get(`${ES}.json`)!.toString("utf8"), realMeta(esBytes));
    const out = await importPackFromFile(yes);
    expect(out.status).toBe("imported");
    if (out.status !== "imported") return;
    expect(out.item.origin).toBe("nido");
    expect(h.files.get(`${h.DOCS}corpus/${ES}`)).toEqual(esBytes);
    expect(await listImportedPacks()).toEqual([]);
    // …but the door remembers it verified it: offering it again is already-imported.
    stagePick(ES, esBytes, esencial.get(`${ES}.json`)!.toString("utf8"), realMeta(esBytes));
    expect((await importPackFromFile(yes)).status).toBe("already-imported");
  });

  it("remove deletes the file, drops the record, and re-adding works", REAL_BYTES_TIMEOUT, async () => {
    stagePick(STD, stdBytes, stdManifest, stdMeta);
    await importPackFromFile(yes);
    await removeImportedPack(STD);
    expect(h.files.has(`${h.DOCS}corpus/${STD}`)).toBe(false);
    expect(await listImportedPacks()).toEqual([]);
    expect(h.state.closePackCalls).toContain("local-salvora-emergencias-casa");
    stagePick(STD, stdBytes, stdManifest, stdMeta);
    expect((await importPackFromFile(yes)).status).toBe("imported");
  });

  it("a cancelled picker is a cancellation, not an error", REAL_BYTES_TIMEOUT, async () => {
    h.state.pickerResult = { canceled: true, assets: [] };
    expect(await importPackFromFile(yes)).toEqual({ status: "cancelled" });
  });

  it("a pick with no .sqlite at all is not-a-pack", REAL_BYTES_TIMEOUT, async () => {
    h.state.pickerResult = {
      canceled: false,
      assets: [{ uri: `${h.CACHE}notes.txt`, name: "notes.txt", size: 4 }],
    };
    h.files.set(`${h.CACHE}notes.txt`, new TextEncoder().encode("hola"));
    expect(await importPackFromFile(yes)).toEqual({ status: "rejected", reason: "not-a-pack" });
    expect(corpusFiles()).toEqual([]);
  });
});

// Verificación de la casa del PR #487: un paquete IMPORTADO A MANO no es
// un activo del catálogo, así que la reconciliación por activo no lo
// recorría. Si la app moría entre apartar la edición vieja
// (`<pack>.previous`) y colocar la nueva, al arrancar el pack
// desaparecía. Ahora el barrido de la carpeta de paquetes lo devuelve.
// Sin bytes reales de la tienda: el registro y el fichero se siembran.
describe("packImporter · un cierre a mitad de promover un pack importado", () => {
  const NAME = "mi-pack.sqlite";
  const bytes = new TextEncoder().encode("bytes del pack importado, edición vieja");
  const sha = createHash("sha256").update(bytes).digest("hex");
  const seed = (where: "dest" | "aside") => {
    h.files.clear();
    h.metas.clear();
    const registry = {
      version: 1,
      packs: { [NAME]: { origin: "salvora", sha256: sha, sizeBytes: bytes.length, name: "Mi pack", importedAt: "2026-12-01T00:00:00.000Z" } },
    };
    h.files.set(`${h.DOCS}corpus/imported-packs.json`, new TextEncoder().encode(JSON.stringify(registry)));
    h.files.set(`${h.DOCS}corpus/${NAME}${where === "aside" ? ".previous" : ""}`, bytes);
    resetInstallReconcileForTests();
  };

  it("al arrancar, la edición vieja vuelve a su sitio y el pack sigue listado y verificado", async () => {
    seed("aside");
    const items = await listImportedPacks();
    expect(items.map((i) => i.filename)).toEqual([NAME]);
    expect(h.files.get(`${h.DOCS}corpus/${NAME}`)).toEqual(bytes);
    expect(h.files.has(`${h.DOCS}corpus/${NAME}.previous`)).toBe(false);
    resetInstallReconcileForTests();
    expect([...(await verifiedImportedPacks()).keys()]).toEqual(["local-mi-pack"]);
  });

  it("también por la vía que no lista: verifiedImportedPacks reconcilia antes de mirar el disco", async () => {
    seed("aside");
    expect([...(await verifiedImportedPacks()).keys()]).toEqual(["local-mi-pack"]);
    expect(h.files.get(`${h.DOCS}corpus/${NAME}`)).toEqual(bytes);
  });

  it("sin cierre a medias no se toca nada", async () => {
    seed("dest");
    expect((await listImportedPacks()).map((i) => i.filename)).toEqual([NAME]);
    expect(h.files.get(`${h.DOCS}corpus/${NAME}`)).toEqual(bytes);
  });
});

describe("auditoría 2026-12-15 (MS3): las copias del selector no se quedan en la caché", () => {
  it("un archivo que no es un pack se rechaza y su copia se borra", async () => {
    const copy = `${h.CACHE}DocumentPicker/x1/foto.jpg`;
    h.files.set(copy, new Uint8Array([1, 2, 3]));
    h.state.pickerResults = [];
    h.state.pickerResult = { canceled: false, assets: [{ uri: copy, name: "foto.jpg", size: 3 }] };
    const out = await importPackFromFile(async () => true);
    expect(out).toEqual({ status: "rejected", reason: "not-a-pack" });
    expect(h.files.has(copy)).toBe(false);
  });

  it("un pack sin manifiesto se rechaza y se borran las copias de los dos selectores", async () => {
    const pack = `${h.CACHE}DocumentPicker/x2/guia.sqlite`;
    const other = `${h.CACHE}DocumentPicker/x3/otra.json`;
    h.files.set(pack, new Uint8Array([1, 2, 3]));
    h.files.set(other, new Uint8Array([4]));
    h.state.pickerResults = [
      { canceled: false, assets: [{ uri: pack, name: "guia.sqlite", size: 3 }] },
      { canceled: false, assets: [{ uri: other, name: "otra.json", size: 1 }] },
    ];
    const out = await importPackFromFile(async () => true);
    expect(out).toEqual({ status: "rejected", reason: "missing-manifest" });
    expect(h.files.has(pack)).toBe(false);
    expect(h.files.has(other)).toBe(false);
  });
});

describe("packFileUri (D-17)", () => {
  it("un nombre ordinario conserva la URI de siempre, byte a byte", () => {
    expect(packFileUri("salvora-emergencias-casa.sqlite")).toBe(
      "file:///docs/corpus/salvora-emergencias-casa.sqlite"
    );
    expect(packFileUri("nido-esencial.sqlite")).toBe("file:///docs/corpus/nido-esencial.sqlite");
  });

  it("los caracteres que Uri.parse cortaría o decodificaría van codificados", () => {
    expect(packFileUri("pack #1.sqlite")).toBe("file:///docs/corpus/pack%20%231.sqlite");
    expect(packFileUri("pack?.sqlite")).toBe("file:///docs/corpus/pack%3F.sqlite");
    expect(packFileUri("pack%20falso.sqlite")).toBe("file:///docs/corpus/pack%2520falso.sqlite");
    expect(packFileUri("guía #2?.sqlite")).toBe(
      `file:///docs/corpus/${encodeURIComponent("guía #2?.sqlite")}`
    );
    // Y la URI codificada, decodificada, nombra exactamente el fichero.
    const uri = packFileUri("pack #1.sqlite");
    expect(decodeURIComponent(uri.slice("file:///docs/corpus/".length))).toBe("pack #1.sqlite");
  });
});
