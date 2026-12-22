/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La siembra contra la base de verdad (db.ts sobre node:sqlite): un teléfono
 * nuevo queda listo sin calcular ningún vector, y uno que viene de una versión
 * anterior cambia los suyos, que estaban mal en 373 de los 858 textos.
 */
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
const fx = vi.hoisted(() => ({ dir: "", activeEmbedding: null as string | null, packs: new Set<string>(), noVectors: false }));

vi.mock("expo-sqlite", () => ({ deleteDatabaseAsync: async () => {} }));
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  get cacheDirectory() {
    return `${fx.dir}/`;
  },
  getInfoAsync: async (p: string) => ({ exists: [...fx.packs].some((f) => p.endsWith(f)) }),
  readAsStringAsync: async (p: string) => readFileSync(join("assets/packs", p.split("/").pop()!), "utf8"),
  moveAsync: async () => {},
  deleteAsync: async (p: string) => rmSync(p, { force: true }),
}));
vi.mock("expo-file-system", () => ({
  File: class {
    constructor(private uri: string) {}
    bytes = async () => new Uint8Array(readFileSync(this.uri));
  },
}));
vi.mock("bundled-assets", () => ({
  copyBundledAssetToFile: async (asset: string, dest: string) => {
    if (fx.noVectors) throw new Error("no está en el APK");
    copyFileSync(join("assets/corpus", asset), dest);
  },
}));
vi.mock("../models/settings", () => ({ getActiveModelId: async (kind: string) => (kind === "embedding" ? fx.activeEmbedding : null) }));
vi.mock("../privacy/keyManager", async () => (await import("../security/secureDbTestHarness")).fakeKeyManagerModule());

import { setSecureDbTestDriver } from "../security/secureDatabase";
import { makeNodeSqliteHandle } from "../security/secureDbTestHarness";
import { countChunkVectors, createCustomCollection, getDb, getMetaValue, insertChunk, resetDatabase, resetEmbeddingsForModel, SHIPPED_VECTORS_KEY } from "./db";
import { onSeedProgress, seedKnowledgeBaseIfEmpty } from "./seedCorpus";
import { SHIPPED_VECTORS_ID } from "./shippedVectors";

const E5 = "802c868f57ccddd2e0c80645c3db1cb96a1aa50986a057cbaee2526f6e474cde";
const BGE = "ec38e8da142596baa913124ae50550de284b6916bf59577ef2f0cb9660c2f514";
const BASE = 863;
let dbPath = "";

const raw = (sql: string, ...args: (string | number)[]) => {
  const d = new DatabaseSync(dbPath);
  try {
    return d.prepare(sql).all(...args) as Record<string, unknown>[];
  } finally {
    d.close();
  }
};
const shipped = (name: string, at: number) => readFileSync(`assets/corpus/vectors/${name}.i8`).subarray(at * 384, (at + 1) * 384);
const vectorOf = (id: string) => Buffer.from(raw("SELECT embedding FROM chunk_embeddings WHERE chunk_id = ?", id)[0]?.embedding as Uint8Array);

beforeEach(async () => {
  await resetDatabase();
  Object.assign(fx, { dir: mkdtempSync(join(tmpdir(), "siembra-")), activeEmbedding: "multilingual-e5-small-q8", packs: new Set(), noVectors: false });
  dbPath = join(fx.dir, "k.db");
  copyFileSync("src/rag/__fixtures__/knowledge.v1.db", dbPath);
  setSecureDbTestDriver({
    dbDir: () => "file:///docs/SQLite/",
    openDb: async () => makeNodeSqliteHandle(dbPath, { transactional: true }),
    exists: async (p: string) => !p.endsWith(".migtmp") && !p.endsWith(".sqlcipher"),
    remove: async () => {},
    rename: async () => {},
    writeFile: async () => {},
  });
  // La base de partida, sin los textos de ejemplo de la muestra.
  await getDb();
  const d = new DatabaseSync(dbPath);
  d.exec("DELETE FROM chunk_embeddings; DELETE FROM chunks_fts; DELETE FROM chunks;");
  d.close();
});
afterEach(() => {
  setSecureDbTestDriver(null);
  rmSync(fx.dir, { recursive: true, force: true });
});

describe("la siembra, con los vectores que trae la app", () => {
  it("un teléfono nuevo: los 863 textos con su vector, buscables, y la segunda vez no hace nada", async () => {
    const seen: number[] = [];
    const off = onSeedProgress((p) => seen.push(p.done));
    await seedKnowledgeBaseIfEmpty();
    off();
    expect(await countChunkVectors()).toEqual({ chunks: BASE, withVector: BASE });
    expect(raw("SELECT count(*) n FROM chunks_fts")[0].n).toBe(BASE);
    expect(raw("SELECT count(*) n FROM chunks_fts WHERE chunks_fts MATCH 'tenochtitlan'")[0].n).toBeGreaterThan(0);
    expect(vectorOf("app-moe-ram").equals(shipped("base.e5", 0))).toBe(true);
    expect(seen.at(-1)).toBe(BASE);
    expect(await getMetaValue(SHIPPED_VECTORS_KEY)).toBe(`${E5}:${SHIPPED_VECTORS_ID}`);
    seen.length = 0;
    const again = onSeedProgress((p) => seen.push(p.done));
    await seedKnowledgeBaseIfEmpty();
    again();
    expect(seen).toEqual([]);
  });

  it("al descargar un conjunto después, sus textos entran también con vector", async () => {
    await seedKnowledgeBaseIfEmpty();
    fx.packs.add("corpus-standard.json");
    await seedKnowledgeBaseIfEmpty();
    expect(await countChunkVectors()).toEqual({ chunks: BASE + 1000, withVector: BASE + 1000 });
    const first = raw("SELECT chunk_id FROM chunks WHERE chunk_id LIKE 'wiki-corpus-standard-%' ORDER BY rowid LIMIT 1")[0].chunk_id as string;
    expect(vectorOf(first).equals(shipped("corpus-standard.e5", 0))).toBe(true);
  });

  it("al cambiar de modelo de búsqueda, los del otro modelo", async () => {
    await seedKnowledgeBaseIfEmpty();
    await resetEmbeddingsForModel(BGE);
    expect((await countChunkVectors()).withVector).toBe(0);
    await seedKnowledgeBaseIfEmpty();
    expect((await countChunkVectors()).withVector).toBe(BASE);
    expect(vectorOf("app-moe-ram").equals(shipped("base.bge", 0))).toBe(true);
  });

  it("viniendo de una versión anterior: los vectores malos se cambian y lo de la persona no se toca", async () => {
    await seedKnowledgeBaseIfEmpty();
    // Como quedaba antes: el vector de un texto largo era el del anterior, en float32.
    const d = new DatabaseSync(dbPath);
    d.prepare("UPDATE chunk_embeddings SET embedding = ? WHERE chunk_id != 'app-moe-ram'").run(new Uint8Array(384 * 4).fill(7));
    d.prepare("DELETE FROM meta WHERE key = ?").run(SHIPPED_VECTORS_KEY);
    d.prepare("UPDATE chunks SET body = body || ' (otra edición)' WHERE chunk_id = 'app-mmap-streaming'").run();
    d.close();
    await createCustomCollection({ id: "c1", name: "Mis papeles", sourceFilename: "contrato.pdf", docCount: 1, chunkCount: 1, sizeBytes: 5 });
    await insertChunk({ chunkId: "mio", docId: "mio", title: "Contrato", body: "texto", collectionId: "c1" }, new Float32Array(384).fill(0.5), { modelSha256: E5 });
    const mine = vectorOf("mio");
    await seedKnowledgeBaseIfEmpty();
    const long = raw("SELECT chunk_id, rowid - (SELECT min(rowid) FROM chunks) AS at FROM chunks WHERE title = 'México' LIMIT 1")[0];
    expect(vectorOf(long.chunk_id as string).equals(shipped("base.e5", long.at as number))).toBe(true);
    expect(raw("SELECT count(*) n FROM chunk_embeddings WHERE length(embedding) = 384")[0].n).toBe(BASE - 1);
    // Un texto que no es el que se calculó se queda sin vector: lo pondrá reembed.
    expect(raw("SELECT 1 FROM chunk_embeddings WHERE chunk_id = 'app-mmap-streaming'")).toEqual([]);
    expect(vectorOf("mio").equals(mine)).toBe(true);
  });

  it("sin los archivos de vectores: los textos entran igual, sin vector", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fx.noVectors = true;
    await seedKnowledgeBaseIfEmpty();
    warn.mockRestore();
    expect(await countChunkVectors()).toEqual({ chunks: BASE, withVector: 0 });
    expect(raw("SELECT count(*) n FROM chunks_fts")[0].n).toBe(BASE);
  });
});
