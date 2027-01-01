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
 * Solo se juzgan los artículos (la enciclopedia de la app, y las de Wikipedia
 * y EcuRed descargables). Los documentos de la persona y las guías de NIDO tienen sus
 * propias puertas y pasan tal cual.
 */
import { buildLexicalQuery, countExactMatchedTerms, countMatchedTerms, type LexicalTerm } from "./pure";
import { detectTextLang } from "./grounding";
import { parseEssentialId } from "./essentialIds";
import type { RetrievedChunk } from "./retrieve.types";

/** ¿Es un trozo de enciclopedia, y no de la persona ni de una guía? */
export function isEncyclopediaChunk(c: Pick<RetrievedChunk, "chunkId" | "collectionId">): boolean {
  return !c.collectionId && (parseEssentialId(c.chunkId) !== null || /^pack:(?:wiki|ecured)-/.test(c.chunkId));
}

/** «¿Cómo quito…?», «escribe un correo…», «dame una receta…»: pide pasos o una obra, y un artículo cuenta qué es una cosa. */
const DOING_RE =
  /^[\s¿¡]*(?:c[oó]mo (?!(?:funciona|es|son|era|fue|se (?:forma|llama|produce|origin)|surgi|naci|muri))|qu[eé] (?:hago|puedo hacer|debo hacer)|how (?:do|can|should|would) (?:i|you|we)|how to|como (?!(?:funciona|é|e|são|era|foi|se (?:forma|chama|produz)|surgi|nasce|morre))|o que (?:faço|posso fazer|devo fazer)|(?:me )?(?:ay[uú]da|ajud[ae]|help|escr[ií]be|escreva|write|redact[ae]|draft|traduce|traduz|traduza|translate|resume|resuma|summari[sz]e|inventa|invent[ae]?|crea|crie|create|haz|faça|make|dame|give|dê|recomienda|recomi[eé]nda|recomende|recommend|sugiere|sugi[eé]re|sugira|suggest|corrige|corrija|mejora|melhore|improve|necesito|quiero|preciso|quero|i need|i want)(?:me|nos)?)(?![\p{L}])/iu;

/**
 * «¿Cuál es mi número?», «¿quién ganó anoche?»: pregunta por algo de la persona
 * o de este momento, y una enciclopedia guardada en el teléfono no lo sabe.
 */
const OWN_OR_NOW_RE =
  /(?<![\p{L}])(?:mis?|me|m[ií]o?s?|m[ií]as?|yo|nuestr[oa]s?|conmigo|hoy|ayer|anoche|anteayer|mañana|ahora|est[ae] (?:noche|mañana|tarde|semana|mes|año)|my|mine|me|today|yesterday|tomorrow|tonight|now|meus?|minhas?|hoje|ontem|amanhã|agora|est[ae] (?:noite|manhã|semana))(?![\p{L}])/iu;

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
    const hit = new Set(terms.flatMap((t, i) => (countExactMatchedTerms(name, [t]) > 0 ? [i] : [])));
    // «Benito Juárez» para «Juárez» sí; «Trabajo infantil en la minería» para «trabajo», no.
    if (hit.size > named.size && words.length - hit.size <= 1) named = hit;
  }
  // En la misma frase: el artículo de Harry Potter dice «descubrió» y dice
  // «Brasil», pero no cuenta quién descubrió Brasil.
  const need = terms.length <= 2 ? terms.length : Math.ceil(terms.length * 0.75);
  // Con un solo término no basta un parecido: «hipoteca» no es «hipótesis».
  const long = terms.map((t) => (terms.length === 1 || (t.prefix && t.prefix.length < 5) ? { forms: t.forms } : t));
  const covers = c.body.split(/(?<=[.!?])\s+/).some((s) => countMatchedTerms(`${c.title} ${s}`, long) >= need);
  return { named, covers };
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
  const doing = DOING_RE.test(query);
  const personal = OWN_OR_NOW_RE.test(query);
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
    // El orden de estos ya dice cuál es el tema (importance.ts), también si se
    // pregunta con otras palabras: «el apóstol de la independencia» es Martí.
    if (c.rankScore !== undefined) return !doing && !personal;
    if (doing || r.named.size === 0) return false;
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
