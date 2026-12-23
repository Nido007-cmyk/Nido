/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * databaseManager.ts — NIDO: gestor centralizado de la base `nido_memory.db`.
 *
 * Unifica el acceso de los 4 stores (memory, tasks, skills, graph) a una
 * sola conexión coordinada. Resuelve la deuda arquitectónica H-1/H-2/H-3:
 *
 * - UNA sola conexión (no 4 handles independientes)
 * - UN solo writeQueue global (escrituras serializadas entre stores)
 * - Wipe gate centralizado (todos los stores respetan Clear All Data)
 * - Epoch único (invalida handles tras wipe)
 * - Schema version unificada
 * - close() real que cierra el handle
 *
 * Garantías de seguridad (no se debilitan):
 * - SQLCipher siempre (fail-closed si no hay clave)
 * - Cero fallback a plaintext
 * - DbLifecycleEndedError tras wipe
 *
 * Uso:
 *   import { getDatabase, writeTransaction } from "../security/databaseManager";
 *   const db = await getDatabase();
 *   await writeTransaction(async (db) => { ... });
 */

// Tipo local para evitar importar expo-sqlite (paquete roto en entorno de tests).
// En producción, la forma real viene de secureDatabase.
/**
 * H8-2026-10-06: esta interfaz DEBE coincidir con SecureDbHandle
 * (src/security/secureDatabase.ts). La versión anterior declaraba
 * `execAsync(sql, params?)` (el wrapper real IGNORA params — la misma
 * clase del bug `LIMIT ?`) y `withTransactionAsync<T>` con retorno T
 * que el runtime no entrega. El cast `as unknown as` ocultaba el desajuste.
 */
interface SQLiteDatabase {
  execAsync(sql: string): Promise<void>;
  getAllAsync<T = unknown>(sql: string, params?: unknown[]): Promise<T[]>;
  getFirstAsync<T = unknown>(sql: string, params?: unknown[]): Promise<T | null>;
  runAsync(sql: string, params?: unknown[]): Promise<{ lastInsertRowId: number; changes: number }>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
  closeAsync(): Promise<void>;
}
import { DbCloseError, closeOrThrow, closeOrWarn, createInFlight } from "../utils/closeOrWarn";
import { getDatabaseKeyHex } from "../privacy/keyManager";
import {
  assertDbHandleShape,
  DbLifecycleEndedError,
  deleteManagedDatabase,
  ensureEncryptedDatabase,
  getCurrentDriver,
  getRestoreGate,
  getRekeyGate,
  getWipeGate,
  type SecureDbHandle,
} from "./secureDatabase";
import {
  MEMORY_DB_SCHEMA_VERSION,
  MemoryDbVersionError,
} from "./formatVersion";
import { applyMigrations } from "./dbMigrations";
import { MEMORY_MIGRATIONS } from "./memoryMigrations";

const DB_NAME = "nido_memory.db";
const SCHEMA_VERSION = MEMORY_DB_SCHEMA_VERSION;

/** DDL unificado: todas las tablas de los 4 stores. */
const UNIFIED_DDL = `
-- Tabla de versión (fuente de verdad del esquema)
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Memory store (facts, preferences, people, logs, reminders, notes)
CREATE TABLE IF NOT EXISTS facts (
  id         TEXT PRIMARY KEY,
  content    TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT 'general',
  confidence REAL NOT NULL DEFAULT 1.0,
  source     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS preferences (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS people (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  relationship TEXT,
  notes        TEXT,
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS daily_log (
  id         TEXT PRIMARY KEY,
  day        TEXT NOT NULL,
  entry      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_daily_log_day ON daily_log(day);
CREATE TABLE IF NOT EXISTS agent_notes (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS agent_reminders (
  id         TEXT PRIMARY KEY,
  text       TEXT NOT NULL,
  due_at     TEXT,
  done       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_reminders_due ON agent_reminders(due_at) WHERE done = 0;
-- 0.1.32: ritmo de los recordatorios que se repiten. Tabla aparte (aditiva,
-- sin migración): una base vieja simplemente no tiene filas aquí.
CREATE TABLE IF NOT EXISTS agent_reminder_repeat (
  reminder_id TEXT PRIMARY KEY,
  every       TEXT NOT NULL CHECK (every IN ('day', 'week'))
);
-- 0.1.35: «cada mes» / «cada año». Tabla aparte (aditiva): la de arriba
-- tiene CHECK (day, week) en las bases ya creadas y no se puede alterar.
CREATE TABLE IF NOT EXISTS agent_reminder_repeat_cal (
  reminder_id TEXT PRIMARY KEY,
  every       TEXT NOT NULL CHECK (every IN ('month', 'year'))
);
-- Auditoría 2026-12-15 (MF7): hora del reloj pedida para un recordatorio
-- que se repite, en minutos desde medianoche. Tabla aparte (aditiva): sin
-- ella, la noche del cambio de hora 02:30 pasaba a 03:30 y se quedaba así.
CREATE TABLE IF NOT EXISTS agent_reminder_clock (
  reminder_id   TEXT PRIMARY KEY,
  minute_of_day INTEGER NOT NULL CHECK (minute_of_day BETWEEN 0 AND 1439)
);
-- SN-5 (auditoría 2026-12-23): el día pedido de un recordatorio que se
-- repite (día de la semana 0-6 con 0 = domingo, día del mes, mes 0-11), en la
-- hora local de cuando se pidió. Tabla aparte (aditiva), como la de la hora:
-- due_at es un instante, y tras un cambio de zona su día local puede ser
-- otro (el lunes 00:30 de Madrid es domingo en Nueva York).
CREATE TABLE IF NOT EXISTS agent_reminder_day (
  reminder_id TEXT PRIMARY KEY,
  weekday     INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  month_day   INTEGER NOT NULL CHECK (month_day BETWEEN 1 AND 31),
  month       INTEGER NOT NULL CHECK (month BETWEEN 0 AND 11)
);

-- Task store (scheduled tasks)
CREATE TABLE IF NOT EXISTS scheduled_tasks (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  schedule TEXT NOT NULL,
  instruction TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  last_run_at INTEGER,
  next_run_at INTEGER,
  allowed_tools TEXT NOT NULL DEFAULT '[]',
  notify_on_complete INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS scheduled_task_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id TEXT NOT NULL REFERENCES scheduled_tasks(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL,
  completed_at INTEGER NOT NULL,
  success INTEGER NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  tools_used TEXT NOT NULL DEFAULT '[]',
  policy_decisions INTEGER NOT NULL DEFAULT 0,
  error TEXT
);
CREATE INDEX IF NOT EXISTS idx_task_runs_task_id ON scheduled_task_runs(task_id);

-- Historial de acciones del agente. Nunca guarda argumentos ni resultados:
-- solo la herramienta, el desenlace y, si la acción se puede deshacer, el
-- id de lo que creó.
CREATE TABLE IF NOT EXISTS agent_action_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  tool TEXT NOT NULL,
  outcome TEXT NOT NULL,
  confirmed INTEGER NOT NULL DEFAULT 0,
  undo_kind TEXT,
  undo_id TEXT,
  undone INTEGER NOT NULL DEFAULT 0
);

-- Learned skills store
CREATE TABLE IF NOT EXISTS learned_skills (
  name TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  instructions TEXT NOT NULL,
  learned_at INTEGER NOT NULL,
  use_count INTEGER NOT NULL DEFAULT 0,
  total_uses INTEGER NOT NULL DEFAULT 0,
  learned_from TEXT NOT NULL DEFAULT '',
  refinements TEXT NOT NULL DEFAULT '[]'
);

-- T-17 (0.1.99, m-92): el grafo de conocimiento se retiró entero
-- (decisión del dueño). Ningún código de producción escribió nunca
-- en kg_entities/kg_relations: las instalaciones existentes
-- conservan esas dos tablas vacías como huérfanas inocuas y las
-- nuevas ya no las crean.
`;

// ---------------------------------------------------------------------------
// Estado del singleton
// ---------------------------------------------------------------------------

let dbPromise: Promise<SQLiteDatabase> | null = null;
let openEpoch = -1;
let currentEpoch = 0;
let writeChain: Promise<unknown> = Promise.resolve();
/**
 * SN-3: las transacciones que ya tienen la conexión en la mano. El cierre
 * estricto (rotar la clave, restaurar) las espera antes de cerrar.
 */
const inFlight = createInFlight();
/** SN-3: cuánto espera el cierre estricto a una transacción en curso. */
export const STRICT_CLOSE_DRAIN_MS = 10_000;

/** Devuelve el epoch actual (para tests). */
export function getDatabaseEpoch(): number {
  return currentEpoch;
}

/**
 * Obtiene la conexión única a nido_memory.db.
 * Respeta wipe gate, epoch, y fail-closed.
 */
export async function getDatabase(): Promise<SQLiteDatabase> {
  return getDatabaseForEpoch(currentEpoch);
}

async function getDatabaseForEpoch(
  epoch: number
): Promise<SQLiteDatabase> {
  // Barrera de wipe: ni lecturas, ni aperturas, ni DDL atraviesan un
  // Clear All Data en curso.
  const gate = getWipeGate();
  if (gate) await gate;
  // Barrera de restauración (S13): tampoco atraviesan una
  // restauración entre el cierre y el renombrado.
  const rGate = getRestoreGate();
  if (rGate) await rGate;
  // Barrera de rekey (S5): ninguna apertura atraviesa una rotación
  // de clave en curso; al bajar la puerta se abre con la clave ya
  // asentada, nunca con la vieja sobre un fichero a medio recifrar.
  const rekeyGate = getRekeyGate();
  if (rekeyGate) await rekeyGate;
  if (epoch !== currentEpoch) {
    throw new DbLifecycleEndedError(DB_NAME);
  }
  if (!dbPromise) {
    openEpoch = epoch;
    const fresh = openAndMigrate();
    dbPromise = fresh;
    // No cachear un rechazo: si la apertura falla, el próximo getDatabase()
    // reintenta en vez de recibir una promesa envenenada.
    fresh.catch(() => {
      if (dbPromise === fresh) {
        dbPromise = null;
        openEpoch = -1;
      }
    });
  }
  const db = await dbPromise;
  if (epoch !== currentEpoch || epoch !== openEpoch) {
    throw new DbLifecycleEndedError(DB_NAME);
  }
  return db;
}

async function openAndMigrate(): Promise<SQLiteDatabase> {
  // Fail-closed: si getDatabaseKeyHex falla, el error se propaga.
  // NO hay fallback a plaintext (corregido en commit ad1f82c).
  const encryptionKeyHex = await getDatabaseKeyHex();

  // F1b-2026-10-06: tipar como SecureDbHandle + assertDbHandleShape en vez
  // del cast amplio `as unknown as SQLiteDatabase` (el compilador no
  // detectaría una deriva futura de la interfaz con el cast).
  const rawDb = await ensureEncryptedDatabase(DB_NAME, "databaseManager", {
    dekHex: encryptionKeyHex ?? undefined,
    driver: getCurrentDriver(),
  });
  assertDbHandleShape(rawDb, "databaseManager.openAndMigrate");
  const db = rawDb as SecureDbHandle;

  if (!encryptionKeyHex && typeof __DEV__ !== "undefined" && __DEV__) {
    console.warn(
      "[databaseManager] Sin clave de cifrado: la base vive en claro (solo dev)."
    );
  }

  try {
    await db.execAsync("PRAGMA journal_mode = WAL;");
    await db.execAsync(UNIFIED_DDL);

    // FASE 1 RISK-3 (2026-10-09): usar el framework de migraciones versionadas.
    // Con MEMORY_MIGRATIONS vacío, el comportamiento es idéntico al anterior:
    // - Sin schema_version → lo estampa con SCHEMA_VERSION (first-open)
    // - Con versión actual → no-op
    // - Con versión corrupta o futura → MemoryDbVersionError (fail-closed)
    await applyMigrations(db, {
      formatId: "nido_memory.db",
      supportedMajor: SCHEMA_VERSION,
      ErrorClass: MemoryDbVersionError,
      migrations: MEMORY_MIGRATIONS,
    });
  } catch (err) {
    try {
      await db.closeAsync();
    } catch {
      /* el error original es lo que importa */
    }
    throw err;
  }
  return db;
}

/**
 * Escrituras serializadas sobre la conexión compartida.
 * Todos los stores usan esta única cola (no 4 colas independientes).
 */
/**
 * F6-4 (ROMPER Tanda F): transacción AMBIENTE con unión EXPRESA.
 * Mientras una writeTransaction ejecuta su trabajo, la transacción
 * queda registrada como ambiente. Unirse a ella no es automático
 * (una escritura ajena encolada durante ese rato conserva su
 * contrato de siempre: espera su turno y muere con su epoch si la
 * base se cierra): la unión la pide quien la necesita con
 * `joinAmbientTransaction`, y hoy la pide un solo camino — el ámbito
 * de importación de memoryStore, para que la fusión de la memoria
 * portable sea todo o nada sin deadlock (la interior no puede
 * encolarse tras la exterior que la espera) ni transacción anidada
 * (SQLite no la admite).
 */
let ambientTx: { db: SQLiteDatabase; epoch: number } | null = null;

/**
 * Ejecuta `work` dentro de la transacción ambiente si la hay (y es
 * de la epoch vigente); si no la hay, devuelve null y el llamante
 * sigue su camino normal.
 */
export function joinAmbientTransaction<T>(
  work: (db: SQLiteDatabase) => Promise<T>
): Promise<T> | null {
  if (!ambientTx || ambientTx.epoch !== currentEpoch) return null;
  const { db } = ambientTx;
  return Promise.resolve().then(() => work(db));
}

export function writeTransaction<T>(
  work: (db: SQLiteDatabase) => Promise<T>
): Promise<T> {
  const scheduledEpoch = currentEpoch;
  const run: Promise<T> = writeChain.then(async (): Promise<T> => {
    const gate = getWipeGate();
    if (gate) await gate;
    const rGate = getRestoreGate();
    if (rGate) await rGate;
    const rekeyGate = getRekeyGate();
    if (rekeyGate) await rekeyGate;
    if (scheduledEpoch !== currentEpoch) {
      throw new DbLifecycleEndedError(DB_NAME);
    }
    const db = await getDatabaseForEpoch(scheduledEpoch);
    let result: T;
    await inFlight.run(() =>
      db.withTransactionAsync(async () => {
        const prev = ambientTx;
        ambientTx = { db, epoch: scheduledEpoch };
        try {
          result = await work(db);
        } finally {
          ambientTx = prev;
        }
      })
    );
    return result!;
  });
  writeChain = run.catch(() => {});
  return run;
}

/**
 * Cierra la conexión real y avanza el epoch.
 * Después de esto, getDatabase() reabre limpiamente.
 *
 * SN-3 (auditoría 2026-12-23): con `strict`, el cierre no puede fallar en
 * silencio. Desde de678793 SQLite ya no finaliza a la fuerza las consultas
 * abiertas (eso mataba la app con FTS5), así que una conexión ocupada se
 * niega a cerrar; closeOrWarn solo lo anotaba y la rotación o la
 * restauración seguían con la conexión viva. En modo estricto se espera a
 * la transacción que tiene la conexión en la mano (antes de invalidar el
 * epoch, para que termine con normalidad), se reintenta el cierre y, si no
 * cierra, la conexión vuelve a ser la de la app y se lanza DbCloseError.
 * Lo usan quienes llaman con su barrera subida (rotación y restauración).
 */
export async function closeDatabase(opts: { strict?: boolean } = {}): Promise<void> {
  if (opts.strict && !(await inFlight.drain(STRICT_CLOSE_DRAIN_MS))) {
    throw new DbCloseError("la memoria", new Error("una operación en curso no terminó a tiempo"));
  }
  currentEpoch++;
  const old = dbPromise;
  dbPromise = null;
  openEpoch = -1;
  // Una apertura que falló no deja nada que cerrar.
  const db = await old?.catch(() => null); // silencio-justificado: quien la pidió ya recibió ese error
  if (!db) return;
  if (!opts.strict) {
    await closeOrWarn(db, "la memoria");
    return;
  }
  try {
    await closeOrThrow(db, "la memoria", inFlight, { drainMs: STRICT_CLOSE_DRAIN_MS });
  } catch (e) {
    // Sigue abierta: la app la sigue usando en vez de dejarla huérfana y
    // abrir otra al lado.
    if (!dbPromise) {
      dbPromise = Promise.resolve(db);
      openEpoch = currentEpoch;
    }
    throw e;
  }
}

/**
 * Wipe completo: elimina la base y rota la DEK.
 * Después del wipe, ningún store puede recuperar datos viejos.
 */
export async function wipeDatabase(): Promise<void> {
  await closeDatabase();
  await deleteManagedDatabase(DB_NAME, getCurrentDriver());
  // El epoch ya avanzó en closeDatabase; la próxima apertura usa DEK nueva.
}

/**
 * Parsea JSON de forma segura. Retorna fallback si el dato está corrupto.
 * (Resuelve H-5: JSON.parse sin protección)
 */
export function safeJsonParse<T>(text: string | null, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
