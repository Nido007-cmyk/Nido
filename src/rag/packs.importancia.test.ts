/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * EcuRed tiene 280.299 introducciones, y decenas llevan el nombre de alguien
 * famoso. El tema es el artículo que los demás nombran (importance.ts), y lo que
 * la enciclopedia no puede saber («mi número», «anoche») no enseña fuentes.
 */
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { dropUnrelated } from "./aboutness";
import { MULTILINGUAL_E5_SMALL_PROFILE, MULTILINGUAL_E5_SMALL_SHA256 } from "./embeddingProfile";
import { countMentions, rankByImportance, withoutAsking } from "./importance";
import { buildLexicalQuery, fuseRetrievalResults } from "./pure";

const W = vi.hoisted(() => ({ db: null as unknown as DatabaseSync, asset: null as unknown as { id: string; filename: string; sizeBytes: number; sha256: string }, hits: [] as Array<[number, number]> }));
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: async (uri: string) =>
    uri.endsWith("nido-install-state.json") ? { exists: true, size: 1, modificationTime: 1 } : uri.endsWith(W.asset.filename) ? { exists: true, size: W.asset.sizeBytes, modificationTime: 4242 } : { exists: false },
  readAsStringAsync: async () =>
    JSON.stringify({ version: 1, records: { [W.asset.id]: { assetId: W.asset.id, status: "installed", sizeBytes: W.asset.sizeBytes, sha256: W.asset.sha256, mtimeMs: 4242000, updatedAt: 1 } } }),
  readDirectoryAsync: async () => [],
  deleteAsync: async () => {},
}));
const sql = () => ({
  getAllAsync: async (s: string, p: never[] = []) => W.db.prepare(s).all(...p),
  getFirstAsync: async (s: string, p: never[] = []) => W.db.prepare(s).get(...p) ?? null,
  closeAsync: async () => {},
});
vi.mock("expo-sqlite", () => ({ openDatabaseAsync: async () => sql() }));
vi.mock("./vectorIndex", () => ({
  releaseAllIndexes: () => {},
  packIndexIfReady: async () => "file:///docs/x.nvi",
  searchPackIndex: async (_u: string, _q: Float32Array, floor: number, n: number) => {
    const ok = W.hits.filter(([, s]) => s >= floor).slice(0, n);
    return { ids: ok.map(([i]) => i), scores: ok.map(([, s]) => s), gatedCount: ok.length, gatedMin: ok.at(-1)?.[1] ?? null };
  },
}));

const ARTICLES: Array<[string, string]> = [
  ["José Martí", "Político y escritor cubano, organizador de la guerra necesaria."],
  ["Escuela Primaria José Martí", "Centro escolar del municipio, con busto y jardín."],
  ["La Edad de Oro", "Revista para niños que escribió José Martí en 1889."],
  ["Partido Revolucionario Cubano", "Lo fundó José Martí en 1892."],
  ["Dos Ríos", "Allí cayó en combate José Martí en 1895."],
  ["Ismaelillo", "Libro de versos de José Martí."],
  ["Teléfono celular", "Aparato con un número para llamar."],
];

beforeEach(async () => {
  W.db = new DatabaseSync(":memory:");
  W.db.exec(`CREATE TABLE meta(key, value); CREATE TABLE chunks(id INTEGER PRIMARY KEY, title, body, source, scale, vec);
    CREATE VIRTUAL TABLE chunks_fts USING fts5(title, body, content='chunks', content_rowid='id', tokenize='unicode61 remove_diacritics 2');`);
  for (const [k, v] of Object.entries({ format: "nido-knowledge-pack", dims: "2", embeddingModelSha256: MULTILINGUAL_E5_SMALL_SHA256 })) W.db.prepare("INSERT INTO meta VALUES (?, ?)").run(k, v);
  // La escuela se parece un poco más a la pregunta que el propio Martí.
  W.hits = [[2, 0.87], [1, 0.86], [7, 0.85]];
  const vec = (cos: number) => new Uint8Array(new Int8Array([Math.round(cos * 127), Math.round(Math.sqrt(1 - cos * cos) * 127)]).buffer);
  ARTICLES.forEach(([t, b], i) => W.db.prepare("INSERT INTO chunks(title, body, scale, vec) VALUES (?, ?, 1, ?)").run(t, b, vec(W.hits.find(([id]) => id === i + 1)?.[1] ?? 0.5)));
  W.db.exec("INSERT INTO chunks_fts(chunks_fts) VALUES ('rebuild')");
  const { CORPUS_CATALOG } = await import("../models/manifest");
  W.asset = CORPUS_CATALOG.find((c) => c.id === "ecured-cuba-e5")! as typeof W.asset;
  await (await import("./packs")).closeAllPacks();
});

async function ask(q: string): Promise<string[]> {
  const { searchPacks } = await import("./packs");
  const r = await searchPacks(q, Float32Array.from([1, 0]), 8, { profile: MULTILINGUAL_E5_SMALL_PROFILE, modelSha256: MULTILINGUAL_E5_SMALL_SHA256 });
  return dropUnrelated(q, fuseRetrievalResults(r.lexical, r.semantic, 4, undefined, MULTILINGUAL_E5_SMALL_PROFILE.minSimilarity), "es").map((c) => c.title);
}

describe("el tema de la pregunta en una enciclopedia grande", () => {
  it("gana el artículo que los demás nombran, aunque otro se parezca un poco más", async () => {
    expect((await ask("quién fue el apóstol de la independencia de Cuba"))[0]).toBe("José Martí");
  });
  it("lo que es de la persona o de hoy no enseña artículos", async () => {
    for (const q of ["cuál es mi número de cédula", "quién me llamó ayer por la noche"]) expect(await ask(q), q).toEqual([]);
  });
  it("lo que se enseña sigue siendo el parecido de verdad, no el puesto", async () => {
    const { searchPacks } = await import("./packs");
    const r = await searchPacks("el apóstol de la independencia", Float32Array.from([1, 0]), 8, { profile: MULTILINGUAL_E5_SMALL_PROFILE, modelSha256: MULTILINGUAL_E5_SMALL_SHA256 });
    const top = fuseRetrievalResults(r.lexical, r.semantic, 4, undefined, 0.8).find((c) => c.title === "José Martí")!;
    expect(top.rawScore).toBeLessThanOrEqual(1);
    expect(top.rawScore).toBe(r.semantic.find((c) => c.title === "José Martí")!.score);
  });
  it("cuenta el nombre sin el paréntesis, una vez por título, y aguanta títulos raros", async () => {
    const known = new Map<string, number>();
    const all = [{ id: 1, title: "José Martí (desambiguación)", body: "", similarity: 0.9 }, { id: 2, title: "¿?", body: "", similarity: 0.9 }, { id: 3, title: 'El "Yate"', body: "", similarity: 0.9 }];
    expect((await rankByImportance(sql() as never, all, [], { coverage: 0, mentions: 0.02 }, known))[0].id).toBe(1);
    expect(known.get("josé martí")).toBe(4);
    W.db.exec("DROP TABLE chunks_fts");
    expect(await countMentions(sql() as never, "josé martí", known)).toBe(4);
  });
});

describe("«háblame de…» no es el tema", () => {
  it.each([["háblame de Baracoa", "baracoa"], ["¿Qué sabes del danzón?", "danzon"], ["cuéntame algo sobre Hatuey", "hatuey"], ["me fale sobre Havana", "havana"], ["o que você sabe do danzón", "danzon"]])("%s", (q, topic) => {
    expect(buildLexicalQuery(withoutAsking(q))!.terms.map((t) => t.forms[0])).toEqual([topic]);
  });
  it("un cuento sigue siendo un cuento", () => {
    expect(withoutAsking("cuéntame un cuento")).toBe("cuéntame un cuento");
  });
});
