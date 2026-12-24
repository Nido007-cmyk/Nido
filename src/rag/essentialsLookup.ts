/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Lo que define.ts necesita de la base: buscar un tema por su nombre. */
import { getDb } from "./db";
import { ESSENTIALS_DATE, type EssentialsLang } from "./essentials";
import { absentNote, type DefineDeps, type LibraryTopic } from "../agent/instant/define";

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

async function known(word: string, lang: EssentialsLang): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT 1 AS n FROM chunks_fts WHERE chunks_fts MATCH ? AND (chunk_id LIKE ? OR chunk_id NOT LIKE 'wiki-%') LIMIT 1`,
    [phrase([word]), `wiki-${lang}-Q%`],
  );
  return !!row;
}

async function names(lang: EssentialsLang): ReturnType<DefineDeps["names"]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ chunk_id: string; title: string }>("SELECT chunk_id, title FROM chunks_fts WHERE chunk_id LIKE ?", [`wiki-${lang}-Q%`]);
  return rows.map((r) => ({ id: r.chunk_id, title: r.title.split("\n")[0], names: r.title.split("\n") }));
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

export const defineDeps: DefineDeps = { topics, known, names, inOwnDocuments, guideTitles, date: ESSENTIALS_DATE };

/** Sin ninguna fuente: el aviso con el nombre que la biblioteca no trae, o `true` a secas si no hay un nombre que señalar. */
export async function noSourcesNote(query: string, uiLang: EssentialsLang): Promise<string | true> {
  try {
    return (await absentNote(query, uiLang, defineDeps)) ?? true;
  } catch (e) {
    console.warn("[essentialsLookup]", e instanceof Error ? e.message : String(e));
    return true;
  }
}

const foldName = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

/**
 * IN-12: el texto de NIDO Esencial cuyo título u otro nombre es exactamente
 * `word` (sin mayúsculas ni acentos), o null. Lo usa la advertencia de
 * alergias (agent/loop/careMemory.ts) para citar lo que dice la enciclopedia.
 */
export async function essentialByName(word: string, lang: EssentialsLang): Promise<{ title: string; body: string } | null> {
  const w = word.replace(/[^\p{L}\p{N}-]/gu, "");
  if (w.length < 3) return null;
  try {
    const want = foldName(w);
    const hit = (await topics([w], lang)).find((t) => t.names.some((n) => foldName(n) === want));
    return hit ? { title: hit.title, body: hit.body } : null;
  } catch (e) {
    console.warn("[essentialsLookup]", e instanceof Error ? e.message : String(e));
    return null;
  }
}
