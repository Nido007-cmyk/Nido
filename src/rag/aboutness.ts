/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ¿La fuente habla de lo que se pregunta? Un artículo de enciclopedia se
 * parece siempre un poco a cualquier pregunta: «¿cómo preparo una entrevista
 * de trabajo?» traía el de Gandhi, que menciona su trabajo y una entrevista
 * (tablet emulada, 2026-12-22), y el modelo gastaba dos minutos en leerlo
 * para acabar en «no lo sé» y citarlo.
 *
 * Solo se juzgan los artículos (la enciclopedia de la app y la de Wikipedia
 * descargable). Los documentos de la persona y las guías de NIDO tienen sus
 * propias puertas y pasan tal cual.
 */
import { buildLexicalQuery, countMatchedTerms, type LexicalTerm } from "./pure";
import { detectTextLang } from "./grounding";
import { parseEssentialId } from "./essentials";
import type { RetrievedChunk } from "./retrieve.types";

/** ¿Es un trozo de enciclopedia, y no de la persona ni de una guía? */
export function isEncyclopediaChunk(c: Pick<RetrievedChunk, "chunkId" | "collectionId">): boolean {
  return !c.collectionId && (parseEssentialId(c.chunkId) !== null || c.chunkId.startsWith("pack:wiki-"));
}

/** «¿Cómo quito…?», «how do I…»: pide pasos, y un artículo cuenta qué es una cosa. */
const HOW_TO_RE =
  /^[\s¿¡]*(?:c[oó]mo (?!(?:funciona|es|son|era|fue|se (?:forma|llama|produce|origin)|surgi|naci|muri))|qu[eé] (?:hago|puedo hacer|debo hacer)|how (?:do|can|should|would) (?:i|you|we)|how to|como (?!(?:funciona|é|e|são|era|foi|se (?:forma|chama|produz)|surgi|nasce|morre))|o que (?:faço|posso fazer|devo fazer))(?![\p{L}])/iu;

interface Reading {
  /** Qué términos de la pregunta nombra el título (o uno de sus otros nombres). */
  named: ReadonlySet<number>;
  /** Trae en el texto casi todo lo que se pregunta. */
  covers: boolean;
}

function read(terms: LexicalTerm[], c: Pick<RetrievedChunk, "title" | "body" | "keys">): Reading {
  let named = new Set<number>();
  for (const name of [c.title, ...(c.keys ?? "").split("\n")]) {
    const words = buildLexicalQuery(name.replace(/\s*\([^)]*\)/g, ""))?.terms ?? [];
    if (words.length === 0) continue;
    const hit = new Set(terms.flatMap((t, i) => (countMatchedTerms(name, [t]) > 0 ? [i] : [])));
    // «Benito Juárez» para «Juárez» sí; «Trabajo infantil en la minería» para «trabajo», no.
    if (hit.size > named.size && words.length - hit.size <= 1) named = hit;
  }
  const need = terms.length <= 2 ? terms.length : Math.ceil(terms.length * 0.75);
  return { named, covers: countMatchedTerms(`${c.title} ${c.body}`, terms) >= need };
}

/**
 * Fuera los artículos que no hablan de la pregunta; el resto, en su orden.
 * Un artículo se queda si trae casi todo lo que se pregunta, o si su tema está
 * nombrado en ella y ninguno de los otros nombra lo mismo y algo más
 * («Trabajo» sobra al lado de «Entrevista de trabajo»). En otro idioma las
 * palabras no coinciden aunque hable de lo mismo: ahí decide la búsqueda.
 */
export function dropUnrelated<T extends RetrievedChunk>(query: string, chunks: T[], lang: string | null): T[] {
  const terms = buildLexicalQuery(query)?.terms ?? [];
  if (terms.length === 0) return chunks;
  const howTo = HOW_TO_RE.test(query);
  const readings = new Map<T, Reading>();
  for (const c of chunks) {
    if (!isEncyclopediaChunk(c)) continue;
    const own = lang ? detectTextLang(c.body) : null;
    if (!own || own === lang) readings.set(c, read(terms, c));
  }
  const more = (a: Reading, b: Reading): boolean => b.named.size > a.named.size && [...a.named].every((i) => b.named.has(i));
  return chunks.filter((c) => {
    const r = readings.get(c);
    if (!r || r.covers) return true;
    if (howTo || r.named.size === 0) return false;
    return ![...readings.values()].some((o) => more(r, o));
  });
}

/**
 * El mismo tema está en los tres idiomas: si hay artículos en el de la
 * pregunta, los demás sobran.
 */
export function preferLanguage<T>(rows: T[], idOf: (row: T) => string, lang: string | null): T[] {
  if (!lang || !rows.some((r) => parseEssentialId(idOf(r))?.lang === lang)) return rows;
  return rows.filter((r) => {
    const id = parseEssentialId(idOf(r));
    return !id || id.lang === lang;
  });
}
