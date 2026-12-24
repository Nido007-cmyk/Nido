/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { getDb } from "./db";
import { touchCollectionLastAccessed } from "./docStorageBudget";
import { embeddingEngine } from "./embed";
import {
  buildLexicalQuery,
  cosineSimilarity,
  countMatchedTerms,
  cosineSimilarityInt8,
  detectLexicalLang,
  distinctFloor,
  dropUnfoundedCorpus,
  filterByMinScore,
  filterByTermCoverage,
  fuseRetrievalResults,
  isRareCount,
  normalizeCorpusScores,
  pruneSemanticByMargin,
  rareWordCandidates,
} from "./pure";
import { BGE_SMALL_EN_PROFILE, embeddingProfileForSha, semanticFloor, type EmbeddingProfile } from "./embeddingProfile";
import { toEssentialsLang, type EssentialsLang } from "./essentialIds";
import type { RetrievedChunk } from "./retrieve.types";
import { countPackPassages, searchPacks } from "./packs";
import { fitsWithoutStandingOut } from "./guideFit";
import { dropUnrelated, preferLanguage } from "./aboutness";
import { comparedSides, withBothSides } from "./comparison";
import { dedupeArticleCopies } from "./dedupe";
import { detectTextLang } from "./grounding";
import { seedingInFlight } from "./seedFlight";
import type { SecureDbHandle } from "../security/secureDatabase";
import { scoreOwnSemantic, type OwnScoredChunk } from "./vectorMatrix";

export type { RetrievedChunk } from "./retrieve.types";

// Extra BM25 candidates fetched so the term-coverage gate has something to
// choose from; the result is still capped at `limit`.
const LEXICAL_CANDIDATE_MULTIPLIER = 4;

/**
 * BM25-ranked FTS5 lexical search over the local knowledge base. The query
 * is reduced to its content words, OR-ed (buildLexicalQuery), and hits
 * must cover enough of those words to count (filterByTermCoverage). That
 * coverage rule is this search's relevance gate. No numeric bm25 floor is
 * applied: bm25's scale depends on the corpus and query.
 */
async function lexicalSearch(query: string, limit: number, lang: string | null): Promise<RetrievedChunk[]> {
  const lexicalQuery = buildLexicalQuery(query);
  if (!lexicalQuery) return [];
  const db = await getDb();
  const rows = await db.getAllAsync<{
    chunk_id: string;
    doc_id: string;
    title: string;
    names: string;
    body: string;
    collection_id: string | null;
    collection_name: string | null;
    rank: number;
  }>(
    // La tabla de búsqueda lleva en el título los otros nombres del tema (insertSeedChunks).
    `SELECT f.chunk_id, f.doc_id, c.title, f.title AS names, f.body, c.collection_id, cc.name AS collection_name, bm25(chunks_fts) AS rank
     FROM chunks_fts f
     JOIN chunks c ON c.chunk_id = f.chunk_id
     LEFT JOIN custom_collections cc ON cc.id = c.collection_id
     WHERE chunks_fts MATCH ? AND (c.collection_id IS NULL OR cc.active = 1)
     ORDER BY rank LIMIT ?`,
    [lexicalQuery.match, limit * LEXICAL_CANDIDATE_MULTIPLIER]
  );
  // C-05: presence signals over the gate's output — if this corpus does
  // not contain the topic (or the datum type asked for), it serves
  // nothing, so the honest no-source fall downstream can be reached
  // instead of a plausible neighbour being cited. Signal B exempts the
  // user's own documents: they can carry the datum without naming it.
  const mine = preferLanguage(rows.map(withKeys), (r) => r.chunk_id, lang);
  const gated = filterByTermCoverage(mine, lexicalQuery.terms, lexicalQuery.lang);
  const founded = dropUnfoundedCorpus(mine, gated, lexicalQuery.terms, {
    query,
    servedFromUser: gated.map((r) => r.collection_id !== null),
  });
  // C-02: this index is ONE corpus — normalize its BM25 scores against
  // its own distribution (z-score + sigmoid) before the list is merged
  // with the packs' lists, whose raw BM25 scales are not comparable.
  return normalizeCorpusScores(
    founded.slice(0, limit).map((r) => ({
      chunkId: r.chunk_id,
      docId: r.doc_id,
      title: r.title,
      body: r.body,
      keys: r.keys,
      // R-03: provenance for the fusion's personal-corpus reserve.
      sourceKind: r.collection_id ? ("user" as const) : ("builtin" as const),
      // L-13 (gemela de R15 H-2): el trozo lleva su colección:
      // sin ella, retrieve no puede tocar la fila de uso de la
      // colección que acaba de servir (el campo existía en el
      // tipo y los dos mapeos lo soltaban al derivar sourceKind).
      collectionId: r.collection_id ?? undefined,
      // L-16: el nombre viaja con el id, desde el mismo join.
      collectionName: r.collection_name ?? undefined,
      // CL-12: cobertura absoluta para la puerta post-fusión.
      termCoverage: lexicalQuery.terms.length > 0
        ? countMatchedTerms(`${r.title} ${r.body} ${r.keys ?? ""}`, lexicalQuery.terms) / lexicalQuery.terms.length
        : undefined,
      score: -r.rank, // bm25() returns lower-is-better; invert for consistent "higher is better"
      matchType: "lexical" as const,
    }))
  );
}

/** Los otros nombres del tema, para contar coincidencias; solo si los trae. */
const withKeys = <T extends { title: string; names: string }>(r: T): T & { keys?: string } =>
  r.names === r.title ? r : { ...r, keys: r.names };

async function appLanguage(): Promise<string | null> {
  const i18n = (await import("../i18n").catch(() => null))?.default; // silencio-justificado: sin textos cargados no hay idioma que preferir
  return i18n ? toEssentialsLang(i18n.resolvedLanguage ?? i18n.language) : null;
}

/** Se pregunta en un idioma cuya enciclopedia no está en la base: entra en segundo plano para la próxima. */
async function ensureLanguage(lang: EssentialsLang): Promise<void> {
  try {
    await (await import("./seedCorpus")).ensureEssentials(lang);
  } catch (e) {
    console.warn(`[essentials] ${lang}:`, e instanceof Error ? e.message : String(e));
  }
}

/**
 * Brute-force cosine search over stored embeddings; fine at knowledge-base
 * scale on-device.
 *
 * P-01 paso 1: el formato almacenado se autodescribe por la longitud de la
 * fila — `dim * 4` bytes = float32, `dim` bytes = int8 — y cada fila se
 * decodifica con su precisión. La base mixta (migración a medias) es un
 * estado válido y permanente, no un error: el lector sirve igual sobre
 * ella. La consulta queda siempre en float32; en el brazo int8 la escala
 * por vector se cancela en el coseno (cosineSimilarityInt8).
 */
/**
 * ESC-M1: la vía SQL de la pasada de puntuación, extraída byte a byte
 * de `semanticSearch`. Es la reserva cuando la matriz residente no
 * puede servir (construcción no abrazada por la época o rechazo por
 * tamaño) y el oráculo vivo de la guarda de identidad de la batería
 * (retrieve.vectorMatrix.test.ts): lo que la matriz puntúa, esta vía
 * lo puntúa igual, porque ambas llaman a las mismas funciones de
 * `pure.ts` sobre los mismos bytes.
 */
async function scoreOwnSemanticSql(
  db: SecureDbHandle,
  queryVec: Float32Array
): Promise<OwnScoredChunk[]> {
  // P-01 paso 1 (cuerpos desacoplados): la pasada de puntuación NO trae
  // title/body — arrastrar el texto de cada fila para puntuar vectores
  // multiplicaba el coste de cruzar el puente por consulta. Se puntúa
  // sobre (chunk_id, doc_id, collection_id, embedding) y el texto de los
  // supervivientes se hidrata después, por chunk_id.
  const rows = await db.getAllAsync<{
    chunk_id: string;
    doc_id: string;
    collection_id: string | null;
    collection_name: string | null;
    embedding: Uint8Array;
  }>(
    `SELECT e.chunk_id, c.doc_id, c.collection_id, cc.name AS collection_name, e.embedding
     FROM chunk_embeddings e
     JOIN chunks c ON c.chunk_id = e.chunk_id
     LEFT JOIN custom_collections cc ON cc.id = c.collection_id
     WHERE c.collection_id IS NULL OR cc.active = 1`
  );

  const dim = queryVec.length;
  const scored: OwnScoredChunk[] = [];
  for (const r of rows) {
    const len = r.embedding.byteLength;
    let score: number;
    if (len === dim * 4) {
      const vec = new Float32Array(r.embedding.buffer, r.embedding.byteOffset, dim);
      score = cosineSimilarity(queryVec, vec);
    } else if (len === dim) {
      score = cosineSimilarityInt8(queryVec, r.embedding);
    } else {
      // Ni float32 ni int8 para la dimensión vigente: la fila está
      // corrupta. Se excluye con aviso — jamás un coseno calculado sobre
      // una longitud equivocada, que puntuaría basura en silencio.
      console.warn(
        `[rag] vector excluido: chunk ${r.chunk_id} trae ${len} B; se esperaban ${dim * 4} B (float32) o ${dim} B (int8).`
      );
      continue;
    }
    scored.push({
      chunkId: r.chunk_id,
      docId: r.doc_id,
      // R-03: provenance for the fusion's personal-corpus reserve.
      sourceKind: r.collection_id ? ("user" as const) : ("builtin" as const),
      // L-13: la colección viaja con la fila, como en la pata léxica.
      collectionId: r.collection_id ?? undefined,
      // L-16: y su nombre, como en la pata léxica.
      collectionName: r.collection_name ?? undefined,
      score,
      matchType: "semantic" as const,
    });
  }
  return scored;
}

async function semanticSearch(
  query: string,
  queryVec: Float32Array,
  limit: number,
  profile: EmbeddingProfile,
  lang: string | null
): Promise<RetrievedChunk[]> {
  const db = await getDb();

  // ESC-M1: primero la matriz residente (vectorMatrix.ts); si no puede
  // servir esta llamada, la vía SQL de arriba la sirve, y de
  // scored.sort en adelante el comportamiento no cambia en una línea.
  const scored =
    (await scoreOwnSemantic(db, queryVec)) ?? (await scoreOwnSemanticSql(db, queryVec));

  scored.sort((a, b) => b.score - a.score);
  const mine = preferLanguage(scored, (s) => s.chunkId, lang);
  // H1-2026-10-06: umbral más alto para queries de un solo término.
  // 0.2.0: los umbrales son del modelo cargado (embeddingProfile.ts); para
  // bge son los mismos de siempre (0.60 / 0.70, margen 0.4).
  // 0.1.36: además del piso absoluto, el mejor tiene que destacar sobre el
  // fondo (distintividad; 0 en bge = sin cambio).
  const floor = distinctFloor(
    semanticFloor(profile, query),
    mine.map((s) => s.score),
    profile.distinctGap
  );
  const gated = filterByMinScore(mine, floor);
  // BUG-2-2026-10-06 (structural): poda por margen sobre cosenos crudos.
  // El gap predice relevancia mejor que el valor absoluto. La poda y el
  // corte trabajan sobre puntuaciones: la lógica no cambia por no
  // arrastrar el texto.
  const survivors = pruneSemanticByMargin(gated, profile.margin).slice(0, limit);
  if (survivors.length === 0) return [];
  // Hidratación: solo los supervivientes cruzan con su texto.
  const ids = survivors.map((s) => s.chunkId);
  const textRows = await db.getAllAsync<{ chunk_id: string; title: string | null; body: string }>(
    `SELECT chunk_id, title, body FROM chunks WHERE chunk_id IN (${ids.map(() => "?").join(",")})`,
    ids
  );
  const textById = new Map(textRows.map((t) => [t.chunk_id, t]));
  return survivors.map((s) => ({
    ...s,
    title: textById.get(s.chunkId)?.title ?? "",
    body: textById.get(s.chunkId)?.body ?? "",
  }));
}

/**
 * 2026-12-24 (idea de BOAR, «palabras raras que conservan su pasaje»): las
 * palabras de la pregunta que salen en pocos pasajes de todo lo que hay en
 * el teléfono (la base de la app más los paquetes). Si no se puede contar,
 * ninguna: la búsqueda sigue como siempre.
 */
async function rareWordsOf(query: string): Promise<string[]> {
  const words = rareWordCandidates(query);
  if (words.length === 0) return [];
  try {
    const db = await getDb();
    const packs = await countPackPassages(words);
    const own = await db.getFirstAsync<{ n: number }>("SELECT count(*) AS n FROM chunks");
    const total = packs.total + (own?.n ?? 0);
    const rare: string[] = [];
    for (const w of words) {
      const mine = await db.getFirstAsync<{ n: number }>("SELECT count(*) AS n FROM chunks_fts WHERE chunks_fts MATCH ?", [`"${w.replace(/"/g, "")}"`]);
      if (isRareCount((mine?.n ?? 0) + (packs.counts.get(w) ?? 0), total)) rare.push(w);
    }
    return rare;
  } catch (e) {
    console.warn(`[retrieve] palabras raras: ${e instanceof Error ? e.message : String(e)}`); // se busca como siempre, y se sabe por qué
    return [];
  }
}

/**
 * Hybrid retrieval: union lexical (BM25, exact-phrase-gated) + semantic
 * (cosine, MIN_SEMANTIC_SIMILARITY-gated) results, re-ranked by a simple
 * weighted-sum fusion (fuseRetrievalResults, src/rag/pure.ts - extracted
 * there so the fusion/threshold mechanics are unit-testable without a real
 * device; see retrieve.relevance.test.ts). No network calls. If neither
 * source has anything relevant, this returns [] - never a forced top-K of
 * whatever happened to be least-irrelevant.
 */
/**
 * 0.1.87: el perfil de embeddings con el que la última recuperación
 * corrió de verdad (o el integrado por defecto si el motor no estaba
 * disponible). La vía literal (guideAnswerRun.ts) juzga las guías de
 * packs importados con la vara de ESTE perfil: sin esto, la elección
 * tendría que adivinar qué modelo puntuó los fragmentos. Es estado
 * de lectura, no una segunda fuente de verdad: lo escribe retrieve()
 * en cada llamada, del mismo `tagged.modelSha256` que ya decide los
 * pisos de la búsqueda.
 */
let lastRetrievalProfile: EmbeddingProfile = BGE_SMALL_EN_PROFILE;

export function activeRetrievalProfile(): EmbeddingProfile {
  return lastRetrievalProfile;
}

const topicIn = (lang: EssentialsLang) => async (name: string) => {
  const [{ topicNamed }, { defineDeps }] = await Promise.all([import("../agent/instant/define"), import("./essentialsLookup")]);
  return topicNamed(name, lang, defineDeps);
};

export async function retrieve(query: string, topK = 6): Promise<RetrievedChunk[]> {
  // SP3-ARR-M1-N1: si la siembra inicial está en vuelo (la ventana
  // entre el ready y el fin de seedKnowledgeBaseIfEmpty, que corre
  // en el calentamiento tras ARR-M1), la búsqueda espera a que
  // termine en vez de responder con la base vacía o a medio
  // sembrar y sin ninguna marca. El vuelo es el compartido de
  // seedCorpus; su fallo no rompe la búsqueda: se sigue con lo que
  // haya en la base, como antes de esta espera.
  const seeding = seedingInFlight();
  if (seeding) await seeding.catch(() => {}); // silencio-justificado: el vuelo de siembra ya asienta su propio fallo en seedCorpus; aquí solo se espera a que termine
  // F4-2026-10-06: degradación graceful a FTS-only cuando el JSI de
  // embedding no está disponible. seedCorpus ya soporta indexar sin
  // embeddings; retrieve() no debe fallar en duro en ese mismo build.
  let queryVec: Float32Array | null = null;
  let profile: EmbeddingProfile = BGE_SMALL_EN_PROFILE;
  let modelSha256: string | null = null;
  try {
    const tagged = await embeddingEngine.embedQueryTagged(query);
    queryVec = tagged.vector;
    modelSha256 = tagged.modelSha256;
    profile = embeddingProfileForSha(modelSha256);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Optimización 2026-11-08 (fase 4): «model not loaded» también
    // degrada a léxico — con la residencia bajo demanda puede pasar
    // si la recarga no fue posible (sin proveedor y sin memoria de
    // la sesión); la búsqueda no debe romperse por ello.
    if (!/native embedding unavailable/i.test(msg) && !/model not loaded/i.test(msg)) throw err;
    // Sin embeddings: solo búsqueda léxica (built-in + packs).
  }
  // Con pocas palabras no hay veredicto firme: vale la pista de la búsqueda y,
  // si tampoco, el idioma de la app.
  const sure = detectTextLang(query);
  const lang = sure ?? detectLexicalLang(query) ?? (await appLanguage());
  if (sure) void ensureLanguage(sure);
  const [lexical, semantic, packs, rare] = await Promise.all([
    lexicalSearch(query, topK * 2, lang),
    queryVec ? semanticSearch(query, queryVec, topK * 2, profile, lang) : [],
    // Downloaded knowledge packs (src/rag/packs.ts); a failing pack is skipped, never fatal.
    searchPacks(query, queryVec, topK * 2, { profile, modelSha256, fits: fitsWithoutStandingOut }).catch(() => ({ lexical: [], semantic: [] })),
    rareWordsOf(query),
  ]);

  lastRetrievalProfile = profile;
  const fused = fuseRetrievalResults(
    [...lexical, ...packs.lexical],
    [...semantic, ...packs.semantic],
    topK,
    undefined,
    profile.minSimilarity,
    rare
  );
  // Dedupe cross-library copies (upstream item 20): same article in multiple
  // sources should appear once, not waste context.
  const related = dropUnrelated(query, dedupeArticleCopies(fused), lang);
  const deduped = comparedSides(query) ? await withBothSides(query, related, topK, topicIn(toEssentialsLang(lang))).catch((e: unknown) => {
    console.warn("[retrieve] comparación:", e instanceof Error ? e.message : String(e)); // se sigue con la búsqueda de siempre, y se sabe por qué
    return related;
  }) : related;
  // L-13 (gemela de R15 H-2, segunda pata): el uso se toca.
  // El presupuesto de documentos expulsa por último uso
  // (last_accessed) y su toque no tenía ningún llamador: la
  // fila quedaba en la fecha de creación y la expulsión
  // podía llevarse la colección que el usuario acababa de
  // consultar. Aquí se tocan las colecciones de los trozos
  // DEVUELTOS, en vuelo olvidado con catch: un toque que
  // falla no rompe la respuesta, y como es un UPDATE sobre
  // una fila existente, un gesto en vuelo no resucita
  // ninguna colección borrada mientras tanto.
  const touched = new Set<string>();
  for (const chunk of deduped) {
    if (chunk.collectionId && !touched.has(chunk.collectionId)) {
      touched.add(chunk.collectionId);
      void touchCollectionLastAccessed(chunk.collectionId).catch(() => {});
    }
  }
  return deduped;
}

export { assemblePrompt } from "./pure";
export type { ConversationTurn, ConversationHistory } from "./pure";
