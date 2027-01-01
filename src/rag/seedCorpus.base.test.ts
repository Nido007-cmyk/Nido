/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La siembra contra la base de verdad (db.ts sobre node:sqlite) y con la
 * enciclopedia de verdad: un teléfono nuevo queda listo sin calcular ningún
 * vector, y uno que viene de una versión anterior pierde los 858 artículos de
 * antes y los conjuntos al azar, sin que se toque nada de la persona.
 */
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import index from "../../assets/essentials/vectors/index.json";

(globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
const fx = vi.hoisted(() => ({ dir: "", activeEmbedding: null as string | null, missing: "" as string, lang: "es", cutAfter: 0 }));

vi.mock("expo-sqlite", () => ({ deleteDatabaseAsync: async () => {} }));
vi.mock("expo-file-system/legacy", () => ({
  get documentDirectory() {
    return `${fx.dir}/docs-`;
  },
  get cacheDirectory() {
    return `${fx.dir}/`;
  },
  getInfoAsync: async (p: string) => ({ exists: existsSync(p) }),
  moveAsync: async () => {},
  deleteAsync: async (p: string) => rmSync(p, { force: true }),
}));
vi.mock("expo-file-system", () => ({
  File: class {
    constructor(private uri: string) {}
    bytes = async () => new Uint8Array(readFileSync(this.uri));
    text = async () => readFileSync(this.uri, "utf8");
  },
}));
vi.mock("bundled-assets", () => ({
  copyBundledAssetToFile: async (asset: string, dest: string) => {
    if (fx.missing && asset.endsWith(fx.missing)) throw new Error("no está en el APK");
    copyFileSync(join("assets", asset), dest);
  },
}));
vi.mock("../models/settings", () => ({ getActiveModelId: async (kind: string) => (kind === "embedding" ? fx.activeEmbedding : null) }));
vi.mock("../privacy/keyManager", async () => (await import("../security/secureDbTestHarness")).fakeKeyManagerModule());
vi.mock("../i18n", () => ({
  default: {
    get language() {
      return fx.lang;
    },
  },
}));

import { setSecureDbTestDriver } from "../security/secureDatabase";
import { makeNodeSqliteHandle } from "../security/secureDbTestHarness";
import { countChunkVectors, createCustomCollection, ESSENTIALS_KEY, getDb, getMetaValue, insertChunk, resetDatabase, resetEmbeddingsForModel } from "./db";
import { ensureEssentials, onSeedProgress, seedKnowledgeBaseIfEmpty } from "./seedCorpus";

const E5 = "802c868f57ccddd2e0c80645c3db1cb96a1aa50986a057cbaee2526f6e474cde";
const BGE = "ec38e8da142596baa913124ae50550de284b6916bf59577ef2f0cb9660c2f514";
const { es: ES, en: EN } = index.counts;
let dbPath = "";

const onDb = <T,>(run: (d: DatabaseSync) => T): T => {
  const d = new DatabaseSync(dbPath);
  try {
    return run(d);
  } finally {
    d.close();
  }
};
const raw = (sql: string, ...args: (string | number)[]) => onDb((d) => d.prepare(sql).all(...args) as Record<string, unknown>[]);
const count = (where: string) => raw(`SELECT count(*) n FROM chunks WHERE ${where}`)[0].n;
const entry = (lang: string, title: string) => {
  const all = JSON.parse(readFileSync(`assets/essentials/${lang}.json`, "utf8")) as Array<{ q: string; t: string }>;
  const at = all.findIndex((e) => e.t === title);
  return { id: `wiki-${lang}-${all[at].q}`, at };
};
const shipped = (name: string, at: number) => readFileSync(`assets/essentials/vectors/${name}.i8`).subarray(at * 384, (at + 1) * 384);
const vectorOf = (id: string) => Buffer.from((raw("SELECT embedding FROM chunk_embeddings WHERE chunk_id = ?", id)[0]?.embedding as Uint8Array) ?? new Uint8Array());

beforeEach(async () => {
  await resetDatabase();
  Object.assign(fx, { dir: mkdtempSync(join(tmpdir(), "siembra-")), activeEmbedding: "multilingual-e5-small-q8", missing: "", lang: "es" });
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
  onDb((d) => d.exec("DELETE FROM chunk_embeddings; DELETE FROM chunks_fts; DELETE FROM chunks;"));
});
afterEach(() => {
  setSecureDbTestDriver(null);
  rmSync(fx.dir, { recursive: true, force: true });
});

// Siembra miles de textos de verdad: aquí tarda uno o dos segundos, pero una máquina
// cargada de la CI pasó de los 5 de fábrica (2026-12-31, main en rojo sin fallo).
describe("la siembra de la enciclopedia", { timeout: 30_000 }, () => {
  it("un teléfono nuevo: los textos de su idioma con su vector, buscables también por sus otros nombres; la segunda vez no hace nada", async () => {
    const seen: number[] = [];
    const off = onSeedProgress((p) => seen.push(p.done));
    await seedKnowledgeBaseIfEmpty();
    off();
    expect(await countChunkVectors()).toEqual({ chunks: ES, withVector: ES });
    expect(raw("SELECT count(*) n FROM chunks_fts")[0].n).toBe(ES);
    const infarto = entry("es", "Infarto agudo de miocardio");
    // «ataque al corazón» solo está en los otros nombres del artículo.
    expect(raw("SELECT chunk_id FROM chunks_fts WHERE chunks_fts MATCH 'title : (ataque AND corazon)'").map((r) => r.chunk_id)).toContain(infarto.id);
    expect(raw("SELECT title FROM chunks WHERE chunk_id = ?", infarto.id)[0].title).toBe("Infarto agudo de miocardio");
    expect(vectorOf(infarto.id).equals(shipped("es.e5", infarto.at))).toBe(true);
    expect(seen.at(-1)).toBe(ES);
    expect(await getMetaValue(`${ESSENTIALS_KEY}es`)).toBe(`${index.id}:${E5}`);

    seen.length = 0;
    const again = onSeedProgress((p) => seen.push(p.done));
    await seedKnowledgeBaseIfEmpty();
    again();
    expect(seen).toEqual([]);
  });

  it("al preguntar en otro idioma entra también el suyo, y se queda", async () => {
    await seedKnowledgeBaseIfEmpty();
    await ensureEssentials("es");
    expect(count("chunk_id LIKE 'wiki-en-%'")).toBe(0);
    await ensureEssentials("en");
    expect(count("chunk_id LIKE 'wiki-en-%'")).toBe(EN);
    fx.lang = "pt";
    await seedKnowledgeBaseIfEmpty();
    expect(count("chunk_id LIKE 'wiki-en-%'")).toBe(EN);
    expect(count("chunk_id LIKE 'wiki-pt-%'")).toBe(index.counts.pt);
  });

  it("al cambiar de modelo de búsqueda, los vectores del otro: el inglés solo sabe inglés", async () => {
    fx.lang = "en";
    await seedKnowledgeBaseIfEmpty();
    await ensureEssentials("es");
    await resetEmbeddingsForModel(BGE);
    expect((await countChunkVectors()).withVector).toBe(0);
    await seedKnowledgeBaseIfEmpty();
    expect(await countChunkVectors()).toEqual({ chunks: ES + EN, withVector: EN });
    const dog = entry("en", "Dog");
    expect(vectorOf(dog.id).equals(shipped("en.bge", dog.at))).toBe(true);
  });

  it("viniendo de una versión anterior: fuera los artículos de antes y los conjuntos al azar; lo de la persona, intacto", async () => {
    const old = ["wiki-min-0", "wiki-min-857", "app-moe-ram", "wiki-corpus-standard-12", "wiki-corpus-full-3999"];
    for (const id of old) await insertChunk({ chunkId: id, docId: id, title: id, body: "texto de antes" }, new Float32Array(384).fill(0.2), { modelSha256: E5 });
    await createCustomCollection({ id: "c1", name: "Mis papeles", sourceFilename: "contrato.pdf", docCount: 1, chunkCount: 1, sizeBytes: 5 });
    // Un documento propio cuyo id empieza igual no es de la enciclopedia.
    for (const id of ["mio", "wiki-min-mio"]) await insertChunk({ chunkId: id, docId: id, title: "Contrato", body: "texto mío", collectionId: "c1" }, new Float32Array(384).fill(0.5), { modelSha256: E5 });
    const mine = vectorOf("mio");
    const files = ["docs-corpus/corpus-standard.json", "docs-corpus/corpus-full.json"].map((f) => join(fx.dir, f));
    const { mkdirSync } = await import("node:fs");
    mkdirSync(join(fx.dir, "docs-corpus"));
    files.forEach((f) => writeFileSync(f, "[]"));

    await seedKnowledgeBaseIfEmpty();
    for (const id of old) expect(count(`chunk_id = '${id}'`), id).toBe(0);
    expect(raw(`SELECT count(*) n FROM chunks_fts WHERE chunks_fts MATCH '"texto de antes"'`)[0].n).toBe(0);
    expect(count("collection_id = 'c1'")).toBe(2);
    expect(vectorOf("mio").equals(mine)).toBe(true);
    expect(files.map((f) => existsSync(f))).toEqual([false, false]);
    expect(count("collection_id IS NULL")).toBe(ES);
  });

  it("una siembra cortada a la mitad sigue donde se quedó, sin repetir", async () => {
    await seedKnowledgeBaseIfEmpty();
    onDb((d) => {
      d.exec("CREATE TEMP TABLE fuera AS SELECT chunk_id FROM chunks ORDER BY rowid LIMIT 700");
      for (const t of ["chunk_embeddings", "chunks_fts", "chunks"]) d.exec(`DELETE FROM ${t} WHERE chunk_id IN (SELECT chunk_id FROM fuera)`);
      d.prepare("UPDATE meta SET value = ? WHERE key = ?").run(`~${index.id}`, `${ESSENTIALS_KEY}es`);
    });
    const seen: Array<{ done: number; total: number }> = [];
    const off = onSeedProgress((p) => seen.push({ done: p.done, total: p.total }));
    await seedKnowledgeBaseIfEmpty();
    off();
    expect(seen.at(-1)).toEqual({ done: 700, total: 700 });
    expect(await countChunkVectors()).toEqual({ chunks: ES, withVector: ES });
    expect(raw("SELECT count(*) n FROM chunks_fts")[0].n).toBe(ES);
  });

  it("con otra edición de los textos, los de antes se van", async () => {
    await seedKnowledgeBaseIfEmpty();
    onDb((d) => {
      d.prepare("UPDATE meta SET value = ? WHERE key = ?").run(`aaaaaaaaaaaa:${E5}`, `${ESSENTIALS_KEY}es`);
      d.exec("UPDATE chunks SET body = 'de la edición de antes'");
    });
    await seedKnowledgeBaseIfEmpty();
    expect(count("body = 'de la edición de antes'")).toBe(0);
    expect(count("1")).toBe(ES);
  });

  it("sin los vectores, los textos entran igual; sin los textos, se intenta otra vez en el próximo arranque", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fx.missing = ".json";
    await seedKnowledgeBaseIfEmpty();
    expect(count("1")).toBe(0);
    expect(await getMetaValue(`${ESSENTIALS_KEY}es`)).toBeNull();
    fx.missing = ".i8";
    await seedKnowledgeBaseIfEmpty();
    expect(await countChunkVectors()).toEqual({ chunks: ES, withVector: 0 });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
