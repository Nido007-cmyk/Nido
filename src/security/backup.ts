/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * backup.ts — NIDO: respaldo y restauración de la base cifrada.
 *
 * REWRITE 2026-10-07 (workflow 5 pasos, auditoría de fondo):
 * - BK-1 FIX: checkpoint WAL antes de copiar (los commits recientes viven en -wal).
 * - BK-2 FIX: closeDatabase() antes de restaurar, la conexión no queda colgada.
 * - BK-3 FIX: validación real antes de sobrescribir (header SQLCipher + apertura con DEK).
 * - BK-4 FIX: validateBackup verifica magic header y tamaño mínimo.
 * - Rollback automático: si el restore falla, se restaura la copia de seguridad.
 * - Manifest versionado con SHA-256 para detectar corrupción.
 *
 * La base `nido_memory.db` está cifrada con SQLCipher. El backup consiste en:
 * 1. Checkpoint WAL para consolidar datos en el archivo principal.
 * 2. Copiar el archivo de la base (ya cifrado) + manifest con checksum.
 * 3. Exportar la clave de cifrado de forma segura (el usuario la guarda aparte).
 *
 * Sin la clave, el backup es inútil. Sin el backup, la clave es inútil.
 * Ningún servidor ve ninguno de los dos.
 */

import * as FileSystem from "expo-file-system/legacy";
import { createSha256, sha256Hex } from "../models/sha256";
import { hashFileNatively, makeYielder } from "../models/fileHash";
import { getDatabaseKeyHex } from "../privacy/keyManager";
import { WAL_CHECKPOINT_SQL, beginRestoreGate, endRestoreGate } from "./secureDatabase";
import { getDatabase, closeDatabase } from "./databaseManager";
import { BackupError, type BackupInvalidReason } from "./backupErrors";

const DB_NAME = "nido_memory.db";
const KNOWLEDGE_DB_NAME = "nido_knowledge.db";
const BACKUP_VERSION = 1;
/**
 * Tope de un fichero de respaldo que NIDO acepta abrir (.nidobackup.json
 * o .db). M-02 (auditoría de las dos NIDO, 2026-12-21): era de 100 MiB
 * porque el fichero se cargaba entero en memoria, y solo se miraba al
 * RESTAURAR. Una biblioteca grande creaba respaldos sin aviso que
 * después no se podían restaurar nunca. Desde F6-5 todo se lee y se
 * escribe por bloques, así que el tope ya no cuida la memoria: cuida
 * el tiempo de abrir un fichero ajeno y enorme (VA-05). Y rige en los
 * dos extremos: lo que no cabría al restaurar se rechaza al CREAR.
 */
export const MAX_BUNDLE_BYTES = 1024 * 1024 * 1024;
/** Lo que crece un respaldo al ir en un solo fichero (base64 + JSON). */
const BUNDLE_GROWTH = 1.4;
// A14: misma versión que package.json y el tag del release.
export const APP_VERSION = "0.1.160";
// SQLCipher magic header: "SQLite format 3\0" — los primeros 16 bytes
const SQLITE_MAGIC = "SQLite format 3\0";

/**
 * A2 (auditoría 2026-10-10): única fuente del nombre del backup de la base
 * de conocimiento. Antes createBackup escribía "X.knowledge.db" (reemplazando
 * ".db") mientras createPortableBundle y restoreBackup buscaban
 * "X.db.knowledge.db": la base de conocimiento nunca entraba en el bundle ni
 * se restauraba.
 */
export function knowledgeBackupUriFor(backupUri: string): string {
  return /\.db$/.test(backupUri)
    ? backupUri.replace(/\.db$/, ".knowledge.db")
    : `${backupUri}.knowledge.db`;
}

/**
 * Obtiene la ruta del archivo de la base de datos.
 */
async function getDbPath(): Promise<string> {
  const dir = FileSystem.documentDirectory;
  if (!dir) throw new BackupError("storage", "No se pudo acceder al almacenamiento.");
  return `${dir}SQLite/${DB_NAME}`;
}

/** Hex en minúsculas de unos bytes. */
export function hexOfBytes(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

/**
 * F6-5 (ROMPER, Tanda F-alto 2026-12-21): bloque de los caminos de
 * fichero entero de este módulo. 1_048_572 = 3 × 349_524: múltiplo de
 * 3 (cada trozo se codifica en base64 por sí solo y la concatenación
 * es exacta) y de 4. Ninguna lectura, string ni escritura de estos
 * caminos supera este bloque: el pico de memoria queda acotado al
 * bloque, no al fichero (antes `readFileBytes` hacía coexistir base64
 * + string binario + Uint8Array = 3,33× el fichero; réplica V-MEMORIA:
 * +439 MB de RSS con un fichero de 100 MB).
 */
export const BACKUP_CHUNK_BYTES = 3 * 349_524;
/** Bloque de texto al escanear un bundle portable (JSON en ASCII). */
export const BUNDLE_TEXT_CHUNK_BYTES = 262_144;

function decodeBase64Chunk(base64: string): Uint8Array {
  const binary = atob(base64.replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const SUB = 32_768;
  for (let i = 0; i < bytes.length; i += SUB) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + SUB)));
  }
  return btoa(binary);
}

/**
 * Lee un fichero por bloques con la API legada (posición + longitud;
 * los ficheros de respaldo están topados a 100 MB, muy por debajo del
 * punto donde la posición legada satura, que es el problema de los
 * modelos de varios GiB que modelTrust resuelve con FileHandle).
 * Cada bloque vivo es como mucho BACKUP_CHUNK_BYTES bytes y su base64.
 * Un lector que ignore la ventana y devuelva más de lo pedido se toma
 * como «ya lo dio todo»: nunca se re-lee lo mismo dos veces.
 */
async function* readFileByteChunks(uri: string): AsyncGenerator<Uint8Array> {
  let position = 0;
  for (;;) {
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
      position,
      length: BACKUP_CHUNK_BYTES,
    });
    if (!base64) return;
    const bytes = decodeBase64Chunk(base64);
    if (bytes.length === 0) return;
    yield bytes;
    position += bytes.length;
    if (bytes.length !== BACKUP_CHUNK_BYTES) return;
  }
}

/** Lee un fichero de texto (un bundle) por bloques, sin cargarlo entero. */
async function* readTextChunks(uri: string): AsyncGenerator<string> {
  let position = 0;
  for (;;) {
    const text = await FileSystem.readAsStringAsync(uri, {
      position,
      length: BUNDLE_TEXT_CHUNK_BYTES,
    });
    if (!text) return;
    yield text;
    position += text.length;
    if (text.length !== BUNDLE_TEXT_CHUNK_BYTES) return;
  }
}

/**
 * EC-6 (puerta de presión de almacenamiento): las operaciones de este
 * módulo que ESCRIBEN otro fichero entero (copias del respaldo, bundle
 * de salida, ficheros extraídos) comprueban antes de leer nada que el
 * disco tiene sitio para el resultado. Sin lectura de disco libre
 * (API ausente o fallo) no se bloquea: manda la conducta de siempre,
 * como en la puerta de ModelManager. La pata de memoria de EC-6 en
 * estos caminos es el propio bloque: ya no existe operación que
 * cargue un fichero entero (la app no expone RAM libre a JS;
 * devicePressure solo da topes de inferencia, no memoria disponible).
 */
export function diskRoomOk(neededBytes: number, freeDiskBytes: number | null): boolean {
  return freeDiskBytes === null || freeDiskBytes >= neededBytes;
}

async function assertDiskRoomFor(neededBytes: number): Promise<void> {
  let free: number | null = null;
  try {
    const fn = (FileSystem as { getFreeDiskStorageAsync?: () => Promise<number> }).getFreeDiskStorageAsync;
    if (typeof fn === "function") free = await fn.call(FileSystem).catch(() => null); // silencio-justificado: sin lectura de disco libre la puerta no bloquea, como en ModelManager
  } catch {
    free = null;
  }
  if (!diskRoomOk(neededBytes, free)) {
    throw new BackupError(
      "storage",
      "No hay espacio libre suficiente en el teléfono para esta operación de respaldo.",
    );
  }
}

/**
 * SHA-256 real de los bytes del archivo (para el manifest). Null si no se
 * puede calcular.
 *
 * Auditoría 2026-10-29: hasta 0.1.61 el manifest guardaba otra cosa. Los
 * bytes se pasaban como texto a digestStringAsync, que los codifica en UTF-8:
 * cada byte ≥ 0x80 entraba como dos, así que el valor no era el SHA-256 del
 * archivo (no coincidía con `sha256sum`). Detectaba igual la corrupción,
 * porque se calculaba igual al crear y al comprobar, pero el nombre mentía.
 * Los manifests nuevos llevan `sha256Kind: "bytes"`; los viejos se siguen
 * comprobando con legacySha256File.
 */
/**
 * La huella de una clave: dice de quién es un respaldo sin enseñar la clave.
 * Se hace con el SHA-256 de la casa. Antes se pedía a expo-crypto por un
 * «default» que esa librería no tiene: fallaba en silencio, y la huella de
 * todos los respaldos salió vacía (tablet emulada, 2026-12-22).
 */
function keyFingerprint(keyHex: string): string {
  return sha256Hex(new TextEncoder().encode(keyHex.toLowerCase()));
}

async function sha256File(uri: string): Promise<string | null> {
  try {
    // F6-5: hash incremental por bloques (el mismo createSha256 puro
    // que sha256OfFile usa para los modelos), sin materializar el
    // fichero. El resultado es idéntico al cálculo de una pasada:
    // SHA-256 no depende de cómo se trocee la entrada. En nativo si el
    // build lo trae: en JavaScript congelaba la pantalla con bases grandes.
    const native = await hashFileNatively(uri);
    if (native !== undefined) return native;
    const hasher = createSha256();
    const breathe = makeYielder();
    for await (const chunk of readFileByteChunks(uri)) {
      hasher.update(chunk);
      await breathe();
    }
    return hexOfBytes(hasher.digest());
  } catch {
    return null;
  }
}

/**
 * La transformación del cálculo viejo sobre un bloque: SHA-256 sobre
 * la codificación UTF-8 del string latin1 de los bytes
 * (digestStringAsync codifica en UTF-8): cada byte b se alimenta como
 * b si b < 0x80 y como el par UTF-8 del punto de código
 * U+0080..U+00FF si b ≥ 0x80.
 */
function legacyUtf8OfChunk(chunk: Uint8Array): Uint8Array {
  let extra = 0;
  for (let i = 0; i < chunk.length; i++) if (chunk[i] >= 0x80) extra++;
  const utf8 = new Uint8Array(chunk.length + extra);
  let j = 0;
  for (let i = 0; i < chunk.length; i++) {
    const b = chunk[i];
    if (b < 0x80) {
      utf8[j++] = b;
    } else {
      utf8[j++] = 0xc0 | (b >> 6);
      utf8[j++] = 0x80 | (b & 0x3f);
    }
  }
  return utf8;
}

/** El cálculo de 0.1.61 y anteriores, solo para comprobar respaldos viejos. */
async function legacySha256File(uri: string): Promise<string | null> {
  try {
    // F6-5: alimentado por bloques con la transformación de arriba, el
    // resultado es idéntico al cálculo entero de antes sin construir
    // el string entero.
    const hasher = createSha256();
    for await (const chunk of readFileByteChunks(uri)) {
      hasher.update(legacyUtf8OfChunk(chunk));
    }
    return hexOfBytes(hasher.digest());
  } catch {
    return null;
  }
}

/** Valor del manifest con el que se comprueba un archivo (nuevo o viejo). */
export const SHA256_KIND_BYTES = "bytes";

/**
 * Auditoría 2026-10-29: lo que dice el manifest de un respaldo, para avisar
 * antes de restaurar. Restaurar devuelve los datos tal como estaban ese día:
 * lo que borraste después (chats, notas, contactos que quitaste) vuelve. Los
 * contactos REVOCADOS siguen revocados: esa lista vive fuera de la base
 * (revoked-peers.json) y restaurar no la toca.
 */
export interface BackupManifestInfo {
  /** ISO de cuando se hizo, si el manifest lo trae y es una fecha. */
  createdAt: string | null;
  /** Versión de NIDO que lo hizo, si la trae. */
  appVersion: string | null;
  /** Formato del manifest; null si falta. */
  version: number | null;
  /** Formato más nuevo que el que esta versión sabe leer. */
  tooNew: boolean;
}

export function backupManifestInfo(manifest: unknown): BackupManifestInfo {
  const m = (manifest && typeof manifest === "object" ? manifest : {}) as Record<string, unknown>;
  const created = typeof m.createdAt === "string" && !Number.isNaN(Date.parse(m.createdAt)) ? m.createdAt : null;
  const appVersion = typeof m.appVersion === "string" && m.appVersion.length <= 40 ? m.appVersion : null;
  const version = typeof m.version === "number" && Number.isInteger(m.version) ? m.version : null;
  return { createdAt: created, appVersion, version, tooNew: version !== null && version > BACKUP_VERSION };
}

/**
 * Crea un backup: checkpoint WAL + copia las bases cifradas + manifest.
 * Retorna la ruta del backup creado.
 *
 * BK-1 FIX: hace checkpoint WAL antes de copiar para que los commits
 * recientes (que viven en -wal) queden consolidados en el archivo principal.
 * M3 FIX: incluye nido_knowledge.db además de nido_memory.db.
 */
export async function createBackup(destinationUri: string): Promise<string> {
  // Auditoría completa 2026-10-31 (F3-15): si la creación muere a
  // mitad, los ficheros parciales no se quedan con el nombre válido:
  // findLatestBackup ofrece el respaldo más reciente por nombre y un
  // parcial pasaría por bueno hasta que alguien intentara restaurarlo.
  // F6-2 (ROMPER Tanda F): la limpieza de F3-15 solo corría ante una
  // excepción JS; la MUERTE DEL PROCESO a mitad dejaba el parcial ya
  // copiado con el nombre definitivo. Ahora la creación entera
  // escribe a nombres temporales (`.partial-<único>`) y solo al
  // completar renombra cada fichero a su nombre definitivo, el
  // manifest el último: un parcial nunca lleva el nombre válido, lo
  // mate una excepción o lo mate el proceso.
  const uniq = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
  const tmpDest = `${destinationUri}.partial-${uniq}`;
  try {
    return await createBackupInner(destinationUri, tmpDest);
  } catch (e) {
    for (const uri of [
      destinationUri,
      `${destinationUri}.manifest.json`,
      knowledgeBackupUriFor(destinationUri),
      tmpDest,
      knowledgeBackupUriFor(tmpDest),
      `${destinationUri}.manifest.json.partial-${uniq}`,
    ]) {
      try {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      } catch {
        /* best-effort */
      }
    }
    throw e;
  }
}

async function createBackupInner(destinationUri: string, tmpDest: string): Promise<string> {
  const dir = FileSystem.documentDirectory;
  if (!dir) throw new BackupError("storage", "No se pudo acceder al almacenamiento.");
  const dbPath = `${dir}SQLite/${DB_NAME}`;
  const knowledgePath = `${dir}SQLite/${KNOWLEDGE_DB_NAME}`;

  const info = await FileSystem.getInfoAsync(dbPath);
  if (!info.exists) {
    throw new BackupError("dbMissing", "Base de datos no encontrada.");
  }

  // EC-6 (F6-5): crear el respaldo escribe una copia entera de cada
  // base; la puerta de almacenamiento va antes de copiar nada.
  {
    let needed = (info as { size?: number }).size ?? 0;
    const kInfo0 = await FileSystem.getInfoAsync(knowledgePath).catch(() => null); // silencio-justificado: es solo para dimensionar la puerta EC-6; la copia real vuelve a mirar la base de conocimiento y falla en voz alta si procede
    if (kInfo0?.exists) needed += (kInfo0 as { size?: number }).size ?? 0;
    // M-02: un respaldo que ninguna puerta de restauración aceptaría
    // no se crea en silencio. Se dice aquí, antes de copiar nada.
    if (needed * BUNDLE_GROWTH > MAX_BUNDLE_BYTES) {
      throw new BackupError(
        "invalid",
        "Los datos ocupan más de lo que un respaldo puede volver a restaurar.",
        "tooLargeToCreate",
      );
    }
    await assertDiskRoomFor(needed);
  }

  // 1. Checkpoint WAL: consolidar -wal en el archivo principal.
  // Auditoría completa 2026-10-31 (F3-03): si el checkpoint falla, NO
  // se continúa. Copiar en caliente sin consolidar puede dejar fuera
  // justo lo último escrito, y el respaldo nacería incompleto en
  // silencio; un respaldo que no se pudo hacer se dice, no se finge.
  try {
    const db = await getDatabase();
    await db.execAsync(WAL_CHECKPOINT_SQL);
  } catch (e) {
    throw new BackupError(
      "storage",
      `No se pudo consolidar la base antes del respaldo: ${e instanceof Error ? e.message : String(e)}`,
    );
  }

  // 2. Copiar la base principal — al nombre TEMPORAL (F6-2): el
  // definitivo solo lo recibe el renombrado del paso 5.
  await FileSystem.copyAsync({ from: dbPath, to: tmpDest });

  // 2b. 0.1.47 (como Signal): los mensajes temporales NO viajan en los
  // respaldos. Se borran de la COPIA (nunca de la base viva) y se compacta,
  // para que su contenido no quede en páginas libres del archivo. Si no se
  // puede limpiar, no hay respaldo: mejor fallar que guardar lo que debía
  // desaparecer.
  try {
    await stripDisappearingMessages(tmpDest);
  } catch (e) {
    try {
      await FileSystem.deleteAsync(tmpDest, { idempotent: true });
    } catch {
      /* best-effort */
    }
    throw new BackupError(
      "storage",
      `No se pudo preparar el respaldo: ${e instanceof Error ? e.message : String(e)}`,
    );
  }

  // 3. Copiar la base de conocimiento si existe (M3).
  // Auditoría completa 2026-10-31 (F3-03): el conocimiento también se
  // consolida antes de copiar, con SU conexión (la de rag/db), y un
  // fallo ya no se traga: si la base existe y no se pudo respaldar,
  // el respaldo entero falla en voz alta en vez de nacer sin el
  // conocimiento y con un manifest que lo calla.
  const knowledgeDest = knowledgeBackupUriFor(destinationUri);
  const tmpKnowledgeDest = knowledgeBackupUriFor(tmpDest);
  let knowledgeBackedUp = false;
  try {
    const kInfo = await FileSystem.getInfoAsync(knowledgePath);
    if (kInfo.exists) {
      const { getDb } = await import("../rag/db");
      const kdb = await getDb();
      await kdb.execAsync(WAL_CHECKPOINT_SQL);
      await FileSystem.copyAsync({ from: knowledgePath, to: tmpKnowledgeDest });
      knowledgeBackedUp = true;
    }
  } catch (e) {
    throw new BackupError(
      "storage",
      `No se pudo respaldar la base de conocimiento: ${e instanceof Error ? e.message : String(e)}`,
    );
  }

  // 4. Crear manifest con metadata y checksum.
  const dekHex = await getDatabaseKeyHex().catch(() => null);
  // Fingerprint del DEK (no el DEK): permite detectar backups de otra instalación.
  const dekFingerprint = dekHex ? keyFingerprint(dekHex) : null;
  const manifest = {
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    dbName: DB_NAME,
    knowledgeDbName: knowledgeBackedUp ? KNOWLEDGE_DB_NAME : null,
    knowledgeBackupPath: knowledgeBackedUp ? knowledgeDest : null,
    appVersion: APP_VERSION,
    sha256: await sha256File(tmpDest),
    sha256Kind: SHA256_KIND_BYTES,
    // Auditoría completa 2026-10-31 (F3-08): huella del acompañante de
    // conocimiento. Sin ella nadie comprobaba su contenido: la base
    // principal llevaba SHA en el manifest, el conocimiento no, y su
    // validación al restaurar no busca manifest propio.
    knowledgeSha256: knowledgeBackedUp ? await sha256File(tmpKnowledgeDest) : null,
    // FIX 2026-10-09 (K1): fingerprint del DEK para detectar key mismatch en restore.
    dekFingerprint,
    // Auditoría de la mascota (2026-12-25, F2): cómo va vestido NIDO viaja
    // con el respaldo. No es un dato privado; al restaurar se valida pieza a
    // pieza y lo que no exista vuelve a lo de fábrica.
    mascot: await mascotForBackup(),
  };
  const manifestUri = `${destinationUri}.manifest.json`;
  const tmpManifestUri = `${manifestUri}${tmpDest.slice(destinationUri.length)}`;
  await FileSystem.writeAsStringAsync(tmpManifestUri, JSON.stringify(manifest, null, 2));

  // 5. F6-2: renombrado atómico al completar, el manifest el ÚLTIMO
  // (su presencia con el nombre definitivo es la señal de grupo
  // completo: principal y conocimiento ya están en su sitio).
  if (knowledgeBackedUp) {
    await FileSystem.moveAsync({ from: tmpKnowledgeDest, to: knowledgeDest });
  }
  await FileSystem.moveAsync({ from: tmpDest, to: destinationUri });
  await FileSystem.moveAsync({ from: tmpManifestUri, to: manifestUri });

  // D9 (29-10-2026): la bóveda solo se activa con un respaldo reciente.
  // Auditoría completa 2026-10-31 (F3-09): crear el fichero en el
  // directorio privado NO cuenta como respaldo para la puerta: la
  // fecha se registra cuando el respaldo sale de verdad, en
  // saveBackupToFolder (backupShare), porque un fichero que nunca
  // salió del aparato no sobrevive a la pérdida que D9 protege.
  // La hoja de compartir de Android no confirma la entrega, así que
  // compartir tampoco registra: la puerta pide el guardado en
  // carpeta, y los textos de la bóveda lo dicen así.
  return destinationUri;
}

/**
 * 0.1.47: abre la copia del respaldo con la clave del teléfono, borra los
 * mensajes temporales (ttl_sec > 0) y hace VACUUM. Una base sin la columna
 * (anterior a 0.1.46, sin mensajes temporales) se deja como está.
 */
async function stripDisappearingMessages(copyUri: string): Promise<void> {
  const dek = await getDatabaseKeyHex().catch(() => null);
  const { openSqlite } = await import("../utils/openSqlite");
  const { applyDatabaseKey } = await import("../privacy/keyManager");
  const db = await openSqlite(copyUri);
  try {
    if (dek) await applyDatabaseKey(db as never, dek, "backup-strip");
    try {
      await db.execAsync("PRAGMA secure_delete = ON;");
      await db.execAsync("DELETE FROM p2p_messages WHERE ttl_sec > 0;");
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (/no such (column|table)/i.test(msg)) return;
      throw e;
    }
    await db.execAsync("VACUUM;");
  } finally {
    await db.closeAsync().catch(() => {});
  }
  for (const suffix of ["-wal", "-shm", "-journal"]) {
    try {
      await FileSystem.deleteAsync(`${copyUri}${suffix}`, { idempotent: true });
    } catch {
      /* best-effort */
    }
  }
}

/**
 * 0.1.47: tras una restauración, la copia previa (*.pre-restore-*) se
 * guardaba para siempre: una copia completa más de la base, con mensajes que
 * quizá ya debían haber desaparecido. Ahora se borra en cuanto la base
 * restaurada abre bien en el siguiente arranque. Best-effort, nunca lanza.
 *
 * T-03 de la 0.1.99 (M-31): la verificación de salud era solo de la
 * base de memoria, pero el borrado alcanzaba también las copias de
 * la de conocimiento: con la memoria sana y el conocimiento corrupto
 * se perdía la única copia buena de conocimiento. La pareja de
 * copias es la red de UNA restauración: no se borra nada mientras
 * cualquiera de las dos bases no verifique íntegra (la de memoria
 * como en F3-16; la de conocimiento, por su propia conexión de
 * rag/db, como en el checkpoint de createBackup).
 */
async function restoredDatabaseIsHealthy(
  open: () => Promise<{ getFirstAsync: Function; getAllAsync: Function }>,
): Promise<boolean> {
  try {
    return await databaseIntegrityOk(await open());
  } catch {
    return false;
  }
}

/**
 * La comprobación de salud de una base ya abierta (y con su clave
 * aplicada): se puede leer el esquema y PRAGMA integrity_check dice «ok».
 * Auditoría 0.1.146 (B-2): la usa también validateBackup con el archivo
 * candidato, ANTES de tocar la base viva; antes solo leía sqlite_master.
 */
async function databaseIntegrityOk(db: { getFirstAsync: Function; getAllAsync: Function }): Promise<boolean> {
  await db.getFirstAsync("SELECT count(*) AS n FROM sqlite_master;");
  const integrity = await db.getAllAsync("PRAGMA integrity_check;");
  return !!integrity && integrity.length === 1 && integrity[0].integrity_check === "ok";
}

/**
 * Auditoría de la casa sobre la 0.1.146 (B-2): el estado de la última
 * restauración en el arranque. Antes, si la base restaurada no pasaba la
 * comprobación, la limpieza devolvía 0 en silencio: las copias previas
 * quedaban, pero nadie le decía a la persona que podía volver atrás.
 */
export type RestoreHealth =
  | { state: "none" }
  | { state: "healthy"; deleted: number }
  | { state: "unhealthy"; bases: Array<"memory" | "knowledge"> };

/**
 * S14: el marcador durable de «restauración en curso». Se escribe
 * justo antes del primer renombrado y se borra solo cuando la
 * restauración termina entera (o cuando una vuelta atrás resuelve
 * la mezcla). Si el proceso muere entre el renombrado de la
 * principal y el del conocimiento, las bases quedan de épocas
 * distintas y cada una, por separado, puede estar «sana»: sin el
 * marcador, el siguiente arranque no tenía forma de saber que la
 * pareja no cuadra. Con él, el arranque lo detecta y lo resuelve
 * (resolveInterruptedRestore) en vez de arrancar sobre la mezcla.
 */
export const RESTORE_MARKER_NAME = "nido-restore-in-progress.json";

async function restoreMarkerUri(): Promise<string | null> {
  const dir = FileSystem.documentDirectory;
  return dir ? `${dir}SQLite/${RESTORE_MARKER_NAME}` : null;
}

/**
 * SN-4 (auditoría 2026-12-23): el marcador lista las copias previas que
 * están COMPLETAS (nombre y tamaño). Cada copia previa se escribe a un
 * temporal «nido-restore-copy-…» y solo se renombra a «….pre-restore-…»
 * cuando la copia terminó y su tamaño es el de la base; después se anota
 * aquí. El barrido del arranque solo vuelve atrás las bases cuya copia
 * figure en el marcador y siga con ese tamaño: antes tomaba la copia más
 * reciente por su nombre, y una muerte durante la copia previa de los
 * documentos ponía una copia a medias encima de la base viva intacta.
 */
type RestoreBase = "memory" | "knowledge";
interface RestoreCopy {
  name: string;
  size: number;
}
interface RestoreMarker {
  startedAt: string;
  copies?: Partial<Record<RestoreBase, RestoreCopy>>;
}

async function writeRestoreMarker(startedAt: string, copies: Partial<Record<RestoreBase, RestoreCopy>>): Promise<void> {
  const uri = await restoreMarkerUri();
  if (!uri) throw new BackupError("storage", "No se pudo acceder al almacenamiento.");
  const marker: RestoreMarker = { startedAt, copies };
  // Temporal y renombrado: un marcador a medias no se puede leer, y el
  // temporal lleva el prefijo nido-restore- que barren el arranque y el
  // borrado total.
  const tmp = uri.replace(RESTORE_MARKER_NAME, RESTORE_MARKER_TMP_NAME);
  await FileSystem.writeAsStringAsync(tmp, JSON.stringify(marker));
  await FileSystem.moveAsync({ from: tmp, to: uri });
}

const RESTORE_MARKER_TMP_NAME = "nido-restore-marker.tmp";

/** null = no hay marcador; «legacy» = marcador sin lista de copias (0.1.157 o antes) o ilegible. */
async function readRestoreMarker(sqliteDir: string): Promise<RestoreMarker | "legacy" | null> {
  let raw: string;
  try {
    raw = await FileSystem.readAsStringAsync(`${sqliteDir}${RESTORE_MARKER_NAME}`);
  } catch {
    return "legacy";
  }
  try {
    const parsed = JSON.parse(raw) as RestoreMarker;
    return parsed && typeof parsed === "object" && parsed.copies && typeof parsed.copies === "object" ? parsed : "legacy";
  } catch {
    return "legacy";
  }
}

/**
 * SN-4: las bases que tienen una copia previa en la que se puede confiar.
 * Con el marcador nuevo, solo las que el marcador anota y cuyo fichero
 * sigue ahí con el tamaño anotado. Con un marcador antiguo (sin lista),
 * como antes: las que tienen alguna copia con nombre de copia previa (hoy
 * ese nombre solo lo recibe una copia terminada, por renombrado).
 */
async function trustedRestoreCopies(sqliteDir: string, names: string[]): Promise<RestoreBase[]> {
  const marker = await readRestoreMarker(sqliteDir);
  const out: RestoreBase[] = [];
  const prefixOf = (b: RestoreBase) => `${b === "memory" ? DB_NAME : KNOWLEDGE_DB_NAME}.pre-restore-`;
  for (const base of ["memory", "knowledge"] as const) {
    if (marker === null || marker === "legacy") {
      if (names.some((n) => n.startsWith(prefixOf(base)))) out.push(base);
      continue;
    }
    const c = marker.copies?.[base];
    if (!c || typeof c.name !== "string" || typeof c.size !== "number") continue;
    if (!c.name.startsWith(prefixOf(base)) || c.name.includes("/") || !names.includes(c.name)) continue;
    const info = await FileSystem.getInfoAsync(`${sqliteDir}${c.name}`).catch(() => null); // silencio-justificado: una copia que no se puede medir no es de fiar y no se usa
    if (info?.exists && (info as { size?: number }).size === c.size) out.push(base);
  }
  return out;
}

/**
 * SN-4: copia previa completa. Se copia a un temporal, se comprueba que
 * mide lo mismo que la base (cerrada) y solo entonces se renombra al
 * nombre de copia previa. Devuelve lo que se anota en el marcador. Si
 * algo falla, no queda nada con nombre de copia previa.
 */
async function writeSafetyCopy(live: string, safetyCopy: string, tmp: string): Promise<RestoreCopy> {
  try {
    const liveInfo = await FileSystem.getInfoAsync(live);
    const expected = (liveInfo as { size?: number }).size;
    await FileSystem.copyAsync({ from: live, to: tmp });
    const got = await FileSystem.getInfoAsync(tmp);
    const size = (got as { size?: number }).size;
    if (!got.exists || typeof size !== "number" || (typeof expected === "number" && size !== expected)) {
      throw new Error(`la copia previa salió incompleta (${size ?? "?"} de ${expected ?? "?"} bytes)`);
    }
    await FileSystem.moveAsync({ from: tmp, to: safetyCopy });
    return { name: safetyCopy.slice(safetyCopy.lastIndexOf("/") + 1), size };
  } catch (e) {
    await FileSystem.deleteAsync(tmp, { idempotent: true }).catch(() => undefined); // silencio-justificado: limpiar el temporal a medias; el fallo que importa se relanza
    await FileSystem.deleteAsync(safetyCopy, { idempotent: true }).catch(() => undefined); // silencio-justificado: una copia que no se terminó no es una red
    throw e;
  }
}

async function clearRestoreMarker(): Promise<void> {
  const uri = await restoreMarkerUri();
  if (!uri) return;
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined); // silencio-justificado: borrar el marcador es de mejor esfuerzo; si falla, el barrido lo trata como restauración no confirmada y ofrece la vuelta atrás
}

async function restoreMarkerIn(names: string[]): Promise<boolean> {
  return names.includes(RESTORE_MARKER_NAME);
}

/**
 * S14: el barrido de arranque. Si el marcador sigue ahí, la última
 * restauración murió a mitad: se vuelven AMBAS bases a sus copias
 * previas (la pareja de antes, de la misma época) y se borra el
 * marcador. Devuelve true si resolvió una restauración interrumpida.
 * Si alguna base no tiene copia previa no se toca nada: el marcador
 * y las copias quedan para que la comprobación de salud ofrezca la
 * vuelta atrás desde la interfaz, como hasta ahora.
 */
export async function resolveInterruptedRestore(): Promise<boolean> {
  try {
    const dir = FileSystem.documentDirectory;
    if (!dir) return false;
    const sqliteDir = `${dir}SQLite/`;
    const names = await FileSystem.readDirectoryAsync(sqliteDir).catch(() => [] as string[]);
    if (!(await restoreMarkerIn(names))) return false;
    // SN-4: solo las bases con una copia previa completa y anotada. Una
    // base cuya copia no llegó a terminar no se sustituyó todavía (la
    // copia va antes del reemplazo): su fichero vivo es el bueno.
    const bases = await trustedRestoreCopies(sqliteDir, names);
    if (bases.length === 0) {
      // Marcador sin copias: nada que proteger; no debe quedarse
      // bloqueando cada arranque.
      await clearRestoreMarker();
      return false;
    }
    await rollbackLastRestore(bases);
    return true;
  } catch {
    return false;
  }
}

/**
 * S14 (resto, auditoría 2026-12-23): los temporales de una restauración
 * que murió a mitad. «Restaurar con clave» deja en SQLite/ una copia
 * completa del respaldo ya recifrada con la DEK de este teléfono
 * (nido-restore-<n>.db y su .knowledge.db); su finally no corre si el
 * proceso muere, y hasta ahora solo la quitaba «Borrar todo». Igual los
 * temporales del reemplazo, de las copias previas (SN-4) y de la vuelta
 * atrás. Al arrancar no hay ninguna restauración en curso, así que todo
 * nido-restore-* es huérfano; el marcador se queda (lo trata
 * resolveInterruptedRestore). Devuelve cuántos quitó. Nunca lanza.
 */
export async function sweepOrphanRestoreTemps(): Promise<number> {
  try {
    const dir = FileSystem.documentDirectory;
    if (!dir) return 0;
    const sqliteDir = `${dir}SQLite/`;
    const names = await FileSystem.readDirectoryAsync(sqliteDir).catch(() => [] as string[]); // silencio-justificado: sin listado no hay nada que barrer
    let removed = 0;
    for (const name of names) {
      if (!name.startsWith("nido-restore-") || name === RESTORE_MARKER_NAME) continue;
      try {
        await FileSystem.deleteAsync(`${sqliteDir}${name}`, { idempotent: true });
        removed++;
      } catch {
        // Uno que no se deja borrar no frena a los demás; el próximo arranque lo reintenta.
      }
    }
    return removed;
  } catch {
    return 0;
  }
}

export async function checkRestoredDatabases(): Promise<RestoreHealth> {
  try {
    const dir = FileSystem.documentDirectory;
    if (!dir) return { state: "none" };
    const sqliteDir = `${dir}SQLite/`;
    const names = await FileSystem.readDirectoryAsync(sqliteDir).catch(() => [] as string[]);
    const memoryCopies = names.filter((n) => n.startsWith(`${DB_NAME}.pre-restore-`));
    const knowledgeCopies = names.filter((n) => n.startsWith(`${KNOWLEDGE_DB_NAME}.pre-restore-`));
    const rootNames = await FileSystem.readDirectoryAsync(dir).catch(() => [] as string[]);
    const memoryLeftovers = rootNames.filter((n) => n.startsWith("restored.db"));
    const knowledgeLeftovers = rootNames.filter((n) => n.startsWith("restored.knowledge.db"));
    const needMemory = memoryCopies.length > 0 || memoryLeftovers.length > 0;
    const needKnowledge = knowledgeCopies.length > 0 || knowledgeLeftovers.length > 0;
    if (!needMemory && !needKnowledge) return { state: "none" };
    // S14: con el marcador vivo, la última restauración no terminó:
    // la pareja puede ser una mezcla de épocas aunque cada base, por
    // separado, abra sana. No se limpia nada y se ofrece la vuelta
    // atrás de las bases que tienen copia, como un caso no sano.
    if (await restoreMarkerIn(names)) {
      // SN-4: solo se ofrece volver a una copia completa y anotada.
      const withCopy = await trustedRestoreCopies(sqliteDir, names);
      return withCopy.length > 0 ? { state: "unhealthy", bases: withCopy } : { state: "none" };
    }
    // Solo si CADA base con copias pendientes abre y se puede leer
    // íntegra. Auditoría completa 2026-10-31 (F3-16): contar tablas
    // no prueba que la base restaurada esté sana: una base corrupta
    // puede responder al conteo y aun así la limpieza borraba la
    // única copia previa buena. Se exige además PRAGMA
    // integrity_check — desde T-03, de las dos bases.
    const bad: Array<"memory" | "knowledge"> = [];
    if (needMemory && !(await restoredDatabaseIsHealthy(() => getDatabase()))) bad.push("memory");
    if (
      needKnowledge &&
      !(await restoredDatabaseIsHealthy(async () => {
        const { getDb } = await import("../rag/db");
        return getDb();
      }))
    ) {
      bad.push("knowledge");
    }
    if (bad.length > 0) {
      // Solo se ofrece volver atrás a una base que TIENE copia previa.
      const withCopy = bad.filter((b) => (b === "memory" ? memoryCopies : knowledgeCopies).length > 0);
      return withCopy.length > 0 ? { state: "unhealthy", bases: withCopy } : { state: "none" };
    }
    let deleted = 0;
    for (const n of memoryCopies) {
      await FileSystem.deleteAsync(`${sqliteDir}${n}`, { idempotent: true });
      deleted++;
    }
    for (const n of knowledgeCopies) {
      await FileSystem.deleteAsync(`${sqliteDir}${n}`, { idempotent: true });
      deleted++;
    }
    for (const n of memoryLeftovers) {
      await FileSystem.deleteAsync(`${dir}${n}`, { idempotent: true });
      deleted++;
    }
    for (const n of knowledgeLeftovers) {
      await FileSystem.deleteAsync(`${dir}${n}`, { idempotent: true });
      deleted++;
    }
    return { state: "healthy", deleted };
  } catch {
    return { state: "none" };
  }
}

/**
 * Auditoría 0.1.146 (B-2): volver con un toque a la base de antes de la
 * última restauración cuando la restaurada no pasa la comprobación. Por
 * cada base pedida: se cierra su conexión, se quitan los -wal/-shm y la
 * copia previa más reciente se copia a un temporal vecino y se renombra
 * sobre la base (atómico en el mismo directorio, como la restauración).
 * La copia previa se conserva: la borra el siguiente arranque cuando la
 * base vuelta atrás pase la comprobación. La app debe reiniciarse.
 */
export async function rollbackLastRestore(bases: ReadonlyArray<"memory" | "knowledge">): Promise<void> {
  const dir = FileSystem.documentDirectory;
  if (!dir) throw new BackupError("storage", "No se pudo acceder al almacenamiento.");
  const sqliteDir = `${dir}SQLite/`;
  const names = await FileSystem.readDirectoryAsync(sqliteDir);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  // S13 en la vuelta atrás: la misma ventana cierre→renombrado que en
  // la restauración, ahora para las dos bases (la de memoria no tenía
  // barrera aquí). La capa por base de SP3-S1-N1 se anida dentro.
  beginRestoreGate();
  try {
    await rollbackBases(bases, sqliteDir, names, stamp);
  } catch (e) {
    endRestoreGate(e);
    throw e;
  }
  endRestoreGate();
  // S14: vuelta atrás completa = la mezcla quedó resuelta; el
  // marcador ya no tiene nada que señalar.
  await clearRestoreMarker();
}

async function rollbackBases(
  bases: ReadonlyArray<"memory" | "knowledge">,
  sqliteDir: string,
  names: string[],
  stamp: string,
): Promise<void> {
  for (const base of bases) {
    const live = base === "memory" ? await getDbPath() : `${sqliteDir}${KNOWLEDGE_DB_NAME}`;
    const prefix = `${base === "memory" ? live.slice(live.lastIndexOf("/") + 1) : KNOWLEDGE_DB_NAME}.pre-restore-`;
    const copies = names.filter((n) => n.startsWith(prefix)).sort();
    const latest = copies[copies.length - 1];
    if (!latest) throw new BackupError("rollback", `No hay copia previa de la base ${base} para volver atrás.`);
    // SN-3: cierre estricto también al volver atrás: renombrar la copia
    // previa debajo de una conexión viva perdería lo que esta escriba.
    if (base === "memory") {
      await closeForRestore(() => closeDatabase({ strict: true }));
    } else {
      // SP3-S1-N1: la misma ventana que en la restauración — entre
      // el cierre y el renombrado, ninguna apertura nueva puede
      // caer sobre el fichero viejo.
      beginRestoreGate();
      try {
        await closeForRestore(async () => {
          const { closeDb } = await import("../rag/db");
          await closeDb({ strict: true });
        });
      } catch (e) {
        endRestoreGate();
        throw e;
      }
    }
    for (const suffix of ["-wal", "-shm"]) {
      await FileSystem.deleteAsync(`${live}${suffix}`, { idempotent: true }).catch(() => undefined);
    }
    const tmp = `${sqliteDir}nido-restore-back-${base}-${stamp}.db`;
    try {
      try {
        await FileSystem.copyAsync({ from: `${sqliteDir}${latest}`, to: tmp });
        await FileSystem.moveAsync({ from: tmp, to: live });
      } catch {
        // M-01: sin sitio para una copia más, la previa se renombra a
        // su lugar. Se gasta la copia, pero los datos vuelven.
        await FileSystem.deleteAsync(tmp, { idempotent: true });
        await FileSystem.moveAsync({ from: `${sqliteDir}${latest}`, to: live });
      }
    } catch (e) {
      await FileSystem.deleteAsync(tmp, { idempotent: true }).catch(() => undefined);
      throw new BackupError("rollback", `No se pudo volver a la base anterior: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      if (base !== "memory") endRestoreGate();
    }
  }
}

export async function cleanupAfterSuccessfulRestore(): Promise<number> {
  const health = await checkRestoredDatabases();
  return health.state === "healthy" ? health.deleted : 0;
}

/**
 * Exporta la clave de cifrado en formato hexadecimal.
 * ADVERTENCIA: quien tenga esta clave + el backup puede leer todo.
 * El usuario debe guardarla en un lugar seguro y separado del backup.
 */
export async function exportDatabaseKey(): Promise<string> {
  const keyHex = await getDatabaseKeyHex();
  if (!keyHex) {
    throw new BackupError("noDbKey", "No se pudo obtener la clave de la base de datos.");
  }
  return keyHex;
}

/**
 * FIX 2026-10-09 (NEW-CR-1, NEW-H-1, NEW-H-2): valida un bundle portable.
 * - NEW-H-1: límite de 100MB para evitar OOM (FIX 2026-10-09 S5: el comentario
 *   decía 500MB pero el código siempre fue 100MB)
 * - NEW-H-2: valida la forma del manifest (no solo JSON.parse)
 */
/**
 * F6-5: escáner incremental del bundle portable. El bundle es un JSON
 * plano ({format, version, manifest, db, knowledge}) cuyos valores
 * grandes (db, knowledge) son strings base64: cargarlo entero con
 * readAsStringAsync + JSON.parse hacía coexistir el texto completo y
 * cada string decodificada. Este escáner recorre el texto por bloques
 * con una máquina de estados carácter a carácter: del manifest solo
 * retiene su JSON crudo (pequeño, con tope), de db/knowledge solo
 * cuenta caracteres y, si hay sumidero, entrega los bytes decodificados
 * bloque a bloque. Lo que no es esa forma plana lanza SyntaxError,
 * como hacía JSON.parse.
 */
const MANIFEST_RAW_MAX = 4 * 1024 * 1024;
const B64_FLUSH_CHARS = 4 * 65_536;

export interface BundleScan {
  format: string | null;
  manifestRaw: string | null;
  dbChars: number;
  dbIsString: boolean;
  knowledgeChars: number;
  knowledgeIsString: boolean;
}

type ScanSink = (field: "db" | "knowledge", bytes: Uint8Array) => void;

class BundleScanner {
  private mode:
    | "beforeObject" | "keyOrEnd" | "keyString" | "colon" | "valueStart"
    | "captureString" | "streamString" | "skipString"
    | "captureBalanced" | "skipBalanced" | "tokenValue" | "afterValue" | "done" = "beforeObject";
  private key = "";
  private keyEscaped = false;
  private strBuf = "";
  private strEscaped = false;
  private uniBuf: string | null = null;
  private depth = 0;
  private balInString = false;
  private balEscaped = false;
  private tokenBuf = "";
  private b64Buf = "";
  readonly result: BundleScan = {
    format: null, manifestRaw: null, dbChars: 0, dbIsString: false, knowledgeChars: 0, knowledgeIsString: false,
  };

  constructor(private readonly sink?: ScanSink) {}

  private fail(): never {
    throw new SyntaxError("bundle JSON inválido");
  }

  /** Resuelve un carácter dentro de un string JSON (con escapes). Devuelve null si el escape sigue. */
  private unescapeChar(ch: string): string | null {
    if (this.uniBuf !== null) {
      this.uniBuf += ch;
      if (this.uniBuf.length < 4) return null;
      const code = parseInt(this.uniBuf, 16);
      this.uniBuf = null;
      this.strEscaped = false;
      return Number.isNaN(code) ? "�" : String.fromCharCode(code);
    }
    if (!this.strEscaped) {
      if (ch === "\\") {
        this.strEscaped = true;
        return null;
      }
      return ch;
    }
    switch (ch) {
      case "u": this.uniBuf = ""; return null;
      case "n": this.strEscaped = false; return "\n";
      case "t": this.strEscaped = false; return "\t";
      case "r": this.strEscaped = false; return "\r";
      case "b": this.strEscaped = false; return "\b";
      case "f": this.strEscaped = false; return "\f";
      default: this.strEscaped = false; return ch; // \" \\ \/ y cualquier otro: el carácter tal cual
    }
  }

  private flushB64(field: "db" | "knowledge", final: boolean): void {
    if (!this.sink) {
      this.b64Buf = "";
      return;
    }
    const take = final ? this.b64Buf.length : this.b64Buf.length - (this.b64Buf.length % 4);
    if (take === 0) return;
    const part = this.b64Buf.slice(0, take);
    this.b64Buf = this.b64Buf.slice(take);
    this.sink(field, decodeBase64Chunk(part));
  }

  private feedStreamSlice(slice: string): void {
    const field = this.key as "db" | "knowledge";
    if (field === "db") this.result.dbChars += slice.length;
    else this.result.knowledgeChars += slice.length;
    if (!this.sink) return;
    this.b64Buf += slice;
    if (this.b64Buf.length >= B64_FLUSH_CHARS) this.flushB64(field, false);
  }

  private endStreamString(): void {
    const field = this.key as "db" | "knowledge";
    this.flushB64(field, true);
    this.mode = "afterValue";
  }

  private beginValue(ch: string): void {
    if (ch === '"') {
      this.strEscaped = false;
      this.uniBuf = null;
      if (this.key === "db" || this.key === "knowledge") {
        if (this.key === "db") this.result.dbIsString = true;
        else this.result.knowledgeIsString = true;
        this.b64Buf = "";
        this.mode = "streamString";
      } else if (this.key === "format") {
        this.strBuf = "";
        this.mode = "captureString";
      } else {
        this.mode = "skipString";
      }
      return;
    }
    if (ch === "{" || ch === "[") {
      this.depth = 1;
      this.balInString = false;
      this.balEscaped = false;
      if (this.key === "manifest") {
        this.strBuf = ch;
        this.mode = "captureBalanced";
      } else {
        this.mode = "skipBalanced";
      }
      return;
    }
    if (ch === "," || ch === "}") this.fail();
    this.tokenBuf = ch;
    this.mode = "tokenValue";
  }

  private endToken(endCh: string): void {
    if (this.key === "manifest") this.result.manifestRaw = this.tokenBuf.trim() || null;
    this.tokenBuf = "";
    this.mode = endCh === "}" ? "done" : "keyOrEnd";
  }

  feed(text: string): void {
    let i = 0;
    while (i < text.length) {
      // Los strings (base64 de las bases, sobre todo) se recorren por
      // tramos entre comillas/barras: carácter a carácter, la
      // concatenación del búfer sería cuadrática en bundles grandes.
      if (
        (this.mode === "streamString" || this.mode === "captureString" || this.mode === "skipString") &&
        !this.strEscaped &&
        this.uniBuf === null
      ) {
        let j = i;
        while (j < text.length && text[j] !== '"' && text[j] !== "\\") j++;
        if (j > i) {
          const slice = text.slice(i, j);
          if (this.mode === "streamString") this.feedStreamSlice(slice);
          else if (this.mode === "captureString") this.strBuf += slice;
          i = j;
          continue;
        }
        // text[i] es '"' o '\\': lo resuelve el camino por carácter.
      }
      const ch = text[i];
      i++;
      switch (this.mode) {
        case "beforeObject":
          if (ch === "{") this.mode = "keyOrEnd";
          else if (!/\s/.test(ch)) this.fail();
          break;
        case "keyOrEnd":
          if (ch === '"') {
            this.key = "";
            this.keyEscaped = false;
            this.mode = "keyString";
          } else if (ch === "}") this.mode = "done";
          else if (ch !== "," && !/\s/.test(ch)) this.fail();
          break;
        case "keyString": {
          if (this.keyEscaped) {
            this.key += ch === "n" ? "\n" : ch === "t" ? "\t" : ch;
            this.keyEscaped = false;
          } else if (ch === "\\") this.keyEscaped = true;
          else if (ch === '"') this.mode = "colon";
          else this.key += ch;
          break;
        }
        case "colon":
          if (ch === ":") this.mode = "valueStart";
          else if (!/\s/.test(ch)) this.fail();
          break;
        case "valueStart":
          if (!/\s/.test(ch)) this.beginValue(ch);
          break;
        case "captureString": {
          if (ch === '"' && !this.strEscaped && this.uniBuf === null) {
            this.result.format = this.strBuf;
            this.strBuf = "";
            this.mode = "afterValue";
          } else {
            const c = this.unescapeChar(ch);
            if (c !== null) this.strBuf += c;
          }
          break;
        }
        case "streamString": {
          if (ch === '"' && !this.strEscaped && this.uniBuf === null) {
            this.endStreamString();
          } else {
            const c = this.unescapeChar(ch);
            if (c !== null) this.feedStreamSlice(c);
          }
          break;
        }
        case "skipString": {
          if (ch === '"' && !this.strEscaped && this.uniBuf === null) this.mode = "afterValue";
          else this.unescapeChar(ch);
          break;
        }
        case "captureBalanced":
        case "skipBalanced": {
          const capture = this.mode === "captureBalanced";
          if (capture) {
            this.strBuf += ch;
            if (this.strBuf.length > MANIFEST_RAW_MAX) this.fail();
          }
          if (this.balInString) {
            if (this.balEscaped) this.balEscaped = false;
            else if (ch === "\\") this.balEscaped = true;
            else if (ch === '"') this.balInString = false;
          } else if (ch === '"') this.balInString = true;
          else if (ch === "{" || ch === "[") this.depth++;
          else if (ch === "}" || ch === "]") {
            this.depth--;
            if (this.depth === 0) {
              if (capture) {
                this.result.manifestRaw = this.strBuf;
                this.strBuf = "";
              }
              this.mode = "afterValue";
            }
          }
          break;
        }
        case "tokenValue":
          if (ch === "," || ch === "}") this.endToken(ch);
          else this.tokenBuf += ch;
          break;
        case "afterValue":
          if (ch === ",") this.mode = "keyOrEnd";
          else if (ch === "}") this.mode = "done";
          else if (!/\s/.test(ch)) this.fail();
          break;
        case "done":
          if (!/\s/.test(ch)) this.fail();
          break;
      }
    }
  }

  finish(): BundleScan {
    if (this.mode !== "done") this.fail();
    return this.result;
  }
}

async function scanBundle(bundleUri: string, sink?: ScanSink): Promise<BundleScan> {
  const scanner = new BundleScanner(sink);
  for await (const text of readTextChunks(bundleUri)) scanner.feed(text);
  return scanner.finish();
}

/** Escritor por bloques sobre la API nueva de ficheros (FileHandle). */
interface ChunkWriter {
  writeText(s: string): void;
  writeBytes(b: Uint8Array): void;
  /** Bytes pedidos hasta ahora. */
  written(): number;
  close(): void;
}

/** Lo que se junta antes de abrir un documento elegido: el respaldo más grande son 100 aperturas. */
const DOCUMENT_BLOCK_BYTES = 1024 * 1024;

async function openChunkWriter(uri: string): Promise<ChunkWriter> {
  // Import diferido de la API nueva, como holdWithExpoFile en
  // secureDatabase: el import estático de "expo-file-system" (ESM
  // puro) rompe los tests de componentes de Jest, que solo mapean
  // la legada; la API nueva solo se necesita al crear/extraer un
  // bundle de verdad.
  const { File, FileMode } = await import("expo-file-system");
  const file = new File(uri);
  const encoder = new TextEncoder();
  if (uri.startsWith("content://")) {
    // Un documento de una carpeta elegida no se escribe con open(): en
    // Android, expo-file-system se queda con el descriptor pero suelta a su
    // dueño, y en cuanto pasa el recolector de basura la escritura falla a
    // mitad. Con eso, guardar el respaldo en una carpeta falló en la 0.1.155
    // y la 0.1.156 (tablet emulada, 2026-12-22). Cada bloque abre el
    // documento, añade lo suyo y lo cierra.
    let parts: Uint8Array[] = [];
    let held = 0;
    let total = 0;
    const flush = () => {
      if (held === 0) return;
      const block = new Uint8Array(held);
      let at = 0;
      for (const part of parts) {
        block.set(part, at);
        at += part.length;
      }
      parts = [];
      held = 0;
      file.write(block, { append: true });
    };
    const writeBytes = (b: Uint8Array) => {
      if (b.length === 0) return;
      parts.push(b);
      held += b.length;
      total += b.length;
      if (held >= DOCUMENT_BLOCK_BYTES) flush();
    };
    return { writeText: (s) => writeBytes(encoder.encode(s)), writeBytes, written: () => total, close: flush };
  }
  try {
    file.create();
  } catch {
    /* ya existe: Truncate lo deja a cero al abrir */
  }
  const handle = file.open(FileMode.Truncate);
  let total = 0;
  const writeBytes = (b: Uint8Array) => {
    if (b.length === 0) return;
    handle.writeBytes(b);
    total += b.length;
  };
  return { writeText: (s) => writeBytes(encoder.encode(s)), writeBytes, written: () => total, close: () => handle.close() };
}

async function validateBundle(bundleUri: string, keyHex?: string): Promise<BackupValidation> {
  const info = await FileSystem.getInfoAsync(bundleUri);
  if (!info.exists) {
    return { valid: false, reason: "El archivo no existe.", reasonCode: "notFound" };
  }
  const size = (info as any).size ?? 0;
  if (size > MAX_BUNDLE_BYTES) {
    return { valid: false, reason: "El bundle es demasiado grande.", reasonCode: "tooLarge" };
  }
  if (size < 100) {
    return { valid: false, reason: "El bundle es demasiado pequeño.", reasonCode: "tooSmall" };
  }

  // F6-5: la validación escanea el bundle por bloques (scanBundle);
  // ya no coexisten el texto entero y el objeto parseado con sus
  // strings base64 completas.
  // EC-5 (F6-1, ROMPER Tanda F): el escaneo alimenta a la vez los
  // hashes de las dos bases decodificadas — el de bytes reales y el
  // legacy de ≤0.1.61 para la principal, el de bytes para el
  // conocimiento — para que la PUERTA compruebe lo mismo que la
  // extracción y la restauración comprueban después (abajo). Antes
  // esta puerta no calculaba ningún SHA ni comparaba el fingerprint:
  // un bundle con la base manipulada y el manifest intacto pasaba la
  // puerta y solo caía al extraer. Un solo camino, fail-closed por
  // construcción: lo que la puerta declara válido es lo que la
  // extracción entregará.
  const dbHasher = createSha256();
  const dbLegacyHasher = createSha256();
  const kbHasher = createSha256();
  const hashSink: ScanSink = (field, bytes) => {
    if (field === "db") {
      dbHasher.update(bytes);
      dbLegacyHasher.update(legacyUtf8OfChunk(bytes));
    } else {
      kbHasher.update(bytes);
    }
  };
  let scan: BundleScan;
  try {
    scan = await scanBundle(bundleUri, hashSink);
  } catch {
    return { valid: false, reason: "El bundle no es JSON válido.", reasonCode: "notJson" };
  }

  if (scan.format !== "nidobackup") {
    return { valid: false, reason: "Formato de bundle no reconocido.", reasonCode: "unknownFormat" };
  }
  let manifestParsed: unknown = null;
  if (scan.manifestRaw !== null) {
    try {
      manifestParsed = JSON.parse(scan.manifestRaw);
    } catch {
      return { valid: false, reason: "El bundle no es JSON válido.", reasonCode: "notJson" };
    }
  }
  if (!manifestParsed || typeof manifestParsed !== "object") {
    return { valid: false, reason: "El bundle no tiene manifest válido.", reasonCode: "noManifest" };
  }
  if (!scan.dbIsString || scan.dbChars < 100) {
    return { valid: false, reason: "El bundle no tiene base de datos válida.", reasonCode: "noDatabase" };
  }
  const m = manifestParsed as Record<string, unknown>;
  // Hasta la 0.1.156 la huella de la clave salía vacía (null) y aquí se
  // exigía: ningún respaldo portable se podía restaurar. Sin ella el respaldo
  // sigue siendo comprobable: el SHA dice si está entero, y la clave, al
  // abrirlo, si es la suya. Se acepta, y solo se rechaza lo que no es texto.
  const fingerprint = m.dekFingerprint ?? null;
  if (typeof m.sha256 !== "string" || (fingerprint !== null && typeof fingerprint !== "string")) {
    return { valid: false, reason: "El manifest está incompleto (falta SHA o fingerprint).", reasonCode: "manifestIncomplete" };
  }
  const mInfo = backupManifestInfo(m);
  if (mInfo.tooNew) {
    return { valid: false, reason: "Este respaldo es de una versión más nueva de NIDO. Actualiza NIDO para restaurarlo.", reasonCode: "tooNew" };
  }

  // EC-5 (F6-1): la comprobación completa, la misma vara que el
  // camino crudo aplica al .db extraído (K1/K2): el SHA-256 del
  // manifest tiene que ser el de los bytes que el bundle trae (en su
  // clase, bytes o legacy), la huella del conocimiento declarada
  // tiene que ser la de su base, y el fingerprint tiene que ser el
  // de la clave de ESTE teléfono cuando hay clave con la que
  // compararlo. Sin esto la puerta mentía: decía «válido» de un
  // bundle que la restauración iba a rechazar.
  const actualSha =
    m.sha256Kind === SHA256_KIND_BYTES ? hexOfBytes(dbHasher.digest()) : hexOfBytes(dbLegacyHasher.digest());
  if (actualSha.toLowerCase() !== (m.sha256 as string).toLowerCase()) {
    return { valid: false, reason: "El backup está corrupto (SHA-256 no coincide).", reasonCode: "corrupt" };
  }
  if (typeof m.knowledgeSha256 === "string" && m.knowledgeSha256) {
    if (scan.knowledgeChars === 0 || hexOfBytes(kbHasher.digest()).toLowerCase() !== m.knowledgeSha256.toLowerCase()) {
      return { valid: false, reason: "El respaldo de conocimiento está corrupto (SHA-256 no coincide).", reasonCode: "corrupt" };
    }
  }
  // Con la clave que lo va a abrir: la de este teléfono o, al restaurar con
  // clave, la que escribió la persona. Comparar siempre con la del teléfono
  // haría imposible traer un respaldo de otro.
  const openWith = keyHex ?? (await getDatabaseKeyHex().catch(() => null)); // silencio-justificado: sin clave legible no hay huella que comparar; el SHA de arriba ya se comprobó y la apertura decide
  if (fingerprint && openWith && keyFingerprint(openWith) !== fingerprint.toLowerCase()) {
    return { valid: false, reason: "Este backup es de otra instalación (clave distinta).", reasonCode: "otherInstall" };
  }

  return { valid: true, sizeBytes: size, info: mInfo };
}

/**
 * Valida que un archivo sea un backup válido:
 * - Existe y tiene tamaño mínimo.
 * - Tiene el magic header de SQLite (no es un archivo de texto aleatorio).
 *
 * BK-4 FIX: antes solo verificaba existencia y tamaño. Ahora verifica
 * el header mágico para descartar archivos que no son bases SQLite.
 */
export interface BackupValidation {
  valid: boolean;
  sizeBytes?: number;
  /** Motivo en español, para registros y pruebas (no se muestra tal cual). */
  reason?: string;
  /**
   * Auditoría 0.1.112, bloque 8: el motivo como código estable, para que
   * la pantalla lo diga en el idioma de la app (backup.invalidReasons.*).
   */
  reasonCode?: BackupInvalidReason;
  /** Lo que dice el manifest, si había uno (para avisar antes de restaurar). */
  info?: BackupManifestInfo;
}

/** La marca con la que empieza un respaldo de NIDO PC («NID1» en base64). */
const PC_BACKUP_MAGIC_B64 = "TklEMQ==";

async function startsWithPcBackupMagic(uri: string): Promise<boolean> {
  try {
    const head = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
      position: 0,
      length: 4,
    });
    return head === PC_BACKUP_MAGIC_B64;
  } catch {
    // silencio-justificado: si no se puede leer la cabecera, sigue la
    // validación de siempre, que decide con la apertura de prueba.
    return false;
  }
}

/**
 * ¿Es un respaldo portable? Se decide por lo que el fichero TRAE, no por
 * cómo se llama (hallazgo N-01, 2026-12-21). El selector de documentos
 * de Android no conserva el nombre: su copia en caché es un UUID con la
 * última extensión («….json»), así que un «….nidobackup.json» llegaba
 * sin su nombre, se trataba como una base suelta y se rechazaba: el
 * respaldo que NIDO comparte no se podía restaurar desde la pantalla.
 * El nombre se sigue aceptando; la cabecera decide cuando falta. Una
 * base cifrada empieza por bytes al azar y una sin cifrar por «SQLite
 * format 3»: ninguna abre como un objeto JSON con su primera clave.
 */
export async function isPortableBundle(uri: string): Promise<boolean> {
  if (uri.endsWith(".nidobackup.json")) return true;
  try {
    const b64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
      position: 0,
      length: 48,
    });
    const head = String.fromCharCode(...decodeBase64Chunk(b64));
    return /^(?:\u00ef\u00bb\u00bf)?\s*\{\s*"[a-zA-Z]+"\s*:/.test(head);
  } catch {
    // silencio-justificado: si la cabecera no se puede leer, sigue la
    // validación de base suelta, que decide con la apertura de prueba.
    return false;
  }
}

/** `keyHex`: la clave que lo va a abrir, si no es la de este teléfono (restaurar con clave). */
export async function validateBackup(uri: string, keyHex?: string): Promise<BackupValidation> {
  try {
    // FIX 2026-10-09 (NEW-CR-1): si es un bundle, validar el contenido extraído.
    // Antes rechazaba el bundle por no tener header SQLite.
    if (await isPortableBundle(uri)) {
      return await validateBundle(uri, keyHex);
    }
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) {
      return { valid: false, reason: "El archivo no existe.", reasonCode: "notFound" };
    }
    const size = (info as any).size ?? 0;
    if (size < 1024) {
      return { valid: false, reason: "El archivo es demasiado pequeño para ser un backup válido.", reasonCode: "tooSmall" };
    }
    // VA-05: el tope es por fichero candidato, el mismo para el bundle
    // que para el crudo (nació con nombre de bundle, pero no es una
    // constante del formato). Sin él, esta ruta pasaba directa a la
    // apertura de prueba y un .db de varios GB pagaba el coste nativo
    // y el integrity_check entero que el tope nació para evitar.
    if (size > MAX_BUNDLE_BYTES) {
      return { valid: false, reason: "El archivo es demasiado grande para ser un backup válido.", reasonCode: "tooLarge" };
    }
    // Auditoría 2026-12-15 (PA19, paridad con NIDO PC): un respaldo de NIDO
    // PC empieza por la marca «NID1». Los formatos no se cruzan; decirlo es
    // mejor que «la clave de este teléfono no lo abre». Para llevar la
    // memoria entre la PC y el móvil está la memoria portable.
    if (await startsWithPcBackupMagic(uri)) {
      return { valid: false, reason: "Es un respaldo de NIDO PC: solo se restaura en NIDO PC.", reasonCode: "fromComputer" };
    }
    // FIX 2026-10-09 (B13): NO rechazar por magic header. SQLCipher cifra el
    // header por defecto (default_plaintext_header_size=0), así que un backup
    // real NO empieza con "SQLite format 3". En su lugar, hacer trial-open
    // con el DEK actual: si abre, es un backup válido nuestro.
    // (El check de header anterior rompía la restauración en producción.)
    // A5 (auditoría 2026-10-10): un backup solo es válido si se VERIFICÓ por
    // alguna vía: apertura de prueba con la clave, o manifest con SHA-256
    // correcto. Antes, si la apertura fallaba por un error técnico y no
    // había manifest, cualquier archivo de más de 1 KB se aceptaba y
    // sobrescribía la base viva.
    let trialOpenOk = false;
    let manifestVerified = false;
    let parsedInfo: BackupManifestInfo | undefined;
    let dekPresent = false;
    try {
      const { getDatabaseKeyHex, applyDatabaseKey } = await import("../privacy/keyManager");
      const dekHex = await getDatabaseKeyHex().catch(() => null);
      dekPresent = !!dekHex;
      const { openSqlite } = await import("../utils/openSqlite");
      if (dekHex) {
        const db = await openSqlite(uri);
        try {
          await applyDatabaseKey(db as any, dekHex, "backup-validate");
        } catch {
          await (db as any).closeAsync().catch(() => {});
          return { valid: false, reason: "El backup no se puede abrir con la clave actual (es de otra instalación o está corrupto).", reasonCode: "wontOpen" };
        }
        // Auditoría 0.1.146 (B-2): abrir con la clave no prueba que la
        // base esté entera. Antes de sobrescribir la viva, el candidato
        // pasa la misma comprobación que la base restaurada en el arranque.
        let healthy = false;
        try {
          healthy = await databaseIntegrityOk(db as any);
        } catch {
          healthy = false;
        }
        await (db as any).closeAsync().catch(() => {});
        if (!healthy) {
          return { valid: false, reason: "El backup no pasó la comprobación de integridad (PRAGMA integrity_check).", reasonCode: "integrity" };
        }
        // Si llegamos aquí, el DEK abre la DB y está íntegra → backup válido.
        trialOpenOk = true;
      }
      // Si no hay DEK (instalación fresca), no podemos hacer trial-open.
      // Continuar con validación de manifest (K1/K2).
    } catch {
      // Si el trial-open falla por error técnico, continuar con validación básica.
    }
    // 0.1.29 (B-1, auditoría ofensiva 2026-10-12): con clave en el teléfono
    // la única prueba que vale es abrir el archivo con ella. Un manifest no
    // va firmado: basura + manifest con el SHA recalculado lo pasaba si la
    // apertura de prueba no llegaba a ejecutarse (error técnico).
    if (dekPresent && !trialOpenOk) {
      return { valid: false, reason: "No se pudo comprobar el backup con la clave de este teléfono.", reasonCode: "cantVerify" };
    }
    // FIX 2026-10-09 (K1/K2): verificar manifest — SHA-256 del archivo y
    // fingerprint del DEK. Si el backup es de otra instalación (DEK distinto),
    // se rechaza ANTES de sobrescribir la DB viva.
    try {
      const manifestUri = `${uri}.manifest.json`;
      const manifestInfo = await FileSystem.getInfoAsync(manifestUri);
      if (manifestInfo.exists) {
        const manifestRaw = await FileSystem.readAsStringAsync(manifestUri);
        let manifest: any;
        try {
          manifest = JSON.parse(manifestRaw);
        } catch {
          return { valid: false, reason: "El manifest está corrupto (JSON inválido).", reasonCode: "corrupt" };
        }
        // FIX 2026-10-09 (NEW-H-2): validar forma del manifest en path .db crudo.
        if (!manifest || typeof manifest !== "object") {
          return { valid: false, reason: "El manifest no es un objeto válido.", reasonCode: "corrupt" };
        }
        // K2: verificar SHA-256.
        // FIX 2026-10-09 (H-5): fail-closed si no se puede calcular el SHA.
        // FIX 2026-10-09 (K2-FAILOPEN): fail-closed si el manifest no trae SHA.
        // Un backup con manifest pero sin SHA no se puede verificar → rechazar.
        // FIX 2026-10-09 (K2-TYPEFAIL): verificar tipo string. Un sha256 truthy
        // no-string (ej. número) haría throw en .toLowerCase(), el catch externo
        // lo tragaría y el check se saltaría (fail-open).
        if (typeof manifest.sha256 !== "string" || !manifest.sha256) {
          return { valid: false, reason: "El manifest no incluye SHA-256 válido (no se puede verificar integridad).", reasonCode: "manifestIncomplete" };
        }
        parsedInfo = backupManifestInfo(manifest);
        if (parsedInfo.tooNew) {
          return { valid: false, reason: "Este respaldo es de una versión más nueva de NIDO. Actualiza NIDO para restaurarlo.", reasonCode: "tooNew" };
        }
        // Manifest nuevo: SHA-256 real de los bytes. Manifest de 0.1.61 o
        // anterior (sin sha256Kind): el cálculo de entonces.
        const actualSha =
          manifest.sha256Kind === SHA256_KIND_BYTES ? await sha256File(uri) : await legacySha256File(uri);
        if (!actualSha) {
          return { valid: false, reason: "No se pudo verificar la integridad (SHA-256).", reasonCode: "cantVerify" };
        }
        if (actualSha.toLowerCase() !== manifest.sha256.toLowerCase()) {
          return { valid: false, reason: "El backup está corrupto (SHA-256 no coincide).", reasonCode: "corrupt" };
        }
        // K1: verificar DEK fingerprint.
        // FIX 2026-10-09 (K2-TYPEFAIL): mismo guard de tipo para dekFingerprint.
        if (manifest.dekFingerprint) {
          if (typeof manifest.dekFingerprint !== "string") {
            return { valid: false, reason: "El manifest tiene fingerprint inválido.", reasonCode: "corrupt" };
          }
          const currentDek = await getDatabaseKeyHex().catch(() => null);
          if (currentDek && keyFingerprint(currentDek) !== manifest.dekFingerprint.toLowerCase()) {
            return { valid: false, reason: "Este backup es de otra instalación (clave distinta). No se puede restaurar.", reasonCode: "otherInstall" };
          }
        }
        manifestVerified = true;
      }
    } catch {
      // Error al leer o verificar el manifest: no cuenta como verificado.
    }
    if (!trialOpenOk && !manifestVerified) {
      return {
        valid: false,
        reason:
          "No se pudo verificar el backup: no abre con la clave de este dispositivo y no trae un manifest válido.",
        reasonCode: "cantVerify",
      };
    }
    return { valid: true, sizeBytes: size, ...(parsedInfo ? { info: parsedInfo } : {}) };
  } catch (e) {
    return { valid: false, reason: e instanceof Error ? e.message : "Error desconocido.", reasonCode: "unknown" };
  }
}

/**
 * Restaura un backup: valida antes de sobrescribir, cierra la conexión,
 * reemplaza el archivo, y hace rollback automático si algo falla.
 *
 * BK-2 FIX: cierra la base antes de reemplazar el archivo.
 * BK-3 FIX: valida el backup ANTES de sobrescribir; rollback automático.
 *
 * ADVERTENCIA: esto sobrescribe los datos actuales. La app debe reiniciarse después.
 */
export async function restoreBackup(backupUri: string): Promise<{ knowledgeIncluded: boolean }> {
  // 0.1.29 (B-1): sin clave en este teléfono no hay forma de comprobar el
  // respaldo (ni de abrirlo después): validateBackup solo podía fiarse del
  // manifest, que no va firmado, y aceptaba un archivo fabricado. Se
  // rechaza y la pantalla ofrece «Restaurar con clave», que sí lo abre con
  // la clave que guardó el usuario antes de tocar nada.
  const dek = await getDatabaseKeyHex().catch(() => null);
  if (!dek) {
    throw new BackupError(
      "noDeviceKey",
      "Este teléfono no tiene una clave de cifrado disponible: usa «Restaurar con clave».",
    );
  }

  // FIX 2026-10-09 (CR-1): si es un bundle portable, extraer primero.
  let actualUri = backupUri;
  const extracted: string[] = [];
  if (await isPortableBundle(backupUri)) {
    const dir = FileSystem.documentDirectory;
    if (!dir) throw new BackupError("storage", "No se pudo acceder al almacenamiento.");
    actualUri = await extractPortableBundle(backupUri, dir);
    extracted.push(actualUri, `${actualUri}.manifest.json`, knowledgeBackupUriFor(actualUri));
  }
  try {
    const knowledgeIncluded = (await findKnowledgeBackup(actualUri)) !== null;
    await restoreExtracted(actualUri);
    await restoreMascotFromManifest(`${actualUri}.manifest.json`);
    return { knowledgeIncluded };
  } finally {
    // 0.1.29 (B-3): los archivos extraídos del bundle (restored.db, su
    // manifest y la base de conocimiento) ya no se quedan para siempre en
    // documentos tras restaurar o fallar. Estaban cifrados, pero eran una
    // copia completa más de los datos.
    for (const uri of extracted) {
      try {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      } catch { /* best-effort */ }
    }
  }
}

/** El aspecto de la mascota y si va escondida, para el manifest. Sin poder leerlo, el respaldo sigue sin él. */
async function mascotForBackup(): Promise<{ look: unknown; hidden: boolean } | null> {
  try {
    const { getMascotLook, getMascotHidden } = await import("../models/settings");
    const look = await getMascotLook();
    return look ? { look, hidden: await getMascotHidden() } : null;
  } catch {
    // silencio-justificado: el aspecto de la mascota no puede impedir un respaldo
    return null;
  }
}

/**
 * Tras restaurar: si el manifest trae cómo iba vestida la mascota, se pone.
 * Lo que no se reconozca vuelve a lo de fábrica (`readLook`). Un respaldo de
 * antes, sin ese campo, no cambia nada.
 */
export async function restoreMascotFromManifest(manifestUri: string): Promise<boolean> {
  try {
    const info = await FileSystem.getInfoAsync(manifestUri);
    if (!info.exists) return false;
    const manifest = JSON.parse(await FileSystem.readAsStringAsync(manifestUri)) as { mascot?: { look?: unknown; hidden?: unknown } | null };
    const saved = manifest?.mascot;
    if (!saved || typeof saved !== "object" || !saved.look) return false;
    const { readLook } = await import("../mascot/look");
    const { setMascotLook, setMascotHidden } = await import("../models/settings");
    await setMascotLook(readLook(saved.look));
    await setMascotHidden(saved.hidden === true);
    return true;
  } catch (e) {
    // El aspecto de la mascota no deshace una restauración que ya salió bien.
    console.warn("[backup] no se pudo poner la mascota del respaldo:", e instanceof Error ? e.message : String(e));
    return false;
  }
}

async function restoreExtracted(actualUri: string): Promise<void> {
  // 1. Validar ANTES de tocar nada (BK-3) — y antes de la puerta: la
  // validación abre el RESPALDO por su cuenta, nunca las bases vivas.
  const validation = await validateBackup(actualUri);
  if (!validation.valid) {
    throw new BackupError("invalid", `Backup inválido: ${validation.reason}`, validation.reasonCode);
  }

  // S13: desde aquí hasta el final, las bases vivas se cierran, se
  // les borran los sidecars y se renombran los archivos nuevos. La
  // puerta de restauración hace que ninguna apertura atraviese esa
  // ventana: quien llegue espera a que la restauración termine (y
  // si esta falla, recibe su error en vez de abrir una mezcla).
  beginRestoreGate();
  try {
    await restoreExtractedValidated(actualUri);
  } catch (e) {
    endRestoreGate(e);
    throw e;
  }
  endRestoreGate();
}

/** La base de conocimiento que acompaña a un respaldo, o null si no trae. */
async function findKnowledgeBackup(actualUri: string): Promise<string | null> {
  // A2: nombre canónico; se acepta también el sufijo antiguo por si el
  // usuario conserva archivos extraídos con una versión anterior.
  for (const uri of [knowledgeBackupUriFor(actualUri), `${actualUri}.knowledge.db`]) {
    if ((await FileSystem.getInfoAsync(uri)).exists) return uri;
  }
  return null;
}

/** Juzga el conocimiento del respaldo sin tocar ninguna base viva. */
async function assertKnowledgeBackupValid(actualUri: string, knowledgeBackupUri: string): Promise<void> {
  const kbValidation = await validateBackup(knowledgeBackupUri);
  if (!kbValidation.valid) {
    throw new BackupError("invalid", `El respaldo de conocimiento no es válido: ${kbValidation.reason}`, kbValidation.reasonCode);
  }
  // F3-08: si el manifest de la principal declara la huella del
  // conocimiento, se comprueba. Los respaldos anteriores no la declaran
  // y se aceptan como antes (la apertura de prueba ya lo juzgó).
  try {
    const m = JSON.parse(await FileSystem.readAsStringAsync(`${actualUri}.manifest.json`));
    if (typeof m?.knowledgeSha256 === "string" && m.knowledgeSha256) {
      const actualKbSha = await sha256File(knowledgeBackupUri);
      if (!actualKbSha || actualKbSha.toLowerCase() !== m.knowledgeSha256.toLowerCase()) {
        throw new BackupError("invalid", "El respaldo de conocimiento está corrupto (SHA-256 no coincide).", "corrupt");
      }
    }
  } catch (e) {
    if (e instanceof BackupError) throw e;
    // Sin manifest legible no hay huella que comprobar.
  }
}

/**
 * M-01 (auditoría de las dos NIDO, 2026-12-21): la vuelta atrás de una
 * restauración que falló. Antes COPIABA la copia previa sobre la base
 * viva: con el disco lleno (justo la causa más corriente del fallo) esa
 * copia fallaba también, el fallo se tragaba, el marcador se borraba y
 * el arranque siguiente, al ver una base sana, borraba la única copia
 * de los datos actuales. Ahora:
 *  - se RENOMBRA, que no necesita espacio y es atómico;
 *  - el marcador solo se borra si TODO volvió a su sitio. Si algo no
 *    volvió, marcador y copia se quedan: el arranque no limpia nada y
 *    ofrece la vuelta atrás;
 *  - lo que se lanza dice cuál de las dos cosas pasó.
 */
async function undoRestore(
  items: Array<{ copy: string | null; live: string }>,
  cause: unknown,
  what: string,
  code: "rollback" | "storage" = "rollback",
): Promise<never> {
  const why = cause instanceof Error ? cause.message : String(cause);
  let allBack = true;
  for (const { copy, live } of items) {
    if (!copy) continue;
    try {
      await FileSystem.moveAsync({ from: copy, to: live });
    } catch {
      allBack = false;
    }
  }
  if (!allBack) {
    throw new BackupError(
      "rollbackPending",
      `${what} y los datos de antes no se pudieron devolver a su sitio todavía; su copia sigue guardada: ${why}`,
    );
  }
  await clearRestoreMarker();
  throw new BackupError(code, `${what} y se revirtió: ${why}`);
}

/**
 * SN-3: un cierre estricto que no cierra se convierte en BackupError
 * «busy» (la pantalla lo dice en el idioma de la app). Cualquier otro
 * error sale tal cual.
 */
async function closeForRestore(close: () => Promise<void>): Promise<void> {
  try {
    await close();
  } catch (e) {
    if (e instanceof Error && e.name === "DbCloseError") {
      throw new BackupError("busy", `No se restauró: ${e.message}`);
    }
    throw e;
  }
}

async function restoreExtractedValidated(actualUri: string): Promise<void> {
  const dbPath = await getDbPath();

  // F6-3 (ROMPER Tanda F): pre-chequeo de espacio ANTES de tocar
  // nada. Restaurar escribe, por cada base, su copia previa
  // `.pre-restore-…` (el tamaño de la viva) y el temporal de
  // reemplazo (el tamaño del respaldo): ~2× el tamaño de las bases
  // entre lo que entra y lo que se guarda. Sin la comprobación, un
  // teléfono sin sitio moría a mitad con las bases ya cerradas y los
  // parciales acumulándose; ahora avisa en voz alta (BackupError
  // «storage», el texto de disco insuficiente de la casa) sin haber
  // cerrado ni copiado nada. Sin lectura de disco libre la puerta no
  // bloquea, como en el resto de EC-6.
  const dirForKnowledge = FileSystem.documentDirectory;
  const knowledgeDbPath = `${dirForKnowledge}SQLite/${KNOWLEDGE_DB_NAME}`;
  // M-04 (auditoría 2026-12-21): el conocimiento del respaldo se
  // localiza y se juzga AQUÍ, con las dos bases vivas intactas. Antes
  // se validaba en el paso 5, con la principal ya sustituida: un
  // respaldo con el conocimiento dañado tocaba los datos y dependía de
  // la vuelta atrás para no estropearlos.
  const knowledgeBackupUri = await findKnowledgeBackup(actualUri);
  if (knowledgeBackupUri) await assertKnowledgeBackupValid(actualUri, knowledgeBackupUri);
  {
    const sizeOf = async (uri: string): Promise<number> => {
      const info = await FileSystem.getInfoAsync(uri).catch(() => null); // silencio-justificado: dimensionar la puerta; un fichero que no se puede medir no bloquea la restauración, que tiene sus propias comprobaciones
      return info?.exists ? (info as { size?: number }).size ?? 0 : 0;
    };
    let needed = (await sizeOf(actualUri)) + (await sizeOf(dbPath));
    if (knowledgeBackupUri) needed += (await sizeOf(knowledgeBackupUri)) + (await sizeOf(knowledgeDbPath));
    await assertDiskRoomFor(needed);
  }

  // 2. Cerrar la conexión ANTES de la copia previa (BK-2 + S2).
  // También eliminar sidecars -wal/-shm viejos para que no contaminen.
  // S2: el orden antiguo copiaba primero y cerraba después, con la
  // conexión abierta: la copia podía salir sin lo que aún vivía en
  // el -wal, y un rollback devolvía una base a la que le faltaba el
  // final. Al cerrar, SQLite aplica el checkpoint del WAL (la
  // última conexión lo vuelca al archivo), así que la copia del
  // paso 3 ya lo lleva todo.
  // SN-3 (auditoría 2026-12-23): cierre ESTRICTO de las dos bases
  // que se van a sustituir, antes de copiar o borrar nada. Antes el
  // cierre era de mejor esfuerzo y, desde de678793, nunca fallaba:
  // con una consulta en vuelo la conexión seguía abierta, se borraban
  // sus -wal/-shm y la copia previa salía sin lo que aún vivía en el
  // WAL. Ahora se espera a la transacción en curso, se reintenta, y si
  // una base sigue ocupada la restauración sale con «busy» sin haber
  // tocado nada. La de conocimiento se cierra aquí también (no en el
  // paso 5) para que un «busy» no llegue con la principal ya
  // sustituida; la barrera de restauración impide que nadie la
  // reabra entre medias.
  await closeForRestore(() => closeDatabase({ strict: true }));
  if (knowledgeBackupUri) {
    await closeForRestore(async () => {
      const { closeDb } = await import("../rag/db");
      await closeDb({ strict: true });
    });
  }
  for (const suffix of ["-wal", "-shm"]) {
    try {
      await FileSystem.deleteAsync(`${dbPath}${suffix}`, { idempotent: true });
    } catch { /* ignorar */ }
  }

  // 3. Hacer copia de seguridad de la base actual, ya cerrada.
  // Auditoría completa 2026-10-31 (F3-04): si la base existe y su
  // copia de seguridad FALLA, se aborta ANTES de tocar la base viva.
  // Antes el catch tragaba el fallo de la copia igual que el caso
  // «no hay base», y la restauración sobrescribía sin red: si el
  // reemplazo fallaba después, no quedaba rollback posible.
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const safetyCopy = `${dbPath}.pre-restore-${timestamp}`;
  const sqliteDirOfDb = dbPath.slice(0, dbPath.lastIndexOf("/") + 1);
  let hasSafetyCopy = false;
  // SN-4: lo que el marcador anota como copia completa.
  const markerCopies: Partial<Record<RestoreBase, RestoreCopy>> = {};
  try {
    const info = await FileSystem.getInfoAsync(dbPath);
    if (info.exists) {
      markerCopies.memory = await writeSafetyCopy(dbPath, safetyCopy, `${sqliteDirOfDb}nido-restore-copy-m-${timestamp}.part`);
      hasSafetyCopy = true;
    }
  } catch (e) {
    // writeSafetyCopy ya quitó lo que quedara a medias.
    throw new BackupError(
      "storage",
      `No se pudo guardar una copia de la base actual antes de restaurar: ${e instanceof Error ? e.message : String(e)}`,
    );
  }

  // S14: el marcador durable va ANTES del primer renombrado. Si no
  // se puede escribir, se aborta aquí, con las bases aún intactas:
  // renombrar sin marcador dejaría una muerte a mitad sin señal.
  // SN-4: anota la copia de la memoria ya terminada; la de los
  // documentos se añade cuando termine, antes de sustituirlos.
  try {
    await writeRestoreMarker(timestamp, markerCopies);
  } catch (e) {
    if (e instanceof BackupError) throw e;
    throw new BackupError("storage", `No se pudo anotar la restauración: ${e instanceof Error ? e.message : String(e)}`);
  }

  // 4. Reemplazar el archivo. Si falla, rollback automático (BK-3).
  // Auditoría completa 2026-10-31 (F3-04): el reemplazo ya no copia
  // encima de la base viva. Se copia a un temporal vecino (prefijo
  // nido-restore-, que el borrado total ya sabe recoger si un corte
  // lo deja huérfano) y se renombra sobre la base: el renombrado en
  // el mismo directorio es atómico. La copia directa antigua, si el
  // proceso moría a mitad, dejaba la base viva truncada.
  const tmpRestore = `${dbPath.slice(0, dbPath.lastIndexOf("/") + 1)}nido-restore-${timestamp}.db`;
  try {
    await FileSystem.copyAsync({ from: actualUri, to: tmpRestore });
    await FileSystem.moveAsync({ from: tmpRestore, to: dbPath });
  } catch (e) {
    try {
      await FileSystem.deleteAsync(tmpRestore, { idempotent: true });
    } catch { /* best-effort */ }
    // El reemplazo es un renombrado: si algo falló antes de él, la base
    // viva sigue siendo la de siempre. Se devuelve igualmente desde la
    // copia previa, por renombrado (M-01).
    await undoRestore([{ copy: hasSafetyCopy ? safetyCopy : null, live: dbPath }], e, "Falló la restauración");
  }

  // 5. FIX 2026-10-09 (K3): restaurar la DB de conocimiento también.
  // createBackup la guarda como <dest>.knowledge.db; si existe, restaurarla
  // junto a la principal para no dejarlas de épocas distintas.
  // FIX 2026-10-09 (NEW3-H-1): usar actualUri (para bundles, el knowledge
  // se extrajo junto al .db, no junto al .nidobackup.json).
  // Auditoría completa 2026-10-31 (F3-07): si el respaldo TRAE base de
  // conocimiento, su restauración ya no es best-effort silencioso: se
  // valida en voz alta, se guarda copia previa de la viva (como la
  // principal) y se reemplaza por temporal y renombrado; si algo
  // falla se revierten las dos bases para no dejarlas de épocas
  // distintas. Lo único que sigue en silencio es el respaldo SIN
  // conocimiento, que es una forma legítima: no se toca.
  let knowledgeSafetyCopy: string | null = null;
  {
    if (knowledgeBackupUri) {
      // S1 (auditoría de Claude, verificada por la casa 2026-12-19):
      // este reemplazo se hacía con la conexión de conocimiento
      // VIVA y sus -wal/-shm viejos al lado del archivo nuevo. La
      // base corre en WAL (rag/db.ts), así que un -wal huérfano se
      // reaplica sobre la base restaurada en la siguiente apertura
      // y la deja de otra época o corrupta. El cierre de memoria
      // (BK-2) cierra y limpia la suya antes de reemplazarla, y
      // rollbackLastRestore hace lo mismo con esta base antes de
      // devolverla atrás; aquí se espeja ese patrón justo antes de
      // la sustitución: cerrar la conexión y borrar los sidecars.
      // S2: el cierre va ANTES de la copia previa, como en la
      // principal: al cerrar, el checkpoint del WAL queda aplicado
      // y la copia sale completa. SP3-S1-N1/S13: ninguna apertura
      // nueva atraviesa esta ventana; la barrera exterior de
      // restoreBackup la cubre desde antes del primer cierre hasta
      // el último renombrado.
      // SN-3: la conexión ya se cerró en el paso 2, en modo estricto.
      for (const suffix of ["-wal", "-shm"]) {
        try {
          await FileSystem.deleteAsync(`${knowledgeDbPath}${suffix}`, { idempotent: true });
        } catch { /* ignorar */ }
      }
      const curInfo = await FileSystem.getInfoAsync(knowledgeDbPath);
      if (curInfo.exists) {
        const kCopy = `${knowledgeDbPath}.pre-restore-${timestamp}`;
        try {
          // SN-4: temporal, tamaño comprobado y renombrado; y se anota en
          // el marcador ANTES de sustituir la base de documentos. Si el
          // proceso muere a mitad de esta copia (cientos de MB), el
          // marcador no la nombra y el arranque deja esta base en paz.
          markerCopies.knowledge = await writeSafetyCopy(
            knowledgeDbPath,
            kCopy,
            `${dirForKnowledge}SQLite/nido-restore-copy-k-${timestamp}.part`,
          );
          knowledgeSafetyCopy = kCopy;
          await writeRestoreMarker(timestamp, markerCopies);
        } catch (e) {
          // writeSafetyCopy ya quitó lo que quedara a medias. Si lo que
          // falló fue anotarla, la base de documentos sigue intacta: su
          // copia sobra.
          if (knowledgeSafetyCopy) {
            await FileSystem.deleteAsync(knowledgeSafetyCopy, { idempotent: true }).catch(() => undefined); // silencio-justificado: la base viva no se tocó; una copia que quede la limpia el arranque al verla sana
            knowledgeSafetyCopy = null;
          }
          await undoRestore(
            [{ copy: hasSafetyCopy ? safetyCopy : null, live: dbPath }],
            e,
            "No se pudo guardar una copia de la base de conocimiento actual",
            "storage",
          );
        }
      }
      const tmpKb = `${dirForKnowledge}SQLite/nido-restore-k-${timestamp}.db`;
      try {
        await FileSystem.copyAsync({ from: knowledgeBackupUri, to: tmpKb });
        await FileSystem.moveAsync({ from: tmpKb, to: knowledgeDbPath });
      } catch (e) {
        try {
          await FileSystem.deleteAsync(tmpKb, { idempotent: true });
        } catch { /* best-effort */ }
        await undoRestore(
          [
            { copy: knowledgeSafetyCopy, live: knowledgeDbPath },
            { copy: hasSafetyCopy ? safetyCopy : null, live: dbPath },
          ],
          e,
          "Falló la restauración del conocimiento",
        );
      }
    }
  }

  // 6. A12 (auditoría 2026-10-10): conservar SOLO la copia de seguridad de
  // esta restauración. Antes cada restauración dejaba una copia completa de
  // la base que nunca se borraba. La copia actual se mantiene porque la
  // base restaurada aún no se ha reabierto (la app debe reiniciarse).
  if (hasSafetyCopy || knowledgeSafetyCopy) {
    try {
      const readDir = (FileSystem as { readDirectoryAsync?: (uri: string) => Promise<string[]> })
        .readDirectoryAsync;
      if (typeof readDir === "function") {
        const slash = dbPath.lastIndexOf("/");
        const dirUri = dbPath.slice(0, slash + 1);
        const prefix = `${dbPath.slice(slash + 1)}.pre-restore-`;
        const keep = safetyCopy.slice(slash + 1);
        // F3-07: la misma poda para las copias previas del conocimiento.
        const kbPrefix = `${KNOWLEDGE_DB_NAME}.pre-restore-`;
        const kbKeep = knowledgeSafetyCopy ? knowledgeSafetyCopy.slice(slash + 1) : null;
        for (const name of await readDir(dirUri)) {
          if (name.startsWith(prefix) && name !== keep) {
            await FileSystem.deleteAsync(`${dirUri}${name}`, { idempotent: true });
          }
          if (name.startsWith(kbPrefix) && name !== kbKeep) {
            await FileSystem.deleteAsync(`${dirUri}${name}`, { idempotent: true });
          }
        }
      }
    } catch {
      // Best-effort: la limpieza nunca debe hacer fallar una restauración.
    }
  }
  // S14: la restauración terminó entera: el marcador se borra. Si
  // el borrado fallara, el barrido del siguiente arranque trataría
  // la pareja como interrumpida y ofrecería la vuelta atrás: un
  // falso aviso, nunca una mezcla silenciosa.
  await clearRestoreMarker();
  // S7: los avisos programados son los de la base que se acaba de
  // sustituir (sus textos y sus horas ya no son los de nadie). Se
  // cancelan todos los de recordatorio; los de la base restaurada
  // los vuelve a programar el arranque tras el reinicio. De mejor
  // esfuerzo: si el módulo de avisos no responde, la restauración
  // ya está hecha y no se deshace por esto.
  try {
    const { cancelAllReminderNotifications } = await import("../notify/notifications");
    await cancelAllReminderNotifications();
  } catch {
    // La restauración manda; los avisos se resincronizan al arrancar.
  }
  // S7 (resto, auditoría 2026-12-23): también los de las tareas
  // programadas de la base sustituida; el arranque programa los de la
  // restaurada.
  try {
    const { cancelAllTaskNotifications } = await import("../notify/notifications");
    await cancelAllTaskNotifications();
  } catch {
    // La restauración manda; los avisos se resincronizan al arrancar.
  }
  // Nota: no reabrimos la base aquí; la app debe reiniciarse.
}

/**
 * Crea un bundle portable (.nidobackup.json) con los 3 archivos en uno solo.
 * FIX 2026-10-09 (CR-1): el share sheet solo maneja un archivo. El bundle
 * JSON incluye db + manifest + knowledge en base64, así K1/K2/K3 protegen
 * el flujo real de compartir.
 */
export async function createPortableBundle(backupUri: string): Promise<string> {
  const bundleUri = backupUri.replace(/\.db$/, ".nidobackup.json");
  await writePortableBundle(backupUri, bundleUri, true);
  return bundleUri;
}

/**
 * Escribe el respaldo portable en `targetUri`: un fichero propio o uno
 * de una carpeta elegida por la persona (SAF, content://). `ownDisk`
 * dice si el destino gasta el espacio de NIDO.
 */
export async function writePortableBundle(backupUri: string, targetUri: string, ownDisk: boolean): Promise<void> {
  const manifestUri = `${backupUri}.manifest.json`;
  const knowledgeUri = knowledgeBackupUriFor(backupUri);

  // Auditoría completa 2026-10-31 (F3-15): el tope de 100 MB se
  // comprueba ANTES de cargar los ficheros enteros en memoria, no
  // solo al validar un bundle ya creado: crear uno gigante era la
  // manera de llegar al problema que el tope dice evitar.
  let totalBytes = 0;
  for (const uri of [backupUri, knowledgeUri, manifestUri]) {
    const inf = await FileSystem.getInfoAsync(uri);
    if (inf.exists) totalBytes += (inf as { size?: number }).size ?? 0;
  }
  // El bundle infla los bytes (base64, ~4/3) más el envoltorio JSON.
  if (totalBytes * BUNDLE_GROWTH > MAX_BUNDLE_BYTES) {
    throw new BackupError("invalid", "El respaldo es demasiado grande para compartirlo como un solo archivo.", "tooLargeToShare");
  }

  // EC-6 (F6-5): el bundle de salida (~1,4× la entrada) se comprueba
  // contra el disco libre ANTES de leer el primer byte.
  if (ownDisk) await assertDiskRoomFor(Math.ceil(totalBytes * BUNDLE_GROWTH));

  const manifestRaw = await FileSystem.readAsStringAsync(manifestUri);
  // El manifest se parsea solo para validar su forma (es pequeño);
  // al bundle entra su JSON crudo, sin re-materializarlo.
  JSON.parse(manifestRaw);

  const kInfo = await FileSystem.getInfoAsync(knowledgeUri);
  const hasKnowledge = kInfo.exists;

  // F6-5: el bundle se escribe por bloques con FileHandle: el prefijo,
  // el base64 de cada base alimentado trozo a trozo (cada trozo es
  // múltiplo de 3 bytes, así su base64 concatena exacto) y el cierre.
  // Nunca existe el string del bundle entero. Antes, si la base de
  // conocimiento no se podía leer, el bundle nacía sin ella en
  // silencio; ahora un fallo de lectura tumba la creación en voz
  // alta, como manda F3-03 para el resto del respaldo.
  const writer = await openChunkWriter(targetUri);
  try {
    writer.writeText('{"format":"nidobackup","version":1,"manifest":');
    writer.writeText(manifestRaw.trim());
    writer.writeText(',"db":"');
    for await (const chunk of readFileByteChunks(backupUri)) {
      writer.writeText(bytesToBase64(chunk));
    }
    writer.writeText('","knowledge":');
    if (hasKnowledge) {
      writer.writeText('"');
      for await (const chunk of readFileByteChunks(knowledgeUri)) {
        writer.writeText(bytesToBase64(chunk));
      }
      writer.writeText('"');
    } else {
      writer.writeText("null");
    }
    writer.writeText("}");
  } finally {
    writer.close();
  }
  if (ownDisk) return;
  // En una carpeta de fuera manda otra app: si no guardó todos los bloques, se
  // dice ahora y no el día de restaurar. Un 0 es que aún no sabe el tamaño.
  const placed = await FileSystem.getInfoAsync(targetUri);
  const size = placed.exists ? ((placed as { size?: number }).size ?? 0) : 0;
  if (size > 0 && size !== writer.written()) {
    throw new Error(`El respaldo quedó a medias: ${size} de ${writer.written()} bytes.`);
  }
}

/**
 * Extrae un bundle portable a los 3 archivos separados.
 * Retorna la URI del .db extraído.
 */
export async function extractPortableBundle(bundleUri: string, destDir: string): Promise<string> {
  // Auditoría 2026-10-29: el mismo tope que validateBundle, aquí también.
  // Hoy toda llamada valida antes, pero esta función no debe fiarse de eso.
  const info = await FileSystem.getInfoAsync(bundleUri);
  const size = (info as { size?: number }).size;
  if (!info.exists || typeof size !== "number" || size > MAX_BUNDLE_BYTES) {
    throw new BackupError("invalid", "El bundle no existe o es demasiado grande.", "tooLarge");
  }
  // EC-6 (F6-5): extraer escribe casi el tamaño del bundle en
  // ficheros; la puerta de almacenamiento va antes de leerlo.
  await assertDiskRoomFor(size);

  // Auditoría completa 2026-10-31 (F3-19): la extracción ya no usa el
  // nombre fijo restored.db ni escribe directo sobre el nombre final.
  // El nombre fijo hacía colisionar dos extracciones y dejaba un
  // restored.db parcial con nombre válido si el proceso moría a
  // mitad; ahora cada extracción lleva un sufijo único (el prefijo
  // restored.db se conserva: el borrado total y la limpieza
  // post-restauración lo recogen por prefijo) y cada fichero se
  // escribe a un temporal y se renombra.
  const uniq = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
  const dbUri = `${destDir.replace(/\/+$/, "")}/restored.db-${uniq}`;
  const knowledgeUri = knowledgeBackupUriFor(dbUri);
  const writeAtomicText = async (uri: string, content: string) => {
    const tmp = `${uri}.tmp-${uniq}`;
    await FileSystem.writeAsStringAsync(tmp, content);
    await FileSystem.moveAsync({ from: tmp, to: uri });
  };

  // F6-5: el bundle se escanea por bloques y los bytes decodificados
  // de cada base se escriben por bloques a su temporal (FileHandle);
  // el texto entero y los strings base64 completos nunca existen.
  // Los dos escritores se abren antes del escaneo (la API nueva se
  // carga con import diferido); el temporal de conocimiento se
  // borra si el bundle no trae base de conocimiento.
  const tmpFor = (field: "db" | "knowledge") => `${field === "db" ? dbUri : knowledgeUri}.tmp-${uniq}`;
  const writers = new Map<string, ChunkWriter>([
    ["db", await openChunkWriter(tmpFor("db"))],
    ["knowledge", await openChunkWriter(tmpFor("knowledge"))],
  ]);
  const written = { db: 0, knowledge: 0 };
  const sink: ScanSink = (field, bytes) => {
    writers.get(field)!.writeBytes(bytes);
    written[field] += bytes.length;
  };
  let scan: BundleScan;
  try {
    scan = await scanBundle(bundleUri, sink);
  } catch (e) {
    for (const w of writers.values()) w.close();
    for (const uri of [tmpFor("db"), tmpFor("knowledge")]) {
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined); // silencio-justificado: limpieza de mejor esfuerzo de un temporal de extracción fallida; el error real es el que se relanza
    }
    throw e;
  }
  for (const w of writers.values()) w.close();
  try {
    if (scan.format !== "nidobackup") {
      throw new BackupError("invalid", "Formato de bundle no reconocido", "unknownFormat");
    }
    if (!scan.dbIsString || written.db === 0) {
      // Un bundle sin base en string no extrae nada (forma inválida).
      throw new BackupError("invalid", "El bundle no tiene base de datos válida.", "noDatabase");
    }
    await FileSystem.moveAsync({ from: tmpFor("db"), to: dbUri });
    await writeAtomicText(`${dbUri}.manifest.json`, scan.manifestRaw ?? "null");
    if (written.knowledge > 0) {
      await FileSystem.moveAsync({ from: tmpFor("knowledge"), to: knowledgeUri });
    } else {
      await FileSystem.deleteAsync(tmpFor("knowledge"), { idempotent: true }).catch(() => undefined); // silencio-justificado: el temporal de conocimiento vacío de un bundle sin esa base es limpieza de mejor esfuerzo
    }
  } catch (e) {
    for (const uri of [dbUri, `${dbUri}.manifest.json`, knowledgeUri, tmpFor("db"), tmpFor("knowledge")]) {
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined); // silencio-justificado: limpieza de mejor esfuerzo de una extracción rechazada; el error real es el que se relanza
    }
    throw e;
  }

  return dbUri;
}

/** Una clave de respaldo es exactamente 64 caracteres hexadecimales. */
export function normalizeBackupKey(input: string): string | null {
  const hex = input.replace(/\s+/g, "").toLowerCase();
  return /^[0-9a-f]{64}$/.test(hex) ? hex : null;
}

/**
 * A1 (auditoría 2026-10-10): restaurar un respaldo hecho con OTRA clave
 * (otra instalación, otro teléfono, o antes de rotar la clave).
 *
 * Diseño conservador: nunca se toca la clave guardada en este teléfono ni la
 * base viva hasta el final.
 *   1. Se copia el respaldo a un archivo temporal.
 *   2. La copia se abre con la clave que el usuario escribió. Si no abre,
 *      se aborta sin haber cambiado nada.
 *   3. La copia se vuelve a cifrar (PRAGMA rekey) con la clave de ESTE
 *      teléfono.
 *   4. La copia ya recifrada entra por restoreBackup(), con su validación,
 *      su copia de seguridad previa y su reversión automática.
 * Los temporales se borran siempre.
 */
export async function restoreBackupWithKey(
  backupUri: string,
  backupKeyInput: string,
): Promise<{ knowledgeSkipped: boolean }> {
  // PA19: un respaldo de NIDO PC no se abre con ninguna clave del móvil.
  if (await startsWithPcBackupMagic(backupUri)) {
    throw new BackupError("invalid", "Backup inválido: es un respaldo de NIDO PC.", "fromComputer");
  }
  const backupKey = normalizeBackupKey(backupKeyInput);
  if (!backupKey) {
    throw new BackupError("keyFormat", "La clave del respaldo debe tener 64 caracteres hexadecimales.");
  }
  const dir = FileSystem.documentDirectory;
  if (!dir) throw new BackupError("storage", "No se pudo acceder al almacenamiento.");

  const { getDatabaseKeyHex, applyDatabaseKey } = await import("../privacy/keyManager");
  const currentKey = await getDatabaseKeyHex();
  if (!currentKey || !/^[0-9a-f]{64}$/i.test(currentKey)) {
    throw new BackupError("noDeviceKey", "Este teléfono no tiene una clave de cifrado disponible.");
  }

  let sourceUri = backupUri;
  const extracted: string[] = [];
  if (await isPortableBundle(backupUri)) {
    const v = await validateBackup(backupUri, backupKey);
    if (v.reasonCode === "otherInstall") {
      throw new BackupError("wrongKey", "La clave no es la de este respaldo. Revisa que sea la clave que guardaste al crearlo.");
    }
    if (!v.valid) throw new BackupError("invalid", `Backup inválido: ${v.reason}`, v.reasonCode);
    sourceUri = await extractPortableBundle(backupUri, dir);
    extracted.push(sourceUri, `${sourceUri}.manifest.json`, knowledgeBackupUriFor(sourceUri));
  }

  const stamp = Date.now();
  const sqliteDir = `${dir}SQLite/`;
  await FileSystem.makeDirectoryAsync(sqliteDir, { intermediates: true }).catch(() => {});
  const tempMain = `${sqliteDir}nido-restore-${stamp}.db`;
  const tempKnowledge = knowledgeBackupUriFor(tempMain);
  const temps = [tempMain, tempKnowledge];

  const { openSqlite } = await import("../utils/openSqlite");
  const rekeyCopy = async (from: string, to: string, label: string): Promise<void> => {
    await FileSystem.copyAsync({ from, to });
    const db = await openSqlite(to);
    try {
      // Lanza (y cierra) si la clave no abre el archivo.
      await applyDatabaseKey(db as any, backupKey, label);
      await (db as any).execAsync(`PRAGMA rekey = "x'${currentKey.toLowerCase()}'";`);
    } finally {
      await (db as any).closeAsync().catch(() => {});
    }
  };

  try {
    const info = await FileSystem.getInfoAsync(sourceUri);
    if (!info.exists) throw new BackupError("invalid", "El archivo no existe.", "notFound");
    // VA-05: esta ruta no pasaba por validateBackup para el .db crudo:
    // el mismo tope por fichero, antes de copiar o abrir nada (y si el
    // tamaño no viene como número, se rechaza igual, en la forma de
    // extractPortableBundle).
    const sourceSize = (info as { size?: number }).size;
    if (typeof sourceSize !== "number" || sourceSize > MAX_BUNDLE_BYTES) {
      throw new BackupError("invalid", "El archivo es demasiado grande para ser un backup válido.", "tooLarge");
    }
    try {
      await rekeyCopy(sourceUri, tempMain, "restore-with-key");
    } catch {
      throw new BackupError("wrongKey", "La clave no abre este respaldo. Revisa que sea la clave que guardaste al crearlo.");
    }
    // La base de conocimiento es opcional: si viene, se recifra igual.
    let knowledgeSource = knowledgeBackupUriFor(sourceUri);
    let kInfo = await FileSystem.getInfoAsync(knowledgeSource);
    if (!kInfo.exists) {
      knowledgeSource = `${sourceUri}.knowledge.db`;
      kInfo = await FileSystem.getInfoAsync(knowledgeSource);
    }
    let knowledgeSkipped = false;
    if (kInfo.exists) {
      // VA-05: el acompañante pasa por el mismo tope antes de su copia.
      const knowledgeSize = (kInfo as { size?: number }).size;
      if (typeof knowledgeSize !== "number" || knowledgeSize > MAX_BUNDLE_BYTES) {
        throw new BackupError("invalid", "El archivo es demasiado grande para ser un backup válido.", "tooLarge");
      }
      try {
        await rekeyCopy(knowledgeSource, tempKnowledge, "restore-with-key-knowledge");
      } catch {
        // Si la base de conocimiento no abre con esa clave, se restaura
        // solo la principal (los documentos se pueden volver a importar).
        // Auditoría 0.1.146 (caza de la familia A-02/B-2): antes en
        // silencio; ahora la pantalla lo dice.
        knowledgeSkipped = true;
        await FileSystem.deleteAsync(tempKnowledge, { idempotent: true }).catch(() => {});
      }
    }
    await restoreBackup(tempMain);
    // La copia recifrada no lleva manifest: la mascota se lee del original.
    await restoreMascotFromManifest(`${sourceUri}.manifest.json`);
    return { knowledgeSkipped };
  } finally {
    for (const f of [...temps, ...extracted]) {
      for (const suffix of ["", "-wal", "-shm"]) {
        await FileSystem.deleteAsync(`${f}${suffix}`, { idempotent: true }).catch(() => {});
      }
    }
  }
}
