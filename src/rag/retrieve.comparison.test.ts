/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
// Si la búsqueda de cada lado por su nombre falla, la comparación se contesta
// con la búsqueda de siempre, y el fallo queda en el registro.
import { afterEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({ lookup: (async () => null) as (name: string) => Promise<unknown>, asked: [] as string[] }));
const row = (id: string, title: string, body: string) => ({ chunk_id: id, doc_id: id, title, names: title, body, collection_id: null, collection_name: null, rank: -5 });

vi.mock("./db", () => ({
  getDb: async () => ({
    getAllAsync: async (sql: string) => (sql.includes("chunks_fts") ? [row("wiki-es-Q1", "Júpiter", "Júpiter es un planeta más grande que Saturno.")] : []),
    getFirstAsync: async () => null,
    runAsync: async () => {},
    execAsync: async () => {},
  }),
}));
vi.mock("./embed", () => ({ embeddingEngine: { embedQueryTagged: async () => { throw new Error("native embedding unavailable"); } } }));
vi.mock("./packs", () => ({ searchPacks: async () => ({ lexical: [], semantic: [] }) }));
vi.mock("./seedCorpus", () => ({ ensureEssentials: async () => {} }));
vi.mock("../i18n", () => ({ default: { language: "es" } }));
vi.mock("./essentialsLookup", () => ({ defineDeps: {} }));
vi.mock("../agent/instant/define", () => ({ topicNamed: (name: string) => (world.asked.push(name), world.lookup(name)) }));

import { retrieve } from "./retrieve";

const QUERY = "¿Qué planeta es más grande, Júpiter o Saturno?";
afterEach(() => vi.restoreAllMocks());

describe("comparar cuando falla la búsqueda por nombre", () => {
  it("avisa y contesta con lo de siempre", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    world.lookup = async () => Promise.reject(new Error("disk I/O error"));
    const out = await retrieve(QUERY);
    expect(world.asked).toEqual(["Júpiter", "Saturno"]);
    expect(out.map((c) => c.chunkId)).toEqual(["wiki-es-Q1"]);
    expect(warn).toHaveBeenCalledWith("[retrieve] comparación:", "disk I/O error");
  });

  it("y si no falla, salen los dos", async () => {
    world.lookup = async (name) => ({ id: name === "Júpiter" ? "wiki-es-Q1" : "wiki-es-Q2", title: name, body: `${name} es un planeta.` });
    expect((await retrieve(QUERY)).map((c) => c.chunkId)).toEqual(["wiki-es-Q1", "wiki-es-Q2"]);
  });
});
