/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import * as FileSystem from "expo-file-system/legacy";
import {
  getDb,
  getDbEpoch,
  getEmbeddingStamp,
  getMetaValue,
  insertSeedChunks,
  deleteSeedChunks,
  replaceSeedVectors,
  setMetaValue,
  SHIPPED_VECTORS_KEY,
} from "./db";
import { APP_TOPIC_DOCS } from "./appTopicDocs";
import { loadShippedVectors, SHIPPED_VECTORS_ID, type ShippedVectors } from "./shippedVectors";
import { seedingInFlight, setSeedingInFlight } from "./seedFlight";
import { planSeed, uniqueSeedIds } from "./seedPlan";
import { publishStatus } from "./corpusIndexStatus";
export { getCorpusIndexStatus, onCorpusIndexStatus } from "./corpusIndexStatus";
export type { CorpusIndexStatus } from "./corpusIndexStatus";
import minimumCorpus from "../../assets/corpus/corpus.json";
import { CORPUS_CATALOG } from "../models/manifest";

/** Textos por transacción: una por texto costaba más que escribirlos. */
const SEED_BATCH = 50;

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
 * inserts docs that aren't already in the DB. Nothing is embedded here: the
 * app ships the vectors of these texts for its two search models
 * (shippedVectors.ts), so a new phone is ready in seconds instead of minutes.
 * Whatever has no shipped vector is stored as text and reembed.ts computes it
 * in the background; keyword search works meanwhile.
 */
type SeedDoc = {
  id: string;
  title: string;
  source: string;
  body: string;
  packId?: string;
  /** Su puesto en el conjunto: el de su vector en el archivo que trae la app (shippedVectors.ts). */
  at: number;
};

/** Los textos de la propia app y los 858 de Wikipedia. */
const BASE_DOCS: SeedDoc[] = (() => {
  const raw = minimumCorpus as Array<{ title: string; source: string; body: string }>;
  const ids = uniqueSeedIds("wiki-min-", raw.map((d) => d.title));
  return [...APP_TOPIC_DOCS, ...raw.map((d, i) => ({ ...d, id: ids[i] }))].map((d, at) => ({ ...d, at }));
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
        docs.push({ ...d, id: ids[i], packId: pack.id, at: i });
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
  const allDocs = [...BASE_DOCS, ...loaded.docs];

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

  // Con los vectores de otro modelo, o de una versión que calculaba mal los
  // textos largos (ver embedWindow.ts), los de TODOS estos textos se cambian
  // por los que trae la app; si no, solo entra lo que falta.
  const modelSha256 = await stage("stamp", getEmbeddingStamp);
  const mark = `${modelSha256}:${SHIPPED_VECTORS_ID}`;
  const renew = (await getMetaValue(SHIPPED_VECTORS_KEY)) !== mark;
  const missing = new Set(plan.missing);
  const todo = allDocs.filter((d) => missing.has(d.id));
  if (todo.length === 0 && !renew) return;

  const vectors = new Map<string, ShippedVectors | null>();
  const vectorOf = async (doc: SeedDoc) => {
    const pack = doc.packId ?? "base";
    if (!vectors.has(pack)) vectors.set(pack, await loadShippedVectors(pack, modelSha256));
    return vectors.get(pack)?.(doc.at) ?? null;
  };
  for (let i = 0; i < todo.length; i += SEED_BATCH) {
    const part = todo.slice(i, i + SEED_BATCH);
    const rows = await Promise.all(
      part.map(async (d) => ({ chunkId: d.id, title: d.title, body: d.body, source: d.source, vector: await vectorOf(d) }))
    );
    await stage("insertSeedChunks", async () => insertSeedChunks(rows, modelSha256, { lifecycleEpoch: runEpoch }));
    const done = i + part.length;
    listeners.forEach((l) => l({ done, total: todo.length, title: part[part.length - 1].title }));
    for (const doc of part) if (doc.packId && packStatus[doc.packId]) packStatus[doc.packId].indexed++;
    publishStatus({ ...packStatus });
  }
  if (!renew) return;
  const stored = allDocs.filter((d) => !missing.has(d.id));
  for (let i = 0; i < stored.length; i += SEED_BATCH) {
    const rows = await Promise.all(stored.slice(i, i + SEED_BATCH).map(async (d) => ({ chunkId: d.id, title: d.title, body: d.body, vector: await vectorOf(d) })));
    await stage("replaceSeedVectors", async () => replaceSeedVectors(rows, modelSha256, { lifecycleEpoch: runEpoch }));
  }
  await setMetaValue(SHIPPED_VECTORS_KEY, mark, { lifecycleEpoch: runEpoch });
}
