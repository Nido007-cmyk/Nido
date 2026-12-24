/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import * as SQLite from "expo-sqlite";
import * as FileSystem from "expo-file-system/legacy";
import { DbCloseError, closeOrThrow, closeOrWarn, createInFlight } from "../utils/closeOrWarn";
import { getDatabaseKeyHex } from "../privacy/keyManager";
import {
  assertDbHandleShape,
  DbLifecycleEndedError,
  deleteManagedDatabase,
  ensureEncryptedDatabase,
  getRestoreGate,
  getRekeyGate,
  getWipeGate,
  isDatabaseNotFoundError,
  SecureDbHandle,
} from "../security/secureDatabase";
import {
  KNOWLEDGE_DB_SCHEMA_VERSION,
  KnowledgeDbVersionError,
  checkFormatVersion,
} from "../security/formatVersion";
import { quantizeVectorInt8 } from "./pure";

/** Nombre pre-rebrand del fichero (era pre-rebrand "aoair"). Solo para migración y borrado. */
const LEGACY_DB_NAME = "aoair_knowledge.db";
const DB_NAME = "nido_knowledge.db";
/** Nombre del fichero de la base de conocimiento (lo necesita appReset para verificar el borrado). */
export const KNOWLEDGE_DB_NAME = DB_NAME;
/**
 * Fichero heredado pre-rebrand. Durante la transición, Clear All Data debe
 * borrarlo también por si la migración de fichero nunca llegó a ejecutarse.
 */
export const LEGACY_KNOWLEDGE_DB_NAME = LEGACY_DB_NAME;

/**
 * Sufijos gestionados junto al fichero principal: sidecars de SQLite,
 * temporal de migración y marcador .sqlcipher.
 */
const DB_FILE_SUFFIXES = ["", "-wal", "-shm", "-journal", ".migtmp", ".sqlcipher"];

function sqliteDir(): string {
  const doc = FileSystem.documentDirectory ?? "";
  return `${doc.replace(/\/$/, "")}/SQLite/`;
}

/**
 * Migración única del nombre de fichero pre-rebrand: si existe el fichero
 * heredado y aún no existe el nuevo, MUEVE (no copia) el fichero principal,
 * sus sidecars, el temporal de migración y el marcador .sqlcipher al nuevo
 * nombre. Así las instalaciones existentes conservan su índice sin un
 * re-embedding costoso en el dispositivo.
 *
 * El marcador se mueve tal cual: getMigrationState solo comprueba su
 * existencia, y aunque faltara, la sonda clasificaría la base movida como
 * "encrypted" (misma DEK del Keystore) y no intentaría re-migrarla.
 *
 * Best-effort: si algo falla, openAndMigrate crea una base nueva y el
 * fichero heredado queda para que Clear All Data lo elimine.
 */
export async function migrateLegacyKnowledgeDb(): Promise<void> {
  const dir = sqliteDir();
  try {
    const newMain = `${dir}${DB_NAME}`;
    if ((await FileSystem.getInfoAsync(newMain)).exists) return; // ya migrado o instalación nueva
    for (const suffix of DB_FILE_SUFFIXES) {
      const from = `${dir}${LEGACY_DB_NAME}${suffix}`;
      const to = `${dir}${DB_NAME}${suffix}`;
      try {
        if ((await FileSystem.getInfoAsync(from)).exists) {
          await FileSystem.moveAsync({ from, to });
        }
      } catch {
        /* best-effort por fichero */
      }
    }
  } catch {
    /* best-effort global */
  }
}

let dbPromise: Promise<SecureDbHandle> | null = null;

/**
 * Epoch del ciclo de vida de la base de conocimiento. resetDatabase() lo
 * incrementa. Cada writeTransaction captura el epoch al encolarse; cuando le
 * llega su turno solo se ejecuta si el epoch no cambió. Así, un write
 * encolado pero no iniciado antes de Clear All Data falla de forma explícita
 * (DbLifecycleEndedError) en vez de reabrir/repoblar la base ya borrada.
 *
 * La comprobación ocurre en el momento de ejecución (no solo al encolar),
 * así que ningún timing puede resucitar la base: el trabajo obsoleto nunca
 * llega a llamar a getDb().
 */
let dbEpoch = 0;
/**
 * Epoch para el que se creó el handle/promesa cacheado en `dbPromise`.
 * Junto con el post-chequeo de getDbForEpoch cierra el TOCTOU entre
 * "writer autorizado para el epoch N" y "adquisición del handle": si
 * resetDatabase() avanzó el ciclo de vida mientras se esperaba la apertura,
 * el handle obtenido (viejo o recién creado) se descarta sin usar.
 */
let dbOpenEpoch = -1;

/**
 * Generación actual del ciclo de vida de la base de conocimiento. Las
 * operaciones largas (seed del corpus, import de documentos) la capturan al
 * inicio y la propagan a cada write vía WriteOptions: si Clear All Data
 * avanza el ciclo a mitad de la operación, sus writes pendientes fallan con
 * DbLifecycleEndedError en vez de repoblar la base nueva con trabajo
 * obsoleto del ciclo anterior.
 */
export function getDbEpoch(): number {
  return dbEpoch;
}

/**
 * Época de CONTENIDO de `chunk_embeddings` (ESC-M1, porte de la
 * OPT-4′ de PC): avanza en cada camino que muta la tabla de
 * vectores, y solo en ellos. Es la versión de la que cuelga la
 * matriz residente de `vectorMatrix.ts`: una matriz construida
 * bajo la época N solo se sirve mientras la época vigente siga
 * siendo N.
 *
 * No confundir con `dbEpoch`: aquella es la época de ciclo de
 * vida (avanza solo en el borrado total y mata escritores
 * obsoletos); una importación, un borrado de colección o una
 * recuantización no son eventos de ciclo de vida y no la tocan.
 * Regla asentada por la prep de OPT-4′: ninguna pieza debe citar
 * `dbEpoch` como versión del contenido de `chunk_embeddings`.
 *
 * Los puntos de avance son los del censo de la prep de ESC-M1,
 * camino a camino, y todos viven en este fichero porque toda la
 * SQL que escribe en la tabla vive en este fichero: `insertChunk`
 * (al resolver, en sus dos ramas), `deleteSeedChunks` (al
 * resolver; sitio que PC no tiene), `deleteCustomCollection` (al
 * resolver), `deleteOrphanCollectionChunks` (cuando quitó algo),
 * `resetEmbeddingsForModel` (al resolver),
 * `insertEmbeddingForModel` (cuando almacenó),
 * `storeQuantizedVectorBatch` (cuando aplicó) y `resetDatabase`
 * (junto a `dbEpoch`). No avanzan, con su causa en la prep:
 * `insertChunkWithoutEmbedding` (ninguna fila de vector nace),
 * `sealVectorStorageInt8` (solo fija el sello de formato) y la
 * apertura (la matriz va ligada a la identidad del mango, que
 * nace con la apertura).
 */
let vectorEpoch = 0;

/** La época de contenido vigente de `chunk_embeddings`. */
export function getVectorEpoch(): number {
  return vectorEpoch;
}

/** Opciones de escritura: token de ciclo de vida de la operación origen. */
export interface WriteOptions {
  /**
   * Epoch capturado al inicio de una operación larga (seed/import). Por
   * defecto se usa el vigente al encolar el write (correcto para acciones
   * discretas del usuario).
   */
  lifecycleEpoch?: number;
}

/**
 * Opens (and lazily creates) the local knowledge base: an FTS5 virtual table
 * for lexical search plus a parallel table of vector embeddings for semantic
 * search. Entirely local - expo-sqlite is a native binding, no network.
 *
 * Lecturas del ciclo de vida actual: se ligan al epoch vigente en el momento
 * de la llamada. Las escrituras deben pasar por writeTransaction (guard de
 * ciclo de vida + serialización); ver getDbForEpoch.
 */
export function getDb(): Promise<SecureDbHandle> {
  return getDbForEpoch(dbEpoch);
}

/**
 * Adquisición de handle ligada a un epoch concreto (TOCTOU-hardened):
 *
 * 1. Pre-chequeo SÍNCRONO: si el epoch ya avanzó, se falla sin tocar nada.
 *    Entre este chequeo y el inicio de la apertura no hay ningún `await`:
 *    el hilo JS es cooperativo y resetDatabase() invalida el epoch también
 *    de forma síncrona al empezar, así que ningún reset puede colarse en
 *    ese tramo.
 * 2. Post-chequeo tras el `await`: si Clear All Data avanzó el epoch
 *    mientras se esperaba la apertura, el handle se descarta sin usar -
 *    nunca se escribe sobre un handle de un ciclo de vida ya terminado,
 *    ni sobre uno recién abierto para el ciclo nuevo por un writer obsoleto.
 *
 * Invariante: un writer planificado bajo el epoch N no puede adquirir un
 * handle usable después de que reset avance el ciclo de vida a N+1.
 */
async function getDbForEpoch(epoch: number): Promise<SecureDbHandle> {
  // Stage of a getDb() failure, for the log only. Until 0.1.16 this
  // instrumentation (2026-10-05, the "undefined is not a function" hunt, root
  // cause fixed in secureDatabase.ts) prepended "[seed-stage:…]" to the error
  // message, which then reached the user on screen. Now the error goes up
  // untouched and the stage is only written to the log.
  const dstage = async <T>(name: string, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      console.warn(`[db] getDb failed at stage ${name}: ${e instanceof Error ? e.message : String(e)}`);
      throw e;
    }
  };
  // Barrera de wipe (ver secureDatabase.getWipeGate): ni lecturas, ni
  // aperturas, ni DDL atraviesan un Clear All Data en curso; esperan a que
  // termine y actúan ya en el ciclo nuevo (o fallan si el wipe falló).
  const gate = await dstage("getWipeGate", async () => getWipeGate());
  if (gate) await gate;
  // Barrera de restauración (SP3-S1-N1): tampoco se abre la base
  // mientras una restauración la está reemplazando; la apertura
  // espera y cae ya sobre el fichero restaurado.
  const rgate = await dstage("getRestoreGate", async () => getRestoreGate());
  if (rgate) await rgate;
  // Barrera de rekey (S5): ninguna apertura atraviesa una rotación
  // de clave en curso (ver secureDatabase.getRekeyGate).
  const rekeyGate = getRekeyGate();
  if (rekeyGate) await rekeyGate;
  if (epoch !== dbEpoch) {
    throw new DbLifecycleEndedError(DB_NAME);
  }
  if (!dbPromise) {
    dbOpenEpoch = epoch;
    const fresh = dstage("openAndMigrate", async () => openAndMigrate());
    dbPromise = fresh;
    // No cachear un rechazo para siempre: si esta apertura falla, se limpia
    // el slot para que la próxima llamada reintente en vez de recibir una
    // promesa envenenada permanentemente. El error original sigue llegando
    // intacto a todos los que esperaban `fresh`.
    fresh.catch(() => {
      if (dbPromise === fresh) {
        dbPromise = null;
        dbOpenEpoch = -1;
      }
    });
  }
  const db = await dbPromise;
  if (epoch !== dbEpoch || epoch !== dbOpenEpoch) {
    throw new DbLifecycleEndedError(DB_NAME);
  }
  return db;
}

let writeChain: Promise<unknown> = Promise.resolve();
/** SN-3: las transacciones que ya tienen la conexión en la mano (ver closeDb estricto). */
const inFlight = createInFlight();
const STRICT_CLOSE_DRAIN_MS = 10_000;

/**
 * A transaction on the shared connection, run after any other one still in
 * progress. Two overlapping withTransactionAsync calls on one connection
 * fail with "cannot start a transaction within a transaction", and
 * withExclusiveTransactionAsync opens and closes a connection per call,
 * which crashed expo-sqlite natively after a few thousand inserts.
 */
export function writeTransaction(
  work: (db: SecureDbHandle) => Promise<void>,
  opts?: WriteOptions
): Promise<void> {
  // Epoch de la operación origen (seed/import lo capturan al inicio) o, por
  // defecto, el vigente al encolar. El guard compara en ejecución: el
  // trabajo obsoleto falla explícito aunque el epoch avanzara a mitad.
  const scheduledEpoch = opts?.lifecycleEpoch ?? dbEpoch;
  const run = writeChain.then(async () => {
    // Barrera de wipe: el writer del ciclo N+1 va DETRÁS del reset, nunca
    // concurrente con el borrado (ver getWipeGate). El trabajo del ciclo
    // anterior no necesita esperar: el guard de epoch lo invalida igual.
    const gate = getWipeGate();
    if (gate) await gate;
    // Barrera de restauración (SP3-S1-N1): el writer espera al
    // reemplazo como espera al wipe, por la misma razón.
    const rgate = getRestoreGate();
    if (rgate) await rgate;
    const rekeyGate = getRekeyGate();
    if (rekeyGate) await rekeyGate;
    // Lifecycle guard: si Clear All Data comenzó después de encolar este
    // write, fallar explícitamente en vez de reabrir/repoblar la base.
    // getDbForEpoch repite el chequeo de forma atómica con la adquisición
    // del handle (ver TOCTOU): el epoch capturado viaja hasta el handle.
    if (scheduledEpoch !== dbEpoch) {
      throw new DbLifecycleEndedError(DB_NAME);
    }
    const db = await getDbForEpoch(scheduledEpoch);
    await inFlight.run(() => db.withTransactionAsync(() => work(db)));
  });
  writeChain = run.catch(() => {});
  return run;
}

/**
 * Auditoría 0.1.146 (B-2): cierra la base de conocimiento sin borrarla,
 * para que «volver a la base anterior» reemplace un archivo sin conexión
 * abierta. Mismo cierre que el primer paso de resetDatabase (el ciclo de
 * vida se invalida antes de cualquier await); después la app se reinicia.
 */
export async function closeDb(opts: { strict?: boolean } = {}): Promise<void> {
  // SN-3: en modo estricto (rotar la clave, restaurar) se espera a la
  // transacción en curso antes de invalidar el ciclo, y si la conexión no
  // se deja cerrar se lanza DbCloseError con la conexión devuelta a la app
  // (ver closeDatabase en databaseManager.ts).
  if (opts.strict && !(await inFlight.drain(STRICT_CLOSE_DRAIN_MS))) {
    throw new DbCloseError("los documentos", new Error("una operación en curso no terminó a tiempo"));
  }
  dbEpoch += 1;
  const oldDbPromise = dbPromise;
  dbPromise = null;
  dbOpenEpoch = -1;
  // Una apertura que falló no deja nada que cerrar; el reemplazo atómico decide el resultado.
  const db = await oldDbPromise?.catch(() => null); // silencio-justificado: quien la pidió ya recibió ese error
  if (!db) return;
  if (!opts.strict) {
    await closeOrWarn(db, "los documentos");
    return;
  }
  try {
    await closeOrThrow(db, "los documentos", inFlight, { drainMs: STRICT_CLOSE_DRAIN_MS });
  } catch (e) {
    if (!dbPromise) {
      dbPromise = Promise.resolve(db);
      dbOpenEpoch = dbEpoch;
    }
    throw e;
  }
}

/**
 * Closes and deletes the on-disk database (chat history, the whole
 * knowledge base - bundled corpus, downloaded packs, and custom imported
 * collections all live in this one file) and clears the cached connection
 * so the next getDb() call creates a fresh one. Used by appReset.ts's
 * "Clear All Data" - not called during normal operation.
 *
 * Wipe-terminal semantics (GOAL 1 + R1/R2/TOCTOU):
 * 1. El epoch se invalida PRIMERO y de forma síncrona: cualquier write
 *    encolado pero aún no iniciado verá el cambio cuando le llegue su turno
 *    y fallará con DbLifecycleEndedError en vez de reabrir la base.
 * 2. El reset NO drena el trabajo en vuelo del ciclo anterior: debe poder
 *    completar aunque una transacción vieja siga abierta sobre el handle
 *    viejo. La terminalidad no depende del drenaje:
 *    a) el bump síncrono impide que el ciclo viejo adquiera NUEVOS handles
 *       (toda reapertura por path queda bloqueada por el guard de epoch);
 *    b) el borrado es unlink: las escrituras que el handle viejo haga vía
 *       su fd ya abierto van a un inodo sin path y no recrean el fichero;
 *    c) el cierre best-effort del handle viejo aborta/libera su transacción
 *       cuando el driver lo permite;
 *    d) checkGone (appReset) verifica la ausencia al final del wipe.
 * 3. El cierre del handle viejo es best-effort: la garantía del borrado
 *    viene de la eliminación de ficheros + la verificación checkGone en
 *    appReset, así que un fallo de close no debe abortar el wipe
 *    (consistente con memoryStore.clearMemoryDb).
 * 4. R1: borrar una base ausente (p. ej. el nombre heredado
 *    `aoair_knowledge.db` en instalaciones nuevas) es "ya limpio" y no
 *    aborta el wipe; cualquier otro error de borrado se propaga para que
 *    el wipe falle de forma honesta.
 * 5. TOCTOU: la adquisición del handle está ligada al epoch
 *    (getDbForEpoch): ningún reset puede colarse entre "writer autorizado"
 *    y "handle adquirido" de forma que permita mutación obsoleta.
 * 6. Writes del ciclo nuevo (epoch N+1) encolados durante el wipe: la
 *    cadena los ordena tras el trabajo viejo y su apertura pasa por
 *    getDbForEpoch con pre/post-chequeo. Si su apertura cae dentro de la
 *    ventana del borrado, el unlink sigue ganando (el path no reaparece
 *    por escrituras vía fd); el wipe permanece terminal y checkGone lo
 *    verifica de forma honesta.
 */
export async function resetDatabase(): Promise<void> {
  // Invalidar el ciclo de vida antes de cualquier await: a partir de aquí
  // ningún trabajo obsoleto puede reabrir la base.
  dbEpoch += 1;
  // ESC-M1: la época de contenido avanza en el mismo punto síncrono
  // que la de ciclo de vida, para que el invariante «todo camino que
  // muta la tabla avanza la época» no tenga excepciones que
  // memorizar. (La matriz además va ligada al mango, que el reset
  // anula: esto es la red, no la única cuerda.)
  vectorEpoch += 1;
  const oldDbPromise = dbPromise;
  dbPromise = null;
  dbOpenEpoch = -1;
  // Sin drenaje del trabajo en vuelo: el reset debe completar aunque una
  // transacción del ciclo anterior siga abierta (ver punto 2 del comentario).
  // El cierre best-effort aborta esa transacción cuando el driver lo permite;
  // la terminalidad la garantizan el bump síncrono + unlink + checkGone.
  const old = await oldDbPromise?.catch(() => null); // silencio-justificado: una apertura que falló no deja nada que cerrar
  if (old) await closeOrWarn(old, "los documentos");
  // Durante la transición se borran ambos nombres: si la migración de
  // fichero nunca llegó a ejecutarse, el fichero heredado seguiría ahí.
  for (const name of [DB_NAME, LEGACY_DB_NAME]) {
    try {
      await SQLite.deleteDatabaseAsync(name);
    } catch (err) {
      // R1: ausente = ya limpio. Cualquier otro fallo (fichero abierto,
      // E/S, permisos) aborta el wipe en vez de fingir éxito.
      if (!isDatabaseNotFoundError(err)) throw err;
    }
    try {
      await deleteManagedDatabase(name); // sidecars, temporal y marcador .sqlcipher, best-effort
    } catch {
      /* best-effort */
    }
  }
}

async function openAndMigrate(): Promise<SecureDbHandle> {
  // Misma clave Keystore que la base de memoria (ver keyManager).
  // En prod sin SecureStore lanza: fail-closed.
  // DIAGNOSTIC (2026-10-05): wrap each step to find "undefined is not a function".
  const ostage = async <T>(name: string, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      // Preserve original error type (instanceof checks in tests) — only
      // prepend the stage tag to the message.
      if (e instanceof Error) {
        e.message = `[seed-stage:getDb:openAndMigrate:${name}] ${e.message}`;
        throw e;
      }
      throw new Error(`[seed-stage:getDb:openAndMigrate:${name}] ${String(e)}`);
    }
  };
  const keyHex = await ostage("getDatabaseKeyHex", async () => getDatabaseKeyHex());
  // Antes de abrir: mueve el fichero heredado pre-rebrand si existe, para
  // conservar el índice sin re-embedding.
  await ostage("migrateLegacyKnowledgeDb", async () => migrateLegacyKnowledgeDb());
  // Apertura cifrada con migración plaintext→SQLCipher fail-closed.
  // H9-2026-10-06: tipar como SecureDbHandle (los 6 métodos reales), no
  // como SQLiteDatabase completo (~20 métodos): el cast amplio permitía
  // compilar llamadas a métodos que no existen en runtime.
  const db = (await ostage("ensureEncryptedDatabase", async () => ensureEncryptedDatabase(DB_NAME, "rag/db", {
    dekHex: keyHex,
  }))) as unknown as SecureDbHandle;

  // DIAGNOSTIC (2026-10-06): verificación explícita de que el handle
  // devuelto expone TODOS los métodos que openAndMigrate y el resto del
  // código llaman sobre él ANTES de usarlo. El build d830374 falló aquí
  // en el dispositivo físico con "undefined is not a function" sin etiqueta
  // de sub-stage (esta llamada está fuera de los ostage); el build bbfe047
  // pasó el check parcial de execAsync y luego falló en db.runAsync(:486),
  // que el wrapper SecureDbHandle no exponía. assertDbHandleShape verifica
  // los 6 métodos de la interfaz (execAsync, getAllAsync, getFirstAsync,
  // closeAsync, runAsync, withTransactionAsync). Cadena a confirmar en
  // Android: ensureEncryptedDatabase → DB handle → all methods available
  // → openAndMigrate → schema created.
  await ostage("handleShapeCheck", async () => {
    assertDbHandleShape(db, "ensureEncryptedDatabase (SecureDbHandle wrapper)");
  });

  // GOAL 2: si la inicialización del esquema falla (disco lleno, base
  // corrupta), no filtrar el handle nativo y no dejar la promesa cacheada
  // envenenada: getDb() la limpia al rechazar para que el próximo intento
  // reintente. El error original se relanza intacto; un fallo del close de
  // limpieza nunca lo enmascara. Sin fallback silencioso a otra base.
  try {
    await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
      chunk_id UNINDEXED,
      doc_id UNINDEXED,
      title,
      body
    );

    CREATE TABLE IF NOT EXISTS chunks (
      chunk_id TEXT PRIMARY KEY,
      doc_id TEXT NOT NULL,
      title TEXT,
      body TEXT NOT NULL,
      source TEXT
    );

    CREATE TABLE IF NOT EXISTS chunk_embeddings (
      chunk_id TEXT PRIMARY KEY REFERENCES chunks(chunk_id),
      -- embedding: el formato se autodescribe por la longitud de la fila
      -- (dim*4 B = float32 · dim B = int8, P-01 paso 1) y el lector sirve
      -- ambos; el sello meta 'embedding_storage_format' fija el formato
      -- de ESCRITURA vigente (ver el bloque P-01 junto a
      -- insertEmbeddingForModel).
      embedding BLOB NOT NULL,
      dim INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      summary TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES chat_sessions(id),
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      interrupted INTEGER NOT NULL DEFAULT 0,
      provenance TEXT,
      guide_chunk_id TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_chat_messages_session
      ON chat_messages(session_id, created_at);

    -- N-11 (2026-12-21): cuántos mensajes antiguos se quitaron de una
    -- conversación por el tope de tamaño, para decirlo en su sitio en vez
    -- de que desaparezcan en silencio. Tabla aditiva; no lleva texto.
    CREATE TABLE IF NOT EXISTS chat_trims (
      session_id TEXT PRIMARY KEY REFERENCES chat_sessions(id),
      removed INTEGER NOT NULL
    );

    -- One rating per assistant message (message_id is the primary key, not
    -- an auto-increment id) - a re-tap replaces the row via INSERT OR
    -- REPLACE rather than accumulating a history of rating changes; this
    -- app only needs "the user's current verdict on this answer," not an
    -- edit trail.
    CREATE TABLE IF NOT EXISTS answer_feedback (
      message_id TEXT PRIMARY KEY REFERENCES chat_messages(id),
      rating TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    -- AI-content reports (Google Play generative-AI policy, cierre Play
    -- tanda 2): one row per assistant message the user flagged with
    -- «Reportar». The mark is local only — it is never transmitted; the
    -- report itself travels only if the user reviews and sends the email
    -- draft the app prepares (src/ui/reportAnswer.ts). The mark lets the
    -- UI show the reported state after reopening the chat and gives the
    -- on-device filtering posture a persistent, auditable signal.
    CREATE TABLE IF NOT EXISTS answer_reports (
      message_id TEXT PRIMARY KEY REFERENCES chat_messages(id),
      created_at INTEGER NOT NULL
    );

    -- Phase 7 (docs/ADAPTIVE_ROUTING.md) - persistent, model-tagged
    -- execution telemetry, local/offline only, never transmitted. NEVER
    -- stores the user's prompt or the generated response text - this is
    -- engineering/debugging data (timing, model, task classification), not
    -- a copy of conversation history. reason_codes is a JSON-encoded
    -- string array (router.ts's RoutingPlan.reasonCodes), not a joined
    -- table, since it's small and read as a whole, never queried by
    -- individual code.
    CREATE TABLE IF NOT EXISTS execution_telemetry (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      model_id TEXT,
      task_type TEXT,
      adaptive_routing_used INTEGER NOT NULL DEFAULT 0,
      reason_codes TEXT,
      retrieval_used INTEGER,
      model_switches INTEGER,
      cross_message_model_switch INTEGER,
      model_residency TEXT,
      model_load_ms REAL,
      ttft_ms REAL,
      generation_latency_ms REAL,
      total_latency_ms REAL,
      tokens_generated INTEGER,
      tok_per_sec REAL,
      peak_rss_bytes INTEGER,
      outcome TEXT,
      error_message TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_execution_telemetry_created
      ON execution_telemetry(created_at DESC);

    -- 0.1.33: coste del pre-router por mensaje (ms) y adónde fue
    -- (router / model / notUnderstood / chat). Solo números: NUNCA el texto.
    CREATE TABLE IF NOT EXISTS router_samples (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER NOT NULL,
      classify_ms REAL NOT NULL,
      outcome TEXT NOT NULL,
      route TEXT,
      model_tool TEXT,
      retry TEXT
    );

    -- 0.1.39: registro OPCIONAL (apagado por defecto, meta
    -- 'router.keep_missed') de las frases que el router no reconoció.
    -- Es el único sitio de la telemetría que guarda texto: solo si el
    -- usuario lo enciende, máximo 50, y apagarlo lo borra.
    CREATE TABLE IF NOT EXISTS router_missed (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER NOT NULL,
      text TEXT NOT NULL,
      route TEXT NOT NULL,
      model_tool TEXT,
      retry TEXT,
      fallback TEXT
    );

    -- User-imported document collections (Settings > Knowledge Base >
    -- Import). Chunks from the bundled/downloaded corpus have no collection
    -- (collection_id IS NULL on the chunks table below) and are always
    -- searched; chunks belonging to a collection are only searched while
    -- that collection's "active" flag is on, so the user can toggle a
    -- custom pack off without deleting it.
    CREATE TABLE IF NOT EXISTS custom_collections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      source_filename TEXT,
      doc_count INTEGER NOT NULL DEFAULT 0,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      last_accessed INTEGER NOT NULL DEFAULT 0
    );

    -- C-06: identidad de los documentos importados. Una fila por
    -- documento que entró, con la huella SHA-256 de su contenido
    -- extraído (normalización v1 del importador): es el registro que
    -- impide que reimportar duplique en silencio. Tabla aditiva con
    -- IF NOT EXISTS (mismo patrón que router_missed): no mueve el
    -- schema_version de formato y muere con el fichero en el borrado
    -- total, sin filas nuevas que inventariar.
    CREATE TABLE IF NOT EXISTS custom_collection_docs (
      collection_id TEXT NOT NULL REFERENCES custom_collections(id),
      doc_id TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      file_name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'import',
      PRIMARY KEY (collection_id, doc_id)
    );
    CREATE INDEX IF NOT EXISTS idx_custom_collection_docs_fp
      ON custom_collection_docs(fingerprint);

    -- H-11: los avisos de importación persisten con su colección en
    -- vez de morir con la pantalla que los vio nacer. Una fila por
    -- (colección, fichero, razón); la escritura reemplaza por fichero
    -- (el desenlace nuevo de un fichero sustituye al viejo) y el
    -- borrado de la colección cascada dentro de su transacción.
    CREATE TABLE IF NOT EXISTS custom_collection_warnings (
      collection_id TEXT NOT NULL REFERENCES custom_collections(id),
      file_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      ocr_code TEXT,
      ocr_message TEXT,
      detail TEXT,
      previous_name TEXT,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (collection_id, file_name, reason)
    );
    -- L1 - contrato de versionado: cada apertura estampa y exige
    -- schema_version. major desconocido / ausente / corrupto → fail-closed
    -- con KnowledgeDbVersionError; nunca se opera sobre un esquema que no se
    -- entiende.
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);

  const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(chunks)`);
  if (!columns.some((c) => c.name === "collection_id")) {
    await db.execAsync(`ALTER TABLE chunks ADD COLUMN collection_id TEXT REFERENCES custom_collections(id)`);
  }

  // 0.1.39: vía de cada turno (route / model_tool / retry), aditivo: las
  // muestras anteriores quedan con NULL y el resumen no las cuenta.
  const routerColumns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(router_samples)`);
  for (const col of ["route", "model_tool", "retry"]) {
    if (!routerColumns.some((c) => c.name === col)) {
      await db.execAsync(`ALTER TABLE router_samples ADD COLUMN ${col} TEXT`);
    }
  }

  // 2026-10-30 (prueba física del dueño): la respuesta del asistente nace
  // como fila marcada «interrupted» al empezar la generación y la marca se
  // quita al terminar (chatHistory). Si el proceso muere a mitad, la marca
  // queda y el aviso sobrevive a la reapertura. Las instalaciones nuevas
  // tienen la columna por el CREATE TABLE; las existentes, por este ALTER.
  const msgColumns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(chat_messages)`);
  if (!msgColumns.some((c) => c.name === "interrupted")) {
    await db.execAsync(`ALTER TABLE chat_messages ADD COLUMN interrupted INTEGER NOT NULL DEFAULT 0`);
  }

  // CM-1 (auditoría completa 2026-12-06): la procedencia por frase se
  // calculaba pero no se guardaba; la insignia se perdía al reabrir la
  // conversación. Columna aditiva JSON, mismo patrón que `interrupted`:
  // las instalaciones nuevas la tienen por el CREATE TABLE; las
  // existentes, por este ALTER. Las filas viejas quedan con NULL
  // (sin procedencia conocida), nunca con una reconstruida.
  if (!msgColumns.some((c) => c.name === "provenance")) {
    await db.execAsync(`ALTER TABLE chat_messages ADD COLUMN provenance TEXT`);
  }

  // 0.1.159 (relevo): la guía de la que sale una respuesta, para que el
  // botón «Abrir la guía completa» siga ahí al reabrir la conversación.
  // Antes solo vivía en memoria. Columna aditiva, mismo patrón; las filas
  // viejas quedan con NULL (sin botón), nunca con una guía adivinada.
  if (!msgColumns.some((c) => c.name === "guide_chunk_id")) {
    await db.execAsync(`ALTER TABLE chat_messages ADD COLUMN guide_chunk_id TEXT`);
  }

  // Storage budget (upstream item 4, adapted): track last access for LRU eviction.
  // New installs get the column via CREATE TABLE; existing DBs get ALTER.
  const collColumns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(custom_collections)`);
  if (!collColumns.some((c) => c.name === "last_accessed")) {
    await db.execAsync(`ALTER TABLE custom_collections ADD COLUMN last_accessed INTEGER NOT NULL DEFAULT 0`);
    // Backfill: existing collections get created_at as their last access.
    await db.execAsync(`UPDATE custom_collections SET last_accessed = created_at WHERE last_accessed = 0`);
  }

  const schemaVer = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'schema_version';"
  );
  if (!schemaVer) {
    // Primera apertura de esta base (instalación nueva o base heredada sin
    // stamp): se estampa v1. Las bases creadas a partir de aquí ya la traen.
    await db.runAsync("INSERT INTO meta (key, value) VALUES ('schema_version', ?);", [
      String(KNOWLEDGE_DB_SCHEMA_VERSION),
    ]);
  } else {
    checkFormatVersion({
      formatId: "nido_knowledge.db",
      found: schemaVer.value,
      supportedMajor: KNOWLEDGE_DB_SCHEMA_VERSION,
      ErrorClass: KnowledgeDbVersionError,
    });
  }

  // R1-2026-10-06: verificar identidad del modelo de embeddings. Si cambió
  // el modelo, los vectores almacenados son inválidos (dim distinta o
  // pesos distintos → scores basura silenciosos). Fail-closed con mensaje
  // claro en vez de degradación silenciosa.
  //
  // Búsqueda multilingüe (0.2.0): el modelo esperado es el ACTIVO (Ajustes),
  // no siempre el requerido. El cambio de modelo se hace por un camino
  // explícito (embeddingSwitch.ts → resetEmbeddingsForModel), que borra los
  // vectores y re-sella en la misma transacción.
  const expectedSha = await activeEmbeddingSha256();
  const storedModel = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'embedding_model_sha256';"
  );
  // R1-2026-10-06: si no hay stamp (base nueva o fixture de test sin el
  // campo), se estampa sin fallar. Solo se falla si hay un valor distinto.
  if (!storedModel?.value) {
    await db.runAsync("INSERT OR REPLACE INTO meta (key, value) VALUES ('embedding_model_sha256', ?);", [expectedSha]);
  } else if (storedModel.value !== expectedSha) {
    // Sin ningún vector guardado no hay nada que el modelo anterior haya
    // calculado: re-sellar es seguro (p. ej. un cambio de modelo
    // interrumpido entre el borrado de vectores y el ajuste activo). Con
    // vectores de otro modelo se sigue fallando cerrado, como siempre.
    const vectors = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM chunk_embeddings;");
    // Vectors of ANOTHER CATALOG model (e.g. a backup made before switching
    // search models, or Settings lost while the base survived): they are
    // known to be invalid here, so they're dropped and rebuilt in the
    // background (reembed.ts) — never scored against the wrong model. An
    // unknown stamp still fails closed.
    const knownModels = await catalogEmbeddingShas();
    const storedIsKnown = knownModels.includes(storedModel.value) && knownModels.includes(expectedSha);
    if ((vectors?.n ?? 0) === 0 || storedIsKnown) {
      await db.withTransactionAsync(async () => {
        await db.runAsync("DELETE FROM chunk_embeddings;");
        await db.runAsync("INSERT OR REPLACE INTO meta (key, value) VALUES ('embedding_model_sha256', ?);", [expectedSha]);
      });
    } else {
      try {
        await db.closeAsync();
      } catch {
        /* el error original es lo que importa */
      }
      throw new KnowledgeDbVersionError(
        storedModel.value,
        `modelo de embeddings cambió (actual: ${expectedSha.slice(0, 12)}…). Se requiere re-indexar la base de conocimiento.`
      );
    }
  }
  } catch (err) {
    try {
      await db.closeAsync();
    } catch {
      /* el error original es lo que importa; la limpieza no lo enmascara */
    }
    throw err;
  }

  return db;
}

export interface ChunkRecord {
  chunkId: string;
  docId: string;
  title: string;
  body: string;
  source?: string;
  /** Set for chunks from a user-imported collection; omitted for the bundled/downloaded corpus. */
  collectionId?: string;
  /** L-16 (gemela de R15 H-5): el nombre de esa colección, para que la cita la nombre al colisionar títulos. */
  collectionName?: string;
}

export async function insertChunk(
  chunk: ChunkRecord,
  embedding: Float32Array,
  opts?: WriteOptions & {
    /**
     * Model that computed `embedding`. When given, the vector is stored only
     * if the base is still stamped for that model; otherwise the chunk is
     * stored without it (keyword search works, reembed.ts adds the vector).
     * Protects against a model switch landing between embed and insert.
     */
    modelSha256?: string | null;
  }
): Promise<void> {
  await writeTransaction(async (txn) => {
    if (opts?.modelSha256) {
      const stamp = await txn.getFirstAsync<{ value: string }>(
        "SELECT value FROM meta WHERE key = 'embedding_model_sha256';"
      );
      if (stamp?.value !== opts.modelSha256) {
        await txn.runAsync(
          `INSERT OR REPLACE INTO chunks (chunk_id, doc_id, title, body, source, collection_id) VALUES (?, ?, ?, ?, ?, ?)`,
          [chunk.chunkId, chunk.docId, chunk.title, chunk.body, chunk.source ?? null, chunk.collectionId ?? null]
        );
        await txn.runAsync(
          `INSERT OR REPLACE INTO chunks_fts (chunk_id, doc_id, title, body) VALUES (?, ?, ?, ?)`,
          [chunk.chunkId, chunk.docId, chunk.title, chunk.body]
        );
        await txn.runAsync(`DELETE FROM chunk_embeddings WHERE chunk_id = ?`, [chunk.chunkId]);
        return;
      }
    }
    await txn.runAsync(
      `INSERT OR REPLACE INTO chunks (chunk_id, doc_id, title, body, source, collection_id) VALUES (?, ?, ?, ?, ?, ?)`,
      [chunk.chunkId, chunk.docId, chunk.title, chunk.body, chunk.source ?? null, chunk.collectionId ?? null]
    );
    await txn.runAsync(
      `INSERT OR REPLACE INTO chunks_fts (chunk_id, doc_id, title, body) VALUES (?, ?, ?, ?)`,
      [chunk.chunkId, chunk.docId, chunk.title, chunk.body]
    );
    // P-01 paso 1: con el sello en int8 la escritura cuantiza al
    // almacenar; en float32 los bytes son exactamente los de siempre.
    const format = await readVectorStorageFormat(txn);
    const bytes =
      format === "int8" ? quantizeVectorInt8(embedding) : new Uint8Array(embedding.buffer);
    await txn.runAsync(
      `INSERT OR REPLACE INTO chunk_embeddings (chunk_id, embedding, dim) VALUES (?, ?, ?)`,
      [chunk.chunkId, bytes, embedding.length]
    );
  }, opts);
  // ESC-M1: las dos ramas de esta función mutan la tabla de vectores
  // (la rama de sello ajeno BORRA el vector del trozo): la época de
  // contenido avanza al resolver la transacción.
  vectorEpoch += 1;
}

/** Qué hay puesto de la enciclopedia que trae la app, por idioma: «essentials.es» → versión y modelo de búsqueda (seedCorpus.ts). */
export const ESSENTIALS_KEY = "essentials.";

export interface SeedRow {
  chunkId: string;
  title: string;
  body: string;
  source?: string;
  /** Los otros nombres del tema: se busca por ellos, no se enseñan. */
  names?: readonly string[];
  /** El vector que trae la app, en int8 (el lector distingue cada fila por su tamaño), o null: lo pondrá reembed.ts. */
  vector: Uint8Array | null;
}

const marks = (rows: number, columns: number) => Array(rows).fill(`(${Array(columns).fill("?").join(",")})`).join(",");

/** El sello del modelo, dentro de la transacción: un vector solo entra en la base de su modelo. */
async function stampedFor(txn: SecureDbHandle, modelSha256: string | null): Promise<boolean> {
  const stamp = await txn.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'embedding_model_sha256';");
  return modelSha256 !== null && stamp?.value === modelSha256;
}

/** Un lote de textos del corpus que faltaban, con su vector si la app lo trae. Una transacción. */
export async function insertSeedChunks(rows: readonly SeedRow[], modelSha256: string | null, opts?: WriteOptions): Promise<void> {
  if (rows.length === 0) return;
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT OR REPLACE INTO chunks (chunk_id, doc_id, title, body, source, collection_id) VALUES ${marks(rows.length, 6)}`,
      rows.flatMap((r) => [r.chunkId, r.chunkId, r.title, r.body, r.source ?? null, null])
    );
    await txn.runAsync(
      `INSERT INTO chunks_fts (chunk_id, doc_id, title, body) VALUES ${marks(rows.length, 4)}`,
      // El título de la tabla de búsqueda lleva detrás los otros nombres, uno por línea.
      rows.flatMap((r) => [r.chunkId, r.chunkId, [r.title, ...(r.names ?? [])].join("\n"), r.body])
    );
    const known = rows.filter((r) => r.vector !== null);
    if (known.length > 0 && (await stampedFor(txn, modelSha256))) {
      await txn.runAsync(
        `INSERT OR REPLACE INTO chunk_embeddings (chunk_id, embedding, dim) VALUES ${marks(known.length, 3)}`,
        known.flatMap((r) => [r.chunkId, r.vector!, r.vector!.length])
      );
    }
  }, opts);
  vectorEpoch += 1;
}

/**
 * Pone el vector que trae la app en textos ya guardados, solo si el texto es
 * EXACTAMENTE el que se calculó. Los que la app no trae pierden el suyo: se
 * vuelven a calcular en segundo plano.
 */
export async function replaceSeedVectors(rows: readonly SeedRow[], modelSha256: string | null, opts?: WriteOptions): Promise<void> {
  if (rows.length === 0) return;
  await writeTransaction(async (txn) => {
    if (!(await stampedFor(txn, modelSha256))) return;
    for (const r of rows) {
      await txn.runAsync(`DELETE FROM chunk_embeddings WHERE chunk_id = ?`, [r.chunkId]);
      if (!r.vector) continue;
      await txn.runAsync(
        `INSERT INTO chunk_embeddings (chunk_id, embedding, dim)
         SELECT chunk_id, ?, ? FROM chunks WHERE chunk_id = ? AND title = ? AND body = ? AND collection_id IS NULL`,
        [r.vector, r.vector.length, r.chunkId, r.title, r.body]
      );
    }
  }, opts);
  vectorEpoch += 1;
}

/**
 * Borra de una vez los textos de la app cuyo id empieza por `prefix`. En una
 * sola pasada: chunk_id no está indexado en la tabla de búsqueda, y borrar
 * 5.000 filas de una en una la recorría 5.000 veces.
 * Nunca toca colecciones importadas por el usuario.
 */
export async function deleteSeedPrefix(prefix: string, opts?: WriteOptions): Promise<void> {
  const like = `${prefix.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  await writeTransaction(async (txn) => {
    const mine = `SELECT chunk_id FROM chunks WHERE collection_id IS NULL AND chunk_id LIKE ? ESCAPE '\\'`;
    await txn.runAsync(`DELETE FROM chunk_embeddings WHERE chunk_id IN (${mine})`, [like]);
    await txn.runAsync(`DELETE FROM chunks_fts WHERE chunk_id IN (${mine})`, [like]);
    await txn.runAsync(`DELETE FROM chunks WHERE collection_id IS NULL AND chunk_id LIKE ? ESCAPE '\\'`, [like]);
  }, opts);
  // ESC-M1: la barrida borra vectores: la época avanza al resolver
  // (con la lista vacía la función ya salió arriba sin tocar nada).
  // Es el sitio del censo que PC no tiene.
  vectorEpoch += 1;
}

/**
 * Inserts a chunk WITHOUT a vector embedding (FTS-only). Used when the
 * native embedding engine is unavailable in the build — the document is
 * still searchable via full-text search; only semantic vector search is
 * degraded. This keeps setup from blocking on a native JSI issue.
 */
export async function insertChunkWithoutEmbedding(
  chunk: ChunkRecord,
  opts?: WriteOptions
): Promise<void> {
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT OR REPLACE INTO chunks (chunk_id, doc_id, title, body, source, collection_id) VALUES (?, ?, ?, ?, ?, ?)`,
      [chunk.chunkId, chunk.docId, chunk.title, chunk.body, chunk.source ?? null, chunk.collectionId ?? null]
    );
    await txn.runAsync(
      `INSERT OR REPLACE INTO chunks_fts (chunk_id, doc_id, title, body) VALUES (?, ?, ?, ?)`,
      [chunk.chunkId, chunk.docId, chunk.title, chunk.body]
    );
    // Deliberately no chunk_embeddings row — vector search will skip it.
  }, opts);
}

async function catalogEmbeddingShas(): Promise<string[]> {
  const { MODEL_CATALOG } = await import("../models/manifest");
  return MODEL_CATALOG.filter((m) => m.kind === "embedding").map((m) => m.sha256);
}

/**
 * SHA-256 of the embedding model the user has active (Settings), falling
 * back to the catalog's required one. This is what the knowledge base must
 * be stamped with.
 */
async function activeEmbeddingSha256(): Promise<string> {
  const { MODEL_CATALOG } = await import("../models/manifest");
  const required = MODEL_CATALOG.find((m) => m.kind === "embedding" && m.required);
  let activeId: string | null = null;
  try {
    const { getActiveModelId } = await import("../models/settings");
    activeId = await getActiveModelId("embedding");
  } catch {
    /* settings unreadable: the required model, as before */
  }
  const active = activeId ? MODEL_CATALOG.find((m) => m.kind === "embedding" && m.id === activeId) : undefined;
  return (active ?? required)?.sha256 ?? "unknown";
}

/**
 * The explicit embedding-model switch: every stored vector is dropped and
 * the base is re-stamped with the new model, in ONE transaction. Text and
 * keyword search are untouched; vectors are rebuilt afterwards by
 * reembed.ts. Never call this without also making `sha256` the active model.
 */
export async function resetEmbeddingsForModel(sha256: string, opts?: WriteOptions): Promise<void> {
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error(`invalid embedding model sha256: ${sha256}`);
  await writeTransaction(async (txn) => {
    await txn.runAsync(`DELETE FROM chunk_embeddings`);
    await txn.runAsync("INSERT OR REPLACE INTO meta (key, value) VALUES ('embedding_model_sha256', ?);", [sha256]);
    // La enciclopedia sigue puesta; sus vectores son de otro modelo (seedCorpus.ts los cambia).
    await txn.runAsync("UPDATE meta SET value = replace(value, substr(value, instr(value, ':')), ':') WHERE key LIKE ? AND instr(value, ':') > 0;", [`${ESSENTIALS_KEY}%`]);
  }, opts);
  // ESC-M1: el cambio de modelo vacía la tabla: la época de contenido
  // avanza al resolver, y ninguna puntuación vieja se sirve después.
  vectorEpoch += 1;
}

/** The model the stored vectors belong to (meta stamp), or null. */
export async function getEmbeddingStamp(): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'embedding_model_sha256';");
  return row?.value ?? null;
}

/** Trozos importados con vector y más de `minChars` caracteres, por orden de id a partir de `after`. */
export async function listLongChunksWithVector(
  minChars: number,
  after: string,
  limit: number
): Promise<Array<{ chunkId: string; title: string; body: string }>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ chunk_id: string; title: string | null; body: string }>(
    `SELECT c.chunk_id, c.title, c.body FROM chunks c JOIN chunk_embeddings e ON e.chunk_id = c.chunk_id
     WHERE c.collection_id IS NOT NULL AND length(coalesce(c.title, '')) + length(c.body) > ? AND c.chunk_id > ?
     ORDER BY c.chunk_id LIMIT ?`,
    [minChars, after, limit]
  );
  return rows.map((r) => ({ chunkId: r.chunk_id, title: r.title ?? "", body: r.body }));
}

/** Quita vectores que no valen: reembed.ts los vuelve a calcular. El texto no se toca. */
export async function deleteChunkVectors(ids: readonly string[], opts?: WriteOptions): Promise<void> {
  if (ids.length === 0) return;
  await writeTransaction(async (txn) => {
    await txn.runAsync(`DELETE FROM chunk_embeddings WHERE chunk_id IN (${ids.map(() => "?").join(",")})`, [...ids]);
  }, opts);
  vectorEpoch += 1;
}

/** Chunks with no vector yet (new model, or indexed while embeddings were unavailable). */
export async function listChunksWithoutEmbedding(
  limit: number
): Promise<Array<{ chunkId: string; title: string; body: string }>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ chunk_id: string; title: string | null; body: string }>(
    `SELECT c.chunk_id, c.title, c.body FROM chunks c
     LEFT JOIN chunk_embeddings e ON e.chunk_id = c.chunk_id
     WHERE e.chunk_id IS NULL ORDER BY c.rowid LIMIT ?`,
    [limit]
  );
  return rows.map((r) => ({ chunkId: r.chunk_id, title: r.title ?? "", body: r.body }));
}

export async function countChunkVectors(): Promise<{ chunks: number; withVector: number }> {
  const db = await getDb();
  const c = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM chunks;");
  const e = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM chunk_embeddings e JOIN chunks c ON c.chunk_id = e.chunk_id;"
  );
  return { chunks: c?.n ?? 0, withVector: e?.n ?? 0 };
}

/**
 * Stores a re-computed vector only if the base is still stamped with the
 * model that computed it and the chunk still exists. Returns false when the
 * model changed meanwhile (the caller stops), so a vector from one model can
 * never land in a base stamped for another.
 */
export async function insertEmbeddingForModel(
  chunkId: string,
  embedding: Float32Array,
  modelSha256: string,
  opts?: WriteOptions
): Promise<boolean> {
  let stored = false;
  await writeTransaction(async (txn) => {
    const stamp = await txn.getFirstAsync<{ value: string }>(
      "SELECT value FROM meta WHERE key = 'embedding_model_sha256';"
    );
    if (stamp?.value !== modelSha256) return;
    // P-01 paso 1: el mismo sello de formato que en insertChunk — con
    // int8 se cuantiza al almacenar; en float32, los bytes de siempre.
    const format = await readVectorStorageFormat(txn);
    const bytes =
      format === "int8"
        ? quantizeVectorInt8(embedding)
        : new Uint8Array(embedding.buffer, embedding.byteOffset, embedding.byteLength);
    await txn.runAsync(
      `INSERT OR REPLACE INTO chunk_embeddings (chunk_id, embedding, dim)
       SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM chunks WHERE chunk_id = ?)`,
      [chunkId, bytes, embedding.length, chunkId]
    );
    stored = true;
  }, opts);
  // ESC-M1: cuando almacenó, la época de contenido avanza
  // (conservador, como en PC: `stored` se pone con el sello en regla
  // aunque la fila del trozo no exista y el INSERT…SELECT no escriba;
  // un avance de más cuesta una reconstrucción perezosa, nunca una
  // puntuación vieja).
  if (stored) vectorEpoch += 1;
  return stored;
}

// ---------------------------------------------------------------------------
// P-01 paso 1 · Formato de almacenamiento de los vectores (sello en meta)
//
// Dos formatos conviven y el lector (semanticSearch, retrieve.ts) los
// sirve sin distinguir la tabla: float32 (dim*4 B por fila, el histórico)
// e int8 (dim B por fila, la cuarta parte). Cada fila LEÍDA se
// autodescribe por su longitud; el sello meta 'embedding_storage_format'
// fija solo el formato de ESCRITURA: ausente = float32. Los dos únicos
// productores (insertChunk, insertEmbeddingForModel) leen el sello
// DENTRO de su transacción y cuantizan al almacenar cuando dice int8.
// La migración de lo ya almacenado vive en vectorFormatMigration.ts y
// usa las piezas de abajo; al drenar el último float32, el sello se
// voltea a int8 y las escrituras nuevas nacen ya cuantizadas.
// ---------------------------------------------------------------------------

/** Clave meta del sello de formato de escritura de vectores. */
export const VECTOR_STORAGE_FORMAT_KEY = "embedding_storage_format";

export type VectorStorageFormat = "float32" | "int8";

/** El sello dentro de una transacción/handle dado; ausente = float32. */
async function readVectorStorageFormat(db: SecureDbHandle): Promise<VectorStorageFormat> {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = ?;",
    [VECTOR_STORAGE_FORMAT_KEY]
  );
  return row?.value === "int8" ? "int8" : "float32";
}

/** El formato de ESCRITURA vigente (el de lectura se autodescribe por fila). */
export async function getVectorStorageFormat(): Promise<VectorStorageFormat> {
  const db = await getDb();
  return readVectorStorageFormat(db);
}

/**
 * Filas aún en float32: el progreso de la migración ES este conteo (una
 * fila es float32 si su longitud es dim*4; convertida mide dim).
 */
export async function countFloat32VectorRows(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM chunk_embeddings WHERE length(embedding) = dim * 4;"
  );
  return row?.n ?? 0;
}

/** Un lote de filas float32 por convertir, en orden estable de fila. */
export async function listFloat32VectorBatch(
  limit: number
): Promise<Array<{ chunkId: string; embedding: Uint8Array; dim: number }>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ chunk_id: string; embedding: Uint8Array; dim: number }>(
    `SELECT chunk_id, embedding, dim FROM chunk_embeddings
     WHERE length(embedding) = dim * 4 ORDER BY rowid LIMIT ?`,
    [limit]
  );
  return rows.map((r) => ({ chunkId: r.chunk_id, embedding: r.embedding, dim: r.dim }));
}

/**
 * Aplica un lote ya cuantizado en UNA transacción que revalida DENTRO el
 * sello de modelo que la migración capturó para ese lote: si un cambio
 * de modelo (resetEmbeddingsForModel) aterrizó entretanto, no escribe
 * nada y devuelve false — y como el reset borra todas las filas, la
 * migración simplemente termina, sin filas y sin error. Cada UPDATE
 * exige que la fila siga en float32: lo ya convertido no se re-convierte
 * (idempotencia por construcción, no por memoria del proceso).
 */
export async function storeQuantizedVectorBatch(
  updates: Array<{ chunkId: string; bytes: Uint8Array }>,
  expectedModelSha256: string | null,
  opts?: WriteOptions
): Promise<boolean> {
  let applied = false;
  await writeTransaction(async (txn) => {
    const stamp = await txn.getFirstAsync<{ value: string }>(
      "SELECT value FROM meta WHERE key = 'embedding_model_sha256';"
    );
    if ((stamp?.value ?? null) !== expectedModelSha256) return;
    for (const u of updates) {
      await txn.runAsync(
        `UPDATE chunk_embeddings SET embedding = ?
         WHERE chunk_id = ? AND length(embedding) = dim * 4`,
        [u.bytes, u.chunkId]
      );
    }
    applied = true;
  }, opts);
  // ESC-M1: los bytes nuevos puntúan distinto (coseno int8 contra
  // float32): cuando el lote aplicó, la época de contenido avanza y
  // la matriz residente se reconstruye sobre los bytes nuevos.
  if (applied) vectorEpoch += 1;
  return applied;
}

/**
 * Cierra la migración: con el modelo intacto y el conteo de float32 en
 * cero — recontado DENTRO de la misma transacción — fija el sello de
 * escritura en int8. Devuelve false (sin tocar nada) si el modelo cambió
 * o queda alguna fila float32.
 */
export async function sealVectorStorageInt8(
  expectedModelSha256: string | null,
  opts?: WriteOptions
): Promise<boolean> {
  let sealed = false;
  await writeTransaction(async (txn) => {
    const stamp = await txn.getFirstAsync<{ value: string }>(
      "SELECT value FROM meta WHERE key = 'embedding_model_sha256';"
    );
    if ((stamp?.value ?? null) !== expectedModelSha256) return;
    const left = await txn.getFirstAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM chunk_embeddings WHERE length(embedding) = dim * 4;"
    );
    if ((left?.n ?? 0) !== 0) return;
    await txn.runAsync("INSERT OR REPLACE INTO meta (key, value) VALUES (?, 'int8');", [
      VECTOR_STORAGE_FORMAT_KEY,
    ]);
    sealed = true;
  }, opts);
  return sealed;
}

export interface CustomCollection {
  id: string;
  name: string;
  sourceFilename: string | null;
  docCount: number;
  chunkCount: number;
  sizeBytes: number;
  active: boolean;
  createdAt: number;
  lastAccessed: number;
}

export async function listCustomCollections(): Promise<CustomCollection[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    source_filename: string | null;
    doc_count: number;
    chunk_count: number;
    size_bytes: number;
    active: number;
    created_at: number;
    last_accessed: number;
  }>(`SELECT * FROM custom_collections ORDER BY created_at DESC`);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    sourceFilename: r.source_filename,
    docCount: r.doc_count,
    chunkCount: r.chunk_count,
    sizeBytes: r.size_bytes,
    active: r.active === 1,
    createdAt: r.created_at,
    lastAccessed: r.last_accessed,
  }));
}

export async function createCustomCollection(
  collection: Omit<CustomCollection, "active" | "createdAt" | "lastAccessed">,
  opts?: WriteOptions
): Promise<void> {
  // R2: por el ciclo de vida guardado + serializado: un import obsoleto no
  // puede recrear la colección tras Clear All Data.
  const now = Date.now();
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT INTO custom_collections (id, name, source_filename, doc_count, chunk_count, size_bytes, active, created_at, last_accessed)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        collection.id,
        collection.name,
        collection.sourceFilename,
        collection.docCount,
        collection.chunkCount,
        collection.sizeBytes,
        now,
        now,
      ]
    );
  }, opts);
}

export async function setCustomCollectionActive(id: string, active: boolean): Promise<void> {
  // R2: ver createCustomCollection.
  await writeTransaction(async (txn) => {
    await txn.runAsync(`UPDATE custom_collections SET active = ? WHERE id = ?`, [active ? 1 : 0, id]);
  });
}

/**
 * T-03 de la 0.1.99 (M-32): cuánto ocupa de verdad una colección en
 * la base — el texto de sus chunks (título + cuerpo en bytes UTF-8),
 * la copia de ese texto en el índice FTS y los blobs de sus
 * vectores. Es la medida que alimenta custom_collections.size_bytes
 * de las colecciones importadas desde esta versión; antes se
 * guardaba la suma de los tamaños de los ficheros fuente del
 * selector, que no dice nada de lo almacenado: un PDF escaneado de
 * 100 MB aporta casi nada de texto, y un .txt breve aporta sus
 * chunks y, sobre todo, sus embeddings (que no contaban).
 */
export async function measureCollectionStoredBytes(collectionId: string): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT
       (SELECT COALESCE(SUM(COALESCE(LENGTH(CAST(title AS BLOB)), 0) + COALESCE(LENGTH(CAST(body AS BLOB)), 0)), 0)
          FROM chunks WHERE collection_id = ?) +
       (SELECT COALESCE(SUM(COALESCE(LENGTH(CAST(f.title AS BLOB)), 0) + COALESCE(LENGTH(CAST(f.body AS BLOB)), 0)), 0)
          FROM chunks_fts f JOIN chunks c ON c.chunk_id = f.chunk_id WHERE c.collection_id = ?) +
       (SELECT COALESCE(SUM(LENGTH(e.embedding)), 0)
          FROM chunk_embeddings e JOIN chunks c ON c.chunk_id = e.chunk_id WHERE c.collection_id = ?)
       AS total`,
    [collectionId, collectionId, collectionId]
  );
  return Number(row?.total ?? 0);
}

export async function deleteCustomCollection(id: string): Promise<void> {
  await writeTransaction(async (txn) => {
    const rows = await txn.getAllAsync<{ chunk_id: string }>(
      `SELECT chunk_id FROM chunks WHERE collection_id = ?`,
      [id]
    );
    for (const r of rows) {
      await txn.runAsync(`DELETE FROM chunks WHERE chunk_id = ?`, [r.chunk_id]);
      await txn.runAsync(`DELETE FROM chunks_fts WHERE chunk_id = ?`, [r.chunk_id]);
      await txn.runAsync(`DELETE FROM chunk_embeddings WHERE chunk_id = ?`, [r.chunk_id]);
    }
    // H-11/C-06: los avisos y las huellas de la colección mueren con
    // ella, dentro de la misma transacción — un aviso sin colección
    // sería un huérfano y una huella sin colección bloquearía para
    // siempre la reimportación de un documento que ya no está.
    await txn.runAsync(`DELETE FROM custom_collection_warnings WHERE collection_id = ?`, [id]);
    await txn.runAsync(`DELETE FROM custom_collection_docs WHERE collection_id = ?`, [id]);
    await txn.runAsync(`DELETE FROM custom_collections WHERE id = ?`, [id]);
  });
  // ESC-M1: el borrado quitó los vectores de la colección: la época
  // de contenido avanza al resolver.
  vectorEpoch += 1;
}

/**
 * Auditoría completa 2026-10-31 (F3-17): trozos cuya colección no
 * existe. La importación inserta los trozos primero y crea la fila de
 * la colección al final; su catch limpia si el error ocurre en vida,
 * pero si el proceso muere a mitad quedan trozos con un collection_id
 * sin fila: invisibles en búsqueda y en la lista, fuera del
 * presupuesto de almacenamiento (que suma colecciones) y sin ruta de
 * borrado, porque deleteCustomCollection parte de la fila. Esta
 * barrida los elimina con la misma limpieza por trozo (fts y
 * embeddings incluidos). Devuelve cuántos trozos se quitaron.
 */
export async function deleteOrphanCollectionChunks(
  opts?: WriteOptions & {
    /**
     * Colecciones vivas cuya fila aún no existe porque su importación
     * está en vuelo (documentImporter las registra antes de insertar):
     * sus trozos no son huérfanos y la barrida no debe tocarlos. Sin
     * esta exclusión, la barrida de una segunda importación se comía
     * los trozos en vuelo de la primera (sonda del carril F-REV).
     */
    excludeCollectionIds?: readonly string[];
  },
): Promise<number> {
  let removed = 0;
  const excluded = opts?.excludeCollectionIds ?? [];
  const exclusion =
    excluded.length > 0
      ? `AND collection_id NOT IN (${excluded.map(() => "?").join(", ")})`
      : "";
  await writeTransaction(async (txn) => {
    const rows = await txn.getAllAsync<{ chunk_id: string }>(
      `SELECT chunk_id FROM chunks WHERE collection_id IS NOT NULL
        AND collection_id NOT IN (SELECT id FROM custom_collections) ${exclusion}`,
      [...excluded],
    );
    for (const r of rows) {
      await txn.runAsync(`DELETE FROM chunks WHERE chunk_id = ?`, [r.chunk_id]);
      await txn.runAsync(`DELETE FROM chunks_fts WHERE chunk_id = ?`, [r.chunk_id]);
      await txn.runAsync(`DELETE FROM chunk_embeddings WHERE chunk_id = ?`, [r.chunk_id]);
      removed++;
    }
  }, opts);
  // ESC-M1: la barrida solo muta la tabla cuando quitó algo; sin
  // retiradas no hay época nueva ni reconstrucción.
  if (removed > 0) vectorEpoch += 1;
  return removed;
}

export async function getCollectionDocs(
  id: string
): Promise<Array<{ title: string; source: string; body: string }>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ title: string; body: string; source: string | null }>(
    `SELECT DISTINCT title, body, source FROM chunks WHERE collection_id = ? ORDER BY chunk_id`,
    [id]
  );
  return rows.map((r) => ({ title: r.title, body: r.body, source: r.source ?? "" }));
}

/**
 * C-06: los trozos de una colección en orden de inserción, que es el
 * orden en que el importador los escribió (empezando por el trozo 0
 * de cada documento). Lo lee el registro perezoso de huellas para
 * reconstruir el cuerpo de cada documento ya importado cosiendo los
 * trozos por su solape.
 */
export interface CollectionChunkRow {
  doc_id: string;
  chunk_id: string;
  title: string;
  body: string;
  source: string;
}

export async function listCollectionChunks(collectionId: string): Promise<CollectionChunkRow[]> {
  const db = await getDb();
  return db.getAllAsync<CollectionChunkRow>(
    `SELECT doc_id, chunk_id, title, body, source FROM chunks
     WHERE collection_id = ? ORDER BY rowid`,
    [collectionId]
  );
}

/**
 * H-11: un aviso de importación tal como se guarda. `reason` es una
 * cadena opaca para esta capa — el vocabulario cerrado (ocrFailed,
 * ocrEmpty, imageNoOcr, noText, alreadyImported, similarImported)
 * vive en el importador, que es quien produce y consume los avisos;
 * aquí solo se persiste y se devuelve intacto.
 */
export interface StoredImportWarning {
  name: string;
  reason: string;
  ocrCode?: string;
  ocrMessage?: string;
  /** C-06: la colección donde el documento ya vive. */
  detail?: string;
  /** C-06: el nombre con el que el documento ya estaba. */
  previousName?: string;
}

/**
 * H-11: persiste los avisos de una importación contra su colección
 * con la regla de reemplazo por fichero: primero se borran las filas
 * de los ficheros del lote en esa colección y luego se insertan los
 * avisos nuevos — el desenlace nuevo de un fichero sustituye a
 * cualquier aviso viejo del mismo fichero (una reimportación limpia
 * borra su aviso anterior sin tocar los de otros ficheros).
 */
export async function recordImportWarnings(
  collectionId: string,
  fileNames: readonly string[],
  warnings: readonly StoredImportWarning[],
  opts?: WriteOptions
): Promise<void> {
  await writeTransaction(async (txn) => {
    for (const name of fileNames) {
      await txn.runAsync(
        `DELETE FROM custom_collection_warnings WHERE collection_id = ? AND file_name = ?`,
        [collectionId, name]
      );
    }
    const now = Date.now();
    for (const w of warnings) {
      await txn.runAsync(
        `INSERT INTO custom_collection_warnings
           (collection_id, file_name, reason, ocr_code, ocr_message, detail, previous_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          collectionId,
          w.name,
          w.reason,
          w.ocrCode ?? null,
          w.ocrMessage ?? null,
          w.detail ? w.detail : null,
          w.previousName ?? null,
          now,
        ]
      );
    }
  }, opts);
}

/**
 * H-11: los avisos persistidos de un conjunto de colecciones, en
 * orden de inserción por colección. Las colecciones sin avisos no
 * aparecen en el mapa devuelto.
 */
export async function listImportWarnings(
  collectionIds: readonly string[]
): Promise<Record<string, StoredImportWarning[]>> {
  if (collectionIds.length === 0) return {};
  const db = await getDb();
  const placeholders = collectionIds.map(() => "?").join(", ");
  const rows = await db.getAllAsync<{
    collection_id: string;
    file_name: string;
    reason: string;
    ocr_code: string | null;
    ocr_message: string | null;
    detail: string | null;
    previous_name: string | null;
  }>(
    `SELECT collection_id, file_name, reason, ocr_code, ocr_message, detail, previous_name
     FROM custom_collection_warnings WHERE collection_id IN (${placeholders}) ORDER BY rowid`,
    [...collectionIds]
  );
  const out: Record<string, StoredImportWarning[]> = {};
  for (const r of rows) {
    const warning: StoredImportWarning = { name: r.file_name, reason: r.reason };
    if (r.ocr_code) warning.ocrCode = r.ocr_code;
    if (r.ocr_message) warning.ocrMessage = r.ocr_message;
    if (r.detail) warning.detail = r.detail;
    if (r.previous_name) warning.previousName = r.previous_name;
    (out[r.collection_id] ??= []).push(warning);
  }
  return out;
}

/**
 * H-11: el «Descartar» de la tarjeta borra solo el grupo (colección,
 * razón) que la persona ha visto y descartado; los demás grupos de
 * la misma colección quedan intactos.
 */
export async function dismissImportWarnings(
  collectionId: string,
  reason: string,
  opts?: WriteOptions
): Promise<void> {
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `DELETE FROM custom_collection_warnings WHERE collection_id = ? AND reason = ?`,
      [collectionId, reason]
    );
  }, opts);
}

/** C-06: una huella registrada de un documento importado. */
export interface DocFingerprintRow {
  docId: string;
  fingerprint: string;
  fileName: string;
  /** import = entró en una importación normal; registry = lo
   *  registró el registro perezoso de lo ya importado; forced =
   *  copia que entró con «importar de todos modos». */
  kind: "import" | "registry" | "forced";
}

/** C-06: una huella registrada con el nombre de su colección. */
export interface AllDocFingerprintRow extends DocFingerprintRow {
  collectionId: string;
  collectionName: string;
}

/**
 * C-06: registra las huellas de los documentos que acaban de entrar
 * en una colección (reemplaza las filas de esos documentos: la fila
 * de un documento describe su última entrada).
 */
export async function recordCollectionDocFingerprints(
  collectionId: string,
  rows: readonly DocFingerprintRow[],
  opts?: WriteOptions
): Promise<void> {
  if (rows.length === 0) return;
  await writeTransaction(async (txn) => {
    for (const r of rows) {
      await txn.runAsync(
        `INSERT OR REPLACE INTO custom_collection_docs
           (collection_id, doc_id, fingerprint, file_name, kind)
         VALUES (?, ?, ?, ?, ?)`,
        [collectionId, r.docId, r.fingerprint, r.fileName, r.kind]
      );
    }
  }, opts);
}

/** C-06: todas las huellas registradas, con su colección. */
export async function listAllCollectionDocFingerprints(): Promise<AllDocFingerprintRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    collection_id: string;
    doc_id: string;
    fingerprint: string;
    file_name: string;
    kind: string;
    collection_name: string;
  }>(
    `SELECT d.collection_id, d.doc_id, d.fingerprint, d.file_name, d.kind,
            c.name AS collection_name
     FROM custom_collection_docs d
     JOIN custom_collections c ON c.id = d.collection_id
     ORDER BY d.rowid`
  );
  return rows.map((r) => ({
    collectionId: r.collection_id,
    collectionName: r.collection_name,
    docId: r.doc_id,
    fingerprint: r.fingerprint,
    fileName: r.file_name,
    kind: (r.kind === "registry" || r.kind === "forced" ? r.kind : "import") as DocFingerprintRow["kind"],
  }));
}

/** Lee una clave de la tabla meta (null si no está). */
export async function getMetaValue(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM meta WHERE key = ?`,
    [key]
  );
  return row?.value ?? null;
}

/** Escribe una clave de la tabla meta. */
export async function setMetaValue(key: string, value: string, opts?: WriteOptions): Promise<void> {
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)`,
      [key, value]
    );
  }, opts);
}
