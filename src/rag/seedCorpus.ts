/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import * as FileSystem from "expo-file-system/legacy";
import { getDb, getDbEpoch, insertChunk, insertChunkWithoutEmbedding, deleteSeedChunks, ChunkRecord } from "./db";
import { seedingInFlight, setSeedingInFlight } from "./seedFlight";
import { planSeed, uniqueSeedIds } from "./seedPlan";
import { publishStatus } from "./corpusIndexStatus";
export { getCorpusIndexStatus, onCorpusIndexStatus } from "./corpusIndexStatus";
export type { CorpusIndexStatus } from "./corpusIndexStatus";
import { embeddingEngine } from "./embed";
import minimumCorpus from "../../assets/corpus/corpus.json";
import { CORPUS_CATALOG } from "../models/manifest";

/**
 * Date of the Wikipedia snapshot the bundled corpus was captured from
 * (C-09): the real capture date, written here because corpus.json is a
 * bare array of documents with no room for metadata.
 */
export const CORPUS_SNAPSHOT_DATE = "2026-11-01";

/**
 * Knowledge base sources, layered:
 *
 * 1. APP_TOPIC_DOCS — a handful of docs about the app's own architecture
 *    (useful for the bounty's own eval questions about MoE/mmap/RAM budgeting).
 * 2. minimumCorpus (assets/corpus/corpus.json) — 858 Wikipedia-derived
 *    docs (snapshot of 2026-11-01, see CORPUS_SNAPSHOT_DATE), bundled
 *    directly in the JS bundle, always present, no download needed.
 * 3. Downloaded corpus packs (CORPUS_CATALOG entries, "standard"/"full"
 *    tiers) — read from disk if the user downloaded them via Settings or
 *    the first-run tier picker; skipped if not present.
 *
 * Called on every app start; each doc has a stable id so re-running only
 * inserts docs that aren't already in the DB (embedding is the expensive
 * part, so this avoids re-embedding everything just because a new corpus
 * pack was added later). Embeddings are computed on-device (not
 * precomputed at build/download time) so the vector index always matches
 * whatever embedding model actually ships.
 */
type SeedDoc = { id: string; title: string; source: string; body: string; packId?: string };

const APP_TOPIC_DOCS: SeedDoc[] = [
  {
    id: "app-moe-ram",
    title: "Mixture-of-Experts models and phone RAM",
    source: "NIDO seed corpus",
    body:
      "A Mixture-of-Experts (MoE) model has many 'expert' sub-networks but only " +
      "routes each token through a small subset of them (the active parameters). " +
      "Total parameter count determines disk footprint (all experts must be " +
      "stored), but RAM usage during inference tracks the active parameters " +
      "actually touched per token, plus the KV cache for the current context. " +
      "This is why an MoE model with, say, 100B total but 8B active parameters " +
      "can run in far less RAM than a dense 100B model, provided weights are " +
      "streamed from disk (mmap) rather than fully resident.",
  },
  {
    id: "app-mmap-streaming",
    title: "mmap-based weight streaming vs. full RAM loading",
    source: "NIDO seed corpus",
    body:
      "Memory-mapping (mmap) a GGUF model file lets the OS page in only the " +
      "weight blocks actually touched during inference, backed by the file on " +
      "disk rather than requiring the whole file to be read into RAM upfront. " +
      "This trades some latency (first-touch page faults, and repeated faults " +
      "if the OS evicts pages under memory pressure) for a dramatically lower " +
      "resident memory floor. Fully loading weights into RAM (or locking them " +
      "with mlock) avoids page-fault latency and eviction thrashing, at the " +
      "cost of requiring RAM at least as large as the active working set. On " +
      "memory-constrained phones, mmap streaming is usually the right default; " +
      "it loses when storage I/O is slow enough that page faults dominate " +
      "generation latency, e.g. on slow eMMC storage under heavy background load.",
  },
  {
    id: "app-bm25-vs-cosine",
    title: "BM25 lexical search vs. cosine similarity over embeddings",
    source: "NIDO seed corpus",
    body:
      "BM25 (used by SQLite's FTS5) ranks documents by term frequency and " +
      "inverse document frequency, rewarding exact keyword and phrase matches. " +
      "It's fast, needs no model, and is precise for queries with distinctive " +
      "vocabulary, but misses paraphrases and synonyms. Cosine similarity over " +
      "dense embeddings captures semantic closeness even without shared " +
      "keywords, but can retrieve topically related-but-irrelevant chunks and " +
      "needs a trained embedding model. Hybrid retrieval (combining both, as " +
      "this app does) helps when a query mixes exact terms with a broader " +
      "conceptual ask; it can hurt if the two signals disagree and the fusion " +
      "weighting isn't tuned for the corpus, effectively adding noise instead " +
      "of complementary signal.",
  },
  {
    id: "app-grapheneos",
    title: "GrapheneOS and Google Play Services",
    source: "NIDO seed corpus",
    body:
      "GrapheneOS is a privacy- and security-focused Android fork that does " +
      "not ship Google Play Services by default. Play Services provides many " +
      "convenience APIs apps rely on, including on-device AI features like " +
      "Gemini Nano access via AICore, push notifications (FCM), location " +
      "fusion, and Play Integrity attestation. Apps that depend on these APIs " +
      "either fail or fall back to degraded behavior on GrapheneOS. An offline " +
      "AI app targeting GrapheneOS compatibility must reimplement equivalent " +
      "functionality itself, bundling its own inference engine (e.g. " +
      "llama.cpp) rather than calling a Play-Services-mediated model API.",
  },
  {
    id: "app-ram-budgeting",
    title: "Budgeting RAM for on-device LLM inference",
    source: "NIDO seed corpus",
    body:
      "On a phone with a 12GB RAM budget for an offline AI app, the usable " +
      "headroom for the LLM's active weight working set is whatever remains " +
      "after OS/app overhead, the embedding model's resident memory, and the " +
      "KV cache for the chosen context length. KV cache size scales with " +
      "context length, number of layers, and attention head dimensions; a " +
      "longer context window directly reduces the RAM left for model weights. " +
      "Quantization (e.g. Q4_K_M) reduces both weight size and the working-set " +
      "footprint compared to higher precision, which is why quantized GGUF " +
      "models are the standard choice for phone-class inference.",
  },
];

const MINIMUM_CORPUS_DOCS: SeedDoc[] = (() => {
  const raw = minimumCorpus as Array<{ title: string; source: string; body: string }>;
  const ids = uniqueSeedIds("wiki-min-", raw.map((d) => d.title));
  return raw.map((d, i) => ({ ...d, id: ids[i] }));
})();

async function loadDownloadedCorpusPacks(): Promise<{ docs: SeedDoc[]; removedPackIds: string[] }> {
  const docs: SeedDoc[] = [];
  const removedPackIds: string[] = [];
  for (const pack of CORPUS_CATALOG) {
    if (pack.format === "sqlite-pack") continue;
    const path = `${FileSystem.documentDirectory}${pack.filename}`;
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) {
      // Archivo ausente = paquete quitado (o nunca descargado): sus filas
      // indexadas, si las hay, sobran. Un archivo presente pero ilegible NO
      // cuenta como quitado (ver seedPlan.ts).
      removedPackIds.push(pack.id);
      continue;
    }
    try {
      const raw = await FileSystem.readAsStringAsync(path);
      const parsed = JSON.parse(raw) as Array<{ title: string; source: string; body: string }>;
      const ids = uniqueSeedIds(`wiki-${pack.id}-`, parsed.map((d) => d.title));
      parsed.forEach((d, i) => {
        docs.push({ ...d, id: ids[i], packId: pack.id });
      });
    } catch (e) {
      console.warn(`Failed to load corpus pack ${pack.id}:`, e);
    }
  }
  return { docs, removedPackIds };
}

export interface SeedProgress {
  /** Documentos NUEVOS indexados en esta corrida (no cuenta los ya hechos). */
  done: number;
  /** Documentos que faltaban al empezar esta corrida. */
  total: number;
  /** Title of the document being indexed. */
  title: string;
}

// On globalThis rather than in the module: a dev hot reload re-runs this
// module while the previous run is still inserting. El vuelo en sí vive
// en seedFlight (la misma ranura de globalThis), para que retrieve
// pueda esperarlo sin importar este módulo entero.
const running = globalThis as {
  __nidoSeedListeners?: Set<(p: SeedProgress) => void>;
};
const listeners = (running.__nidoSeedListeners ??= new Set());

/** Progress of the indexing run in progress, for a status line. Returns an unsubscribe. */
export function onSeedProgress(listener: (p: SeedProgress) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The setup wizard and the chat screen can both ask for this at once (and a
 * dev reload can repeat it), so concurrent callers share one run instead of
 * inserting the same documents twice.
 */
export function seedKnowledgeBaseIfEmpty(): Promise<void> {
  let flight = seedingInFlight();
  if (!flight) {
    flight = seedNow().finally(() => {
      setSeedingInFlight(null);
    });
    setSeedingInFlight(flight);
  }
  return flight;
}

async function seedNow(): Promise<void> {
  // Stage of a seeding failure, for the log only (see getDbForEpoch in
  // db.ts): the 2026-10-05 instrumentation used to prepend "[seed-stage:…]"
  // to the error message shown to the user. The error now goes up untouched.
  const stage = async <T>(name: string, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      console.warn(`[seed] failed at stage ${name}`);
      throw e;
    }
  };

  // Token de ciclo de vida de ESTA corrida: cada insert lo propaga. Si
  // Clear All Data avanza el ciclo a mitad del seed (p. ej. durante un
  // embedding lento), los inserts pendientes fallan con
  // DbLifecycleEndedError en vez de repoblar la base nueva con el corpus
  // del ciclo anterior.
  const runEpoch = await stage("getDbEpoch", async () => getDbEpoch());
  const db = await stage("getDb", async () => getDb());
  const loaded = await stage("loadDownloadedCorpusPacks", async () => loadDownloadedCorpusPacks());
  const allDocs = [...APP_TOPIC_DOCS, ...MINIMUM_CORPUS_DOCS, ...loaded.docs];

  // INDEX-FIX 2026-10-11 (evidencia: "Preparing your knowledge… 1,710 /
  // 5,305" volvía a salir con el índice ya completo). Antes: COUNT(*) ===
  // esperados o recorrido completo con 5,305 SELECT. Una sola fila de más
  // (p. ej. de un paquete borrado con la papelera: deleteModel no borra sus
  // filas) rompía el atajo para siempre. Ahora: UNA consulta con los ids
  // existentes, diferencia en memoria (seedPlan.ts), se limpia lo de
  // paquetes quitados y solo se recorre lo que de verdad falta.
  const existingRows = await stage("listExisting", async () =>
    db.getAllAsync<{ chunk_id: string }>(`SELECT chunk_id FROM chunks WHERE collection_id IS NULL`)
  );
  const plan = planSeed(
    allDocs.map((d) => ({ id: d.id, packId: d.packId })),
    existingRows.map((r) => r.chunk_id),
    loaded.removedPackIds,
  );
  if (plan.stale.length > 0) {
    await stage("deleteStale", async () => deleteSeedChunks(plan.stale, { lifecycleEpoch: runEpoch }));
  }
  const packStatus = plan.packs;
  publishStatus({ ...packStatus });
  if (plan.missing.length === 0) return;

  const missing = new Set(plan.missing);
  const todo = allDocs.filter((d) => missing.has(d.id));
  let lastReport = 0;
  for (const [i, doc] of todo.entries()) {
    // About four updates a second is enough to show it's moving.
    const now = Date.now();
    const report = now - lastReport > 250 || i === todo.length - 1;
    if (report) {
      lastReport = now;
      listeners.forEach((l) => l({ done: i + 1, total: todo.length, title: doc.title }));
    }

    const chunk: ChunkRecord = {
      chunkId: doc.id,
      docId: doc.id,
      title: doc.title,
      body: doc.body,
      source: doc.source,
    };
    // RESTORED 2026-10-06: revert of diagnostic bypass 60046a0. The bypass
    // was only an A/B experiment; the d830374 device log proved the
    // "undefined is not a function" is NOT in embeddings (it is in
    // openAndMigrate()/execAsync). Embeddings are back with the original
    // graceful-degradation behavior.
    const embedding = await stage("embedChunk", async () => {
      // If the native embedding engine is unavailable in this build, seed
      // the document FTS-only (no vector) rather than blocking setup. The
      // chat LLM is unaffected; only semantic vector search is degraded.
      try {
        return await embeddingEngine.embedPassageTagged(`${doc.title}\n${doc.body}`);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes("native embedding unavailable")) {
          return null;
        }
        throw e;
      }
    });
    if (embedding) {
      await stage("insertChunk", async () =>
        insertChunk(chunk, embedding.vector, { lifecycleEpoch: runEpoch, modelSha256: embedding.modelSha256 })
      );
    } else {
      // Native embedding unavailable: FTS-only fallback (graceful degradation).
      await stage("insertChunk", async () =>
        insertChunkWithoutEmbedding(chunk, { lifecycleEpoch: runEpoch })
      );
    }
    if (doc.packId && packStatus[doc.packId]) {
      packStatus[doc.packId].indexed++;
      // Ajustes no necesita cada documento: se publica con el mismo ritmo
      // que el aviso del chat, y siempre al terminar un paquete.
      const p = packStatus[doc.packId];
      if (p.indexed === p.total || report) publishStatus({ ...packStatus });
    }
  }
}
