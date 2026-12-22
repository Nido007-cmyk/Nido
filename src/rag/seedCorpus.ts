/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La siembra: pone en la base la enciclopedia que trae la app (essentials.ts),
 * con los vectores ya calculados, y quita lo que traían las versiones de antes.
 *
 * Entra el idioma de la app, y los demás la primera vez que se pregunta en
 * ellos (ensureEssentials): cada uno son unos 2.900 textos, y un teléfono no
 * tiene que buscar entre los tres para contestar en uno.
 *
 * Se llama en cada arranque; con todo puesto solo lee una clave por idioma.
 * Un arranque cortado a medias sigue donde se quedó.
 */
import * as FileSystem from "expo-file-system/legacy";
import { CORPUS_CATALOG } from "../models/manifest";
import {
  deleteSeedPrefix,
  ESSENTIALS_KEY,
  getDb,
  getDbEpoch,
  getEmbeddingStamp,
  getMetaValue,
  insertSeedChunks,
  replaceSeedVectors,
  setMetaValue,
  type WriteOptions,
} from "./db";
import {
  essentialChunkId,
  ESSENTIALS_ID,
  ESSENTIALS_LANGS,
  essentialSource,
  loadEssentials,
  loadEssentialVectors,
  toEssentialsLang,
  type EssentialsLang,
} from "./essentials";
import { seedingInFlight, setSeedingInFlight } from "./seedFlight";

/** Textos por transacción: una por texto costaba más que escribirlos. */
const SEED_BATCH = 50;

/** Los idiomas pedidos además del de la app, separados por comas. */
const LANGS_KEY = "essentials_langs";

/**
 * Lo que ya no va: los 858 artículos de antes (303 eran al azar y en inglés),
 * los cinco textos en inglés sobre la propia app, y los dos conjuntos
 * descargables, 1.000 y 4.000 artículos en inglés elegidos al azar.
 */
export const RETIRED_CORPUS_PACKS: readonly string[] = ["corpus-standard", "corpus-full"];
const RETIRED_PREFIXES = ["wiki-min-", "app-", ...RETIRED_CORPUS_PACKS.map((id) => `wiki-${id}-`)];

export interface SeedProgress {
  /** Textos nuevos puestos en esta corrida (no cuenta los ya hechos). */
  done: number;
  /** Textos que faltaban al empezar esta corrida. */
  total: number;
  /** Title of the document being indexed. */
  title: string;
}

// On globalThis rather than in the module: a dev hot reload re-runs this
// module while the previous run is still inserting. El vuelo en sí vive
// en seedFlight (la misma ranura de globalThis), para que retrieve
// pueda esperarlo sin importar este módulo entero.
const running = globalThis as { __nidoSeedListeners?: Set<(p: SeedProgress) => void> };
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

/** El idioma de la app y los que ya se usaron. */
async function wantedLangs(): Promise<EssentialsLang[]> {
  const { default: i18n } = await import("../i18n");
  const ui = toEssentialsLang(i18n.resolvedLanguage ?? i18n.language);
  const extra = (await getMetaValue(LANGS_KEY))?.split(",") ?? [];
  return [ui, ...ESSENTIALS_LANGS.filter((l) => l !== ui && extra.includes(l))];
}

/**
 * Se preguntó en un idioma cuya enciclopedia no está puesta: entra en segundo
 * plano. Esta pregunta se contesta con lo que hay (la búsqueda multilingüe
 * encuentra también en los otros); la siguiente ya la tiene.
 */
export async function ensureEssentials(lang: EssentialsLang): Promise<void> {
  if ((await wantedLangs()).includes(lang)) return;
  const extra = new Set((await getMetaValue(LANGS_KEY))?.split(",").filter(Boolean) ?? []);
  await setMetaValue(LANGS_KEY, [...extra.add(lang)].join(","));
  await (seedingInFlight() ?? Promise.resolve()).catch(() => {}); // silencio-justificado: quien lanzó esa siembra ya cuenta su fallo
  await seedKnowledgeBaseIfEmpty();
}

async function seedNow(): Promise<void> {
  // El ciclo de vida de ESTA corrida: si «Borrar todo» lo avanza a mitad, lo
  // que falta falla con DbLifecycleEndedError en vez de repoblar la base nueva.
  const opts: WriteOptions = { lifecycleEpoch: getDbEpoch() };
  await retire(opts);
  const modelSha256 = await getEmbeddingStamp();
  for (const lang of await wantedLangs()) await seedLang(lang, modelSha256, opts);
}

/** Quita, una vez, los textos y los ficheros de las versiones de antes. */
async function retire(opts: WriteOptions): Promise<void> {
  const db = await getDb();
  for (const prefix of RETIRED_PREFIXES) {
    const old = await db.getFirstAsync<{ chunk_id: string }>(
      "SELECT chunk_id FROM chunks WHERE collection_id IS NULL AND chunk_id >= ? AND chunk_id < ? LIMIT 1",
      [prefix, `${prefix.slice(0, -1)}.`], // «.» va detrás de «-» en el alfabeto de los ids
    );
    if (old) await deleteSeedPrefix(prefix, opts);
  }
  for (const pack of CORPUS_CATALOG) {
    if (!RETIRED_CORPUS_PACKS.includes(pack.id)) continue;
    await FileSystem.deleteAsync(`${FileSystem.documentDirectory}${pack.filename}`, { idempotent: true }).catch(() => {}); // silencio-justificado: un fichero que sobra; se reintenta en el próximo arranque
  }
}

/** «<versión>:<modelo>» cuando está entera; «~<versión>» mientras entra. */
async function seedLang(lang: EssentialsLang, modelSha256: string | null, opts: WriteOptions): Promise<void> {
  const key = `${ESSENTIALS_KEY}${lang}`;
  const mark = `${ESSENTIALS_ID}:${modelSha256}`;
  const state = (await getMetaValue(key)) ?? "";
  if (state === mark) return;
  const entries = await loadEssentials(lang);
  if (!entries) return; // Sin el fichero no hay nada que poner: el fallo ya está en el registro.
  const vectorAt = await loadEssentialVectors(lang, modelSha256);
  const rows = entries.map((e, at) => ({
    chunkId: essentialChunkId(lang, e.q),
    title: e.t,
    body: e.b,
    names: e.a,
    source: essentialSource(lang, e.t),
    at,
  }));
  const row = ({ at, ...r }: (typeof rows)[number]) => ({ ...r, vector: vectorAt?.(at) ?? null });

  if (state.startsWith(`${ESSENTIALS_ID}:`)) {
    // Los textos están; cambió el modelo de búsqueda.
    for (let i = 0; i < rows.length; i += SEED_BATCH) await replaceSeedVectors(rows.slice(i, i + SEED_BATCH).map(row), modelSha256, opts);
    await setMetaValue(key, mark, opts);
    return;
  }
  const prefix = `wiki-${lang}-`;
  if (state !== `~${ESSENTIALS_ID}`) {
    await deleteSeedPrefix(prefix, opts);
    await setMetaValue(key, `~${ESSENTIALS_ID}`, opts);
  }
  const db = await getDb();
  const have = new Set(
    (await db.getAllAsync<{ chunk_id: string }>("SELECT chunk_id FROM chunks WHERE collection_id IS NULL AND chunk_id LIKE ?", [`${prefix}%`])).map((r) => r.chunk_id),
  );
  const todo = rows.filter((r) => !have.has(r.chunkId));
  for (let i = 0; i < todo.length; i += SEED_BATCH) {
    const part = todo.slice(i, i + SEED_BATCH);
    await insertSeedChunks(part.map(row), modelSha256, opts);
    listeners.forEach((l) => l({ done: i + part.length, total: todo.length, title: part[part.length - 1].title }));
  }
  await setMetaValue(key, mark, opts);
}
