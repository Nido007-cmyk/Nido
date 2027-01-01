/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * importance.ts: en una enciclopedia de cientos de miles de introducciones,
 * muchos artículos se parecen a la pregunta y uno solo es el tema. EcuRed tiene
 * «José Martí» y también decenas de escuelas, plazas y libros con su nombre. El
 * tema es el que los demás artículos nombran.
 *
 * Los candidatos (por significado y por palabras) se ordenan por su parecido,
 * más un poco por las palabras de la pregunta que traen y otro poco por cuántas
 * veces nombra su título el resto del paquete. Los pesos se ajustaron con 31
 * preguntas y se midieron con otras (knowledge-packs/ecured-cuba/preguntas.json).
 */
import type * as SQLite from "expo-sqlite";
import { countMatchedTerms, type LexicalTerm } from "./pure";

/** Paquetes que se ordenan así: enciclopedias con un trozo corto por artículo. */
const RANKED_BY_IMPORTANCE = new Set(["ecured-cuba", "ecured-cuba-e5"]);
export const ranksByImportance = (packId: string): boolean => RANKED_BY_IMPORTANCE.has(packId);

/** Candidatos que se miran de cada vía. */
export const IMPORTANCE_CANDIDATES = 50;
/** Por encima, un artículo no es más importante; y contar cuesta. */
const MENTIONS_CAP = 2000;

export interface ImportanceWeights {
  coverage: number;
  mentions: number;
}

export interface Candidate {
  id: number;
  title: string;
  body: string;
  similarity: number;
}

/**
 * «Háblame de Baracoa», «¿qué sabes del danzón?»: el tema viene detrás, y
 * «háblame» no es una palabra que buscar. Solo aquí: las guías de primeros
 * auxilios se calibraron contando esas palabras.
 */
const ASKING_RE =
  /^[\s¿¡]*(?:(?:h[aá]bla|cu[eé]nta|plat[ií]ca)me (?:algo |m[aá]s )?|qu[eé] (?:me )?(?:sabes|puedes (?:decir|contar)(?:me)?) |(?:me )?(?:fal[ae]|cont[ea])(?:-me)? (?:algo |mais )?|o que (?:voc[eê] |tu )?(?:sabes?|pode (?:dizer|contar)) )(?=(?:de|del|do|da|dos|das|sobre|acerca)(?![\p{L}]))/iu;
export const withoutAsking = (query: string): string => query.replace(ASKING_RE, "");

/** «Son (género musical)» se nombra «son». */
export const nameOf = (title: string): string => title.replace(/\s*\([^)]*\)/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

export async function countMentions(db: Pick<SQLite.SQLiteDatabase, "getFirstAsync">, name: string, known: Map<string, number>): Promise<number> {
  const seen = known.get(name);
  if (seen !== undefined) return seen;
  const phrase = name.replace(/"/g, " ").trim();
  // Un título sin letras ni números no es una frase que FTS5 pueda buscar.
  const n = /[\p{L}\p{N}]/u.test(phrase)
    ? ((await db.getFirstAsync<{ n: number }>("SELECT count(*) AS n FROM (SELECT 1 FROM chunks_fts WHERE chunks_fts MATCH ? LIMIT ?)", [`body : "${phrase}"`, MENTIONS_CAP]))?.n ?? 0)
    : 0;
  known.set(name, n);
  return n;
}

export type Ranked<T> = T & { rank: number; coverage: number };

/** Los candidatos, el mejor primero. Uno por artículo: el trozo que más se parece. */
export async function rankByImportance<T extends Candidate>(
  db: Pick<SQLite.SQLiteDatabase, "getFirstAsync">,
  candidates: readonly T[],
  terms: LexicalTerm[],
  weights: ImportanceWeights,
  known: Map<string, number>,
): Promise<Array<Ranked<T>>> {
  const best = new Map<string, T>();
  for (const c of candidates) {
    const had = best.get(c.title);
    if (!had || c.similarity > had.similarity) best.set(c.title, c);
  }
  const out: Array<Ranked<T>> = [];
  for (const c of best.values()) {
    const coverage = terms.length > 0 ? countMatchedTerms(`${c.title} ${c.body}`, terms) / terms.length : 0;
    const mentions = await countMentions(db, nameOf(c.title), known);
    out.push({ ...c, coverage, rank: c.similarity + weights.coverage * coverage + weights.mentions * Math.log10(1 + mentions) });
  }
  return out.sort((a, b) => b.rank - a.rank);
}
