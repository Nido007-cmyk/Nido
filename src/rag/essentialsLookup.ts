/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Lo que define.ts necesita de la base: buscar un tema por su nombre. */
import { getDb } from "./db";
import { ESSENTIALS_DATE, type EssentialsLang } from "./essentials";
import type { DefineDeps, LibraryTopic } from "../agent/instant/define";

const phrase = (words: readonly string[]): string => words.map((w) => `"${w.replace(/"/g, "")}"`).join(" AND ");

async function topics(words: string[], lang: EssentialsLang): Promise<LibraryTopic[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ chunk_id: string; title: string; names: string; body: string }>(
    `SELECT f.chunk_id, c.title, f.title AS names, c.body FROM chunks_fts f JOIN chunks c ON c.chunk_id = f.chunk_id
     WHERE chunks_fts MATCH ? AND c.collection_id IS NULL AND f.chunk_id LIKE ? ORDER BY length(c.title) LIMIT 200`,
    [`title : (${phrase(words)})`, `wiki-${lang}-Q%`],
  );
  return rows.map((r) => ({ id: r.chunk_id, title: r.title, names: r.names.split("\n"), body: r.body }));
}

async function inOwnDocuments(words: string[]): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT 1 AS n FROM chunks_fts f JOIN chunks c ON c.chunk_id = f.chunk_id JOIN custom_collections cc ON cc.id = c.collection_id
     WHERE chunks_fts MATCH ? AND cc.active = 1 LIMIT 1`,
    [phrase(words)],
  );
  return !!row;
}

async function guideTitles(lang: EssentialsLang): Promise<string[]> {
  const { knowledgePacks, listPackGuides } = await import("./packs");
  const out: string[] = [];
  for (const p of await knowledgePacks()) {
    if (!p.id.startsWith("nido-") || p.id.startsWith("nido-local")) continue;
    for (const g of await listPackGuides(p.id)) if (g.lang === lang) out.push(g.title);
  }
  return out;
}

export const defineDeps: DefineDeps = { topics, inOwnDocuments, guideTitles, date: ESSENTIALS_DATE };
