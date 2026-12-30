/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { networkAudit } from "../privacy/networkAudit";
import { beginTelemetryWipe, endTelemetryWipe } from "../inference/telemetry";
import * as FileSystem from "expo-file-system/legacy";
import * as Notifications from "nido-notify";
import { usbFolder } from "../../modules/bundled-assets/usbImport";
import { clearUsbFolder } from "./usbFolderClear";
import { llamaEngine } from "../inference/LlamaEngine";
import { embeddingEngine } from "../rag/embed";
import { closeAllPacks } from "../rag/packs";
import { resetDatabase, KNOWLEDGE_DB_NAME, LEGACY_KNOWLEDGE_DB_NAME } from "../rag/db";
import { clearMemoryDb, resetMemoryKeyCache, MEMORY_DB_NAME } from "../agent/memory/memoryStore";
import { resetDownloadState, cancelAllDownloads } from "./downloadManager";
import { clearSettings, customPromptStillStored } from "../models/settings";
import { clearOpenCard, OPEN_CARD_KEY, openCardStillStored } from "../family/openCard";
import { installStatePath } from "../models/installState";
import { beginP2PDataReset, completeP2PDataReset } from "./nidoMessenger";
import { beginWipeGate, endWipeGate } from "../security/secureDatabase";
import {
  deleteDatabaseKey,
  deleteP2PPrivateKey,
  deleteP2PPqSeed,
  deleteP2PSigningKey,
  loadP2PPrivateKey,
  loadP2PPqSeed,
  loadP2PSigningKey,
  peekDatabaseKey,
  readVaultBlob,
  readVaultSetting,
  writeVaultSetting,
} from "../privacy/keyManager";
import { LAST_BACKUP_KEY } from "../security/vaultBackupGate";
import { STAGING_KEY_NAME } from "../security/stagingSeal";
import { secureRevokedKeyStore } from "../p2p/revokedSeal";
import { screenCapture } from "../security/screenCapture";

const MODELS_DIR = `${FileSystem.documentDirectory}models`;
const CORPUS_DIR = `${FileSystem.documentDirectory}corpus`;
/** Mapas sin red: los packs viven en maps/ (docs/MAPS.md, filename «maps/map-<id>.mbtiles»). */
const MAPS_DIR = `${FileSystem.documentDirectory}maps`;
const EVAL_DIR = `${FileSystem.documentDirectory}eval`;
/** Los complementos de la mascota: el paquete descargado (mascot/) y lo instalado de él (mascot-extras/, src/ui/mascot/extras.ts). */
const MASCOT_PACK_DIR = `${FileSystem.documentDirectory}mascot`;
const MASCOT_EXTRAS_DIR = `${FileSystem.documentDirectory}mascot-extras`;
/**
 * SN-6 (auditoría 2026-12-23): lo recibido a medias de otro teléfono
 * (mapas y paquetes grandes por P2P, packShareApp.ts: partsDir). Cada
 * «<sha256>.part» dice qué entrada del catálogo (qué región) se estaba
 * recibiendo y puede ocupar hasta 2 GB; sobrevivía a «Borrar todo» y al
 * pánico porque no colgaba de ninguna carpeta que se borre entera.
 */
export const P2P_PARTS_DIR = `${FileSystem.documentDirectory}p2p-parts`;
const CACHE_DIR = FileSystem.cacheDirectory ?? `${FileSystem.documentDirectory}cache`;
const SQLITE_DIR = `${FileSystem.documentDirectory}SQLite`;
const SETTINGS_FILE = `${FileSystem.documentDirectory}settings.json`;

/**
 * R13 — marcador durable de wipe en curso. Se escribe ANTES de la primera
 * operación destructiva y solo se retira cuando el wipe termina Y se
 * verifica completo. Si Android mata el proceso a mitad (kill-mid-wipe),
 * el próximo arranque lo detecta con wipeInterrupted() ANTES de que
 * cualquier rutina toque las bases, los modelos o la UI normal, y reanuda
 * el borrado con recoverInterruptedWipe(). Nunca se crea estado nuevo
 * junto a restos viejos: la recuperación es fail-closed.
 */
const WIPE_MARKER = `${FileSystem.documentDirectory}.nido-wipe-in-progress`;

// 0.1.47 (auditoría): restos que el borrado no tocaba.
// - En documentos: respaldos locales (nido-backup-*.db y acompañantes),
//   restos de restaurar un respaldo portable (restored.db*), la lista de
//   contactos revocados, los interruptores y el estado de una rotación.
// - En SQLite/: la copia previa a cada restauración (*.pre-restore-*) y los
//   temporales de "restaurar con clave" (nido-restore-*).
// Exportado (con los dos predicados de abajo) para la guardia de
// censo permanente (wipeCensus.test.ts): aquella prueba escanea los
// productores de ficheros del código entero y exige que cada nombre
// esté recogido AQUÍ, en esta única lista canónica — no en una copia.
export const DOC_LEFTOVER_FILES = new Set([
  "usb-import-put-off", // el envío por USB que se dejó para luego (usbSession.ts)
  "revoked-peers.json",
  "revoked-peers.json.tmp",
  "feature-flags.json",
  "rekey-staging.json",
  // Auditoría completa 2026-10-31 (F2-04): los temporales de la
  // escritura atómica de settings.json y del journal de instalación.
  // settings.json y nido-install-state.json sí se borran y se
  // verifican, pero sus .tmp quedaban fuera del inventario: un corte
  // entre la escritura del temporal y el renombrado dejaba una copia
  // completa de los ajustes fuera del borrado verificado.
  "settings.json.tmp",
  "nido-install-state.json.tmp",
  // Revisión de la 0.1.67 (F-REV-1 y F-REV-2) + censo completo del
  // carril F-REV: productores que nacieron sin que nadie los añadiera
  // a este inventario. La familia es de INVENTARIO, no de mecanismo:
  // cada arreglo que crea un fichero debe darlo de alta aquí (la
  // guardia de censo lo hace cumplir).
  // - El temporal de la escritura atómica de los interruptores
  //   (F3-11): una copia completa de feature-flags.json.
  "feature-flags.json.tmp",
  // - El marcador durable de «ajustes restablecidos» (F3-10): si
  //   sobrevivía, la app recién borrada abría con el aviso falso de
  //   «tus ajustes estaban dañados» (clearSettings ya lo borra
  //   también en su capa; aquí queda inventariado y verificado).
  "settings-recovered.json",
  // - El marcador durable de «ajustes de una versión más nueva»
  //   (S16): la misma razón que el de recuperación.
  "settings-version.json",
  // - El registro del CrashGuard del motor (programa bounty, tanda
  //   3): conteo de choques y factor en curso. Su copia en memoria se
  //   olvida en el paso 3 (resetCrashGuardMemory), como la de los
  //   interruptores.
  "nido-crash-guard.json",
  // - El registro del CrashGuard del motor de embeddings (F3-08,
  //   0.1.99-0.1.101): la reversa de la carga de la 0.1.102 retiró ese
  //   CrashGuard y ya nadie crea el fichero, pero un aparato que pase
  //   por esas versiones puede traerlo: el borrado total lo retira
  //   igual, como residuo del mundo anterior.
  "nido-crash-guard-embedding.json",
  // - La guarda de aceleradores (0.1.140, accelGuard.ts): los
  //   dispositivos que cerraron la app al cargar en este teléfono. Sin
  //   datos del usuario, pero es estado del mundo anterior: muere con él
  //   y su copia en memoria se olvida en el paso 3 (resetAccelGuardMemory).
  "nido-accel-guard.json",
  // - Los temporales de la escritura atómica (frente B, 0.1.141,
  //   utils/atomicFile.ts) de los registros del motor: un corte entre el
  //   temporal y el renombrado los deja junto al fichero.
  "nido-crash-guard.json.tmp",
  "nido-accel-guard.json.tmp",
  "nido-native-session.json.tmp",
  "nido-proven-loads.json.tmp",
  // - El registro de sesión nativa del motor (M2 del diagnóstico del
  //   crash nativo): metadatos de la última generación y el veredicto
  //   del cruce. Sin datos del usuario, pero es estado del mundo
  //   anterior: muere con él. Su copia en memoria se olvida en el
  //   paso 3 (resetNativeSessionMemory, junto a la del CrashGuard).
  "nido-native-session.json",
  // - Las cargas probadas en este aparato (0.1.122, provenLoads.ts):
  //   nombre de modelo → mayor contexto con que respondió. Sin datos del
  //   usuario; su copia en memoria se olvida en el paso 3
  //   (resetProvenLoadsMemory).
  "nido-proven-loads.json",
  // - La traza del último crash que el módulo nativo ram-monitor
  //   escribe en la raíz de filesDir (Kotlin): el borrado JS no lo
  //   veía porque ningún código TS lo nombraba.
  "nido-last-crash.txt",
]);
export function isDocLeftover(name: string): boolean {
  // Todo nombre «restored…» es un artefacto de extracción de respaldo:
  // restored.db-<único> y sus acompañantes (.manifest.json,
  // .tmp-<único> y el .knowledge.db que knowledgeBackupUriFor deriva
  // sustituyendo el sufijo, incluida la forma heredada
  // restored.knowledge.db, que NO casa con el prefijo «restored.db»).
  return name.startsWith("nido-backup-") || name.startsWith("restored") || DOC_LEFTOVER_FILES.has(name);
}
export function isSqliteLeftover(name: string): boolean {
  return name.includes(".pre-restore-") || name.startsWith("nido-restore-");
}
async function listDir(dir: string): Promise<string[] | null> {
  try {
    const read = (FileSystem as { readDirectoryAsync?: (uri: string) => Promise<string[]> }).readDirectoryAsync;
    if (typeof read !== "function") return null;
    return await read(dir);
  } catch {
    return null;
  }
}
const DOC_DIR = FileSystem.documentDirectory ?? "";
const SQLITE_DIR_SLASH = `${FileSystem.documentDirectory}SQLite/`;

async function deleteLeftovers(): Promise<void> {
  for (const [dir, match] of [
    [DOC_DIR, isDocLeftover],
    [SQLITE_DIR_SLASH, isSqliteLeftover],
  ] as const) {
    const names = await listDir(dir);
    for (const name of names ?? []) {
      if (match(name)) await FileSystem.deleteAsync(`${dir}${name}`, { idempotent: true });
    }
  }
  // Por si el listado no está disponible: los nombres fijos, uno a uno.
  for (const name of DOC_LEFTOVER_FILES) {
    await FileSystem.deleteAsync(`${DOC_DIR}${name}`, { idempotent: true });
  }
}

async function checkLeftovers(survivors: string[]): Promise<void> {
  for (const [dir, match] of [
    [DOC_DIR, isDocLeftover],
    [SQLITE_DIR_SLASH, isSqliteLeftover],
  ] as const) {
    const names = await listDir(dir);
    if (names === null) {
      // Sin listado (solo puede pasar si el sistema de archivos falla): se
      // comprueban al menos los nombres fijos.
      if (dir === DOC_DIR) for (const n of DOC_LEFTOVER_FILES) await checkGone(`${dir}${n}`, survivors);
      continue;
    }
    for (const name of names) if (match(name)) survivors.push(`${dir}${name}`);
  }
}

export async function wipeInterrupted(): Promise<boolean> {
  // Fail-closed: si el marcador no se puede comprobar, NO se asume
  // "limpio". El error se propaga para que el arranque muestre bloqueo en
  // vez de entrar a la UI normal con un wipe quizá a medias.
  return (await FileSystem.getInfoAsync(WIPE_MARKER)).exists;
}

async function markWipeStarted(): Promise<void> {
  await FileSystem.writeAsStringAsync(WIPE_MARKER, String(Date.now()));
}

async function clearWipeMarker(): Promise<void> {
  await FileSystem.deleteAsync(WIPE_MARKER, { idempotent: true });
}

/**
 * R13: reanuda un wipe interrumpido. resetAllAppData es idempotente por
 * construcción: cada borrado tolera el ausente (R1: not-found = ya limpio;
 * deleteAsync idempotente) y la verificación final decide el éxito. Si la
 * recuperación vuelve a fallar, el marcador queda y el runtime P2P queda
 * bloqueado: la app no entra en estado normal a medias.
 */
export async function recoverInterruptedWipe(): Promise<void> {
  await resetAllAppData();
}

// Sufijos que acompañan a cada base gestionada (ver secureDatabase.pathsFor
// y removeWithSidecars): fichero principal, sidecars WAL/SHM/journal,
// temporal de migración y marcador .sqlcipher.
const DB_SUFFIXES = ["", "-wal", "-shm", "-journal", ".migtmp", ".sqlcipher"];

/**
 * Error lanzado cuando el borrado no pudo verificarse completo. Nunca se
 * declara éxito en silencio: la UI (Danger Zone) captura este error y
 * muestra el mensaje al usuario en vez de fingir que todo se borró.
 */
export class WipeVerificationError extends Error {
  readonly survivors: string[];
  constructor(survivors: string[]) {
    super(
      `Clear All Data incompleto: ${survivors.length} resto(s) sobrevivieron al borrado: ${survivors.join(", ")}`,
    );
    this.name = "WipeVerificationError";
    this.survivors = survivors;
  }
}

async function checkGone(path: string, survivors: string[]): Promise<void> {
  let exists = false;
  let checkable = true;
  try {
    exists = (await FileSystem.getInfoAsync(path)).exists;
  } catch {
    checkable = false;
  }
  if (!checkable) survivors.push(`${path} (no verificable)`);
  else if (exists) survivors.push(path);
}

/**
 * Los ficheros que quedan dentro de una carpeta; una carpeta vacía no es un
 * resto. La de caché no se puede comprobar por su ausencia: Android la vuelve a
 * crear en cuanto algo pregunta por ella. Así «Borrar todo» y el botón de pánico
 * lo borraban todo y acababan siempre en fallo (tablet emulada, 2026-12-23).
 */
async function checkEmpty(dir: string, survivors: string[]): Promise<void> {
  try {
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) return;
    if (!info.isDirectory) {
      survivors.push(dir);
      return;
    }
    const base = dir.replace(/\/$/, "");
    for (const name of await FileSystem.readDirectoryAsync(dir)) await checkEmpty(`${base}/${name}`, survivors);
  } catch {
    survivors.push(`${dir} (no verificable)`);
  }
}

/**
 * Notificaciones del SO (nido-notify): el borrado cancela las
 * programadas Y despide las ya entregadas (bandeja); la verificación
 * cuenta cuántas quedan de cada clase.
 */

/**
 * Full app data wipe ("Danger Zone > Clear All Data" in Settings). This app
 * doesn't use MMKV/AsyncStorage — everything persisted lives in:
 *
 * - SQLite knowledge base `nido_knowledge.db` (chat history, all
 *   corpus/collection chunks, execution telemetry) + sidecars/marker
 *   (el fichero heredado pre-rebrand `aoair_knowledge.db` también se
 *   elimina si aún existe);
 * - SQLite memory base `nido_memory.db` (agent memory: facts, preferences,
 *   people, daily log, notes, reminders — AND the P2P tables: identity,
 *   paired contacts, inbox/outbox messages) + sidecars/marker;
 * - Android Keystore via SecureStore: `nido_db_key` (SQLCipher DEK shared
 *   by both databases), `nido_p2p_sk` (P2P identity X25519 private key),
 *   `nido_p2p_sign_sk` (P2P Ed25519 signing key);
 * - small JSON files under the document directory (`settings.json` and the
 *   model install journal `nido-install-state.json`);
 * - `models/` (downloaded GGUF weights), `corpus/` (knowledge packs),
 *   `eval/` (device eval result files) and the transient `cache/` exports.
 *
 * Order matters: the native llama.cpp contexts are released FIRST since
 * they hold the model files open (mmap'd) — deleting a file out from under
 * a live context is exactly the kind of native-lifecycle bug this project
 * has hit before (see LlamaEngine/EmbeddingEngine's own unload-before-load
 * guard). Databases are closed and deleted before their Keystore keys, so
 * no open handle can recreate or re-read them mid-wipe. After this call,
 * App.tsx's required-models check will fail and the app should be sent
 * back to the setup wizard.
 *
 * Failure semantics: the wipe is verified, not assumed. Every store above
 * is checked for non-survival afterwards; if anything remains (or cannot
 * even be checked), a WipeVerificationError is thrown listing the
 * survivors — never a silent partial wipe.
 */
export async function resetAllAppData(): Promise<void> {
  // Barrera global de wipe (ver secureDatabase.getWipeGate): se instala de
  // forma síncrona antes de cualquier await. Desde aquí, ningún trabajo de
  // base de datos (lectura, escritura, apertura o DDL, de ningún ciclo)
  // atraviesa el wipe: espera detrás de la puerta. El writer del ciclo N+1
  // va DETRÁS del reset, nunca concurrente con el borrado.
  beginWipeGate();
  // 0.1.79: borrar todo vuelve a proteger la ventana de capturas (la
  // preferencia vive en los ajustes que se borran).
  void screenCapture().setAllowed(false);
  // Auditoría 2026-10-29: el registro de red vive en la base que se borra.
  // Durante el borrado no escribe (lo pendiente acabaría en la base nueva)
  // y su memoria se vacía. Si el borrado falla sigue sin escribir: el
  // próximo arranque lo reanuda (recoverInterruptedWipe).
  networkAudit.beginWipe();
  // F3-13: la telemetría de inferencia recibe la misma guarda: sus
  // escrituras en vuelo no pueden resucitar eventos del mundo borrado
  // en la base nueva.
  beginTelemetryWipe();
  try {
    await resetAllAppDataInner();
    // Éxito: la puerta se abre y lo en espera continúa en el ciclo nuevo,
    // ya con la DEK rotada y la caché restablecida.
    endWipeGate();
    networkAudit.endWipe();
    endTelemetryWipe();
  } catch (err) {
    // Fail-closed: lo en espera recibe el error del wipe en vez de operar
    // sobre un estado a medias. El próximo resetAllAppData instala una
    // puerta nueva.
    endWipeGate(err);
    throw err;
  }
}

/**
 * Cuerpo del wipe. No llamar directamente: usar resetAllAppData (puerta) o
 * recoverInterruptedWipe (que delega en resetAllAppData).
 */
async function resetAllAppDataInner(): Promise<void> {
  // R13: el marcador durable se escribe ANTES de la primera operación
  // destructiva: si el proceso muere a mitad, el próximo arranque reanuda.
  await markWipeStarted();

  // Borrado criptográfico, lo primero de todo (Reddit, 2026-11-12:
  // «flash wear levelling makes overwriting unreliable, so destroying
  // the Keystore key is the real wipe»). La memoria flash reparte las
  // escrituras y puede conservar bloques viejos de las bases aunque se
  // borren los ficheros. Esos bloques siempre fueron texto cifrado con
  // SQLCipher: sin la DEK no se pueden leer. Antes la DEK moría en el
  // paso 2, después de borrar las bases; ahora muere en cuanto queda
  // escrito el marcador, antes de cualquier otra operación. Ninguna de
  // las operaciones que siguen necesita la clave: cerrar y borrar las
  // bases no las vuelve a abrir, y la puerta de wipe impide que algo
  // las abra (y genere una DEK nueva) mientras dura el borrado. Se
  // restablece además la caché de clave en memoria para que la próxima
  // apertura genere una clave nueva en vez de reutilizar la borrada.
  await deleteDatabaseKey();
  // HW-VAULT: la llave de hardware (KEK) tampoco sobrevive al borrado.
  try {
    const { deleteVaultKek } = await import("../security/keyVault");
    await deleteVaultKek();
  } catch {
    /* sin módulo nativo (tests/dev): no hay KEK que borrar */
  }
  resetMemoryKeyCache();

  // R6: invalidar el runtime P2P vivo ANTES de tocar el disco: la instancia
  // actual se destruye (transporte detenido, sesiones/identidad en memoria
  // descartadas) y el singleton se desacopla y bloquea. Ningún objeto viejo
  // puede seguir operando y ningún frame entrante puede persistir nada.
  await beginP2PDataReset();

  // El resto del material del Keystore: claves privadas P2P (cifrado
  // X25519 y firma Ed25519), ya con el runtime P2P destruido para que
  // nada vivo las vuelva a escribir, y los secretos auxiliares de
  // SecureStore. Sin esto la identidad P2P sobrevivía al borrado.
  await deleteP2PPrivateKey();
  await deleteP2PSigningKey();
  await deleteP2PPqSeed();
  // Auditoría completa 2026-10-31 (F2-02): la marca del último respaldo
  // (la fecha que satisface la puerta D9 de la bóveda) también muere.
  // Si sobrevivía, un teléfono recién borrado podía activar la bóveda
  // como si tuviera un respaldo de menos de 30 días que ya no existe.
  // Su ausencia se verifica en el paso 4.
  try {
    await writeVaultSetting(LAST_BACKUP_KEY, null);
  } catch {
    /* sin SecureStore: nada que borrar; el paso 4 lo juzga igual */
  }
  // Auditoría completa 2026-10-31 (F2-06): la llave que sella el
  // archivo de la rotación (rekey-staging.json) también muere. El
  // archivo ya se borraba; su llave sobrevivía en SecureStore.
  try {
    await writeVaultSetting(STAGING_KEY_NAME, null);
  } catch {
    /* sin SecureStore: nada que borrar; el paso 4 lo juzga igual */
  }
  // Auditoría 2026-12-15 (MS9): la llave que cifra la lista de revocados
  // (revoked-peers.json) también muere con el archivo.
  await secureRevokedKeyStore.set(null);

  await Promise.all([llamaEngine.unload(), embeddingEngine.unload(), closeAllPacks()]);
  // F7-2026-10-06: cancelar descargas en vuelo ANTES de borrar archivos.
  // Un DownloadResumable nativo que sigue escribiendo tras el wipe recrea
  // el journal de instalación después de la verificación checkGone().
  await cancelAllDownloads();
  resetDownloadState();

  // 0. Notificaciones programadas y ya entregadas del SO: su contenido
  //    (textos de recordatorios, resumen diario con eventos del calendario)
  //    vive fuera del filesystem y del Keystore. Sin esto sobrevivían al
  //    borrado y se seguían mostrando en la pantalla de bloqueo/bandeja
  //    después del wipe. N1: no basta con cancelar las programadas; las ya
  //    mostradas en la bandeja también se despiden explícitamente.
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
  // Si el dismiss falla aquí, no se finge éxito: la verificación del paso 5
  // lo detecta y falla en voz alta (fail-closed).
  await Notifications.dismissAllNotificationsAsync().catch(() => {});

  // 1. Bases de datos: conocimiento (chat, corpus, telemetría) y memoria
  //    (memoria del agente + identidad/contactos/mensajes P2P). Cierran la
  //    conexión y eliminan fichero, sidecars, temporal y marcador.
  await resetDatabase();
  await clearMemoryDb();

  // 2. Material del Keystore: ya murió al principio del wipe (ver «Borrado
  //    criptográfico», arriba). La numeración se conserva porque otros
  //    comentarios citan los pasos 3, 4 y 5.

  // 3. Ficheros y directorios de datos.
  await FileSystem.deleteAsync(MODELS_DIR, { idempotent: true });
  await FileSystem.deleteAsync(CORPUS_DIR, { idempotent: true });
  // M-4 (auditoría en solo lectura, 2026-12-16): «Borrar todos los datos»
  // dejaba los mapas descargados.
  await FileSystem.deleteAsync(MAPS_DIR, { idempotent: true });
  await FileSystem.deleteAsync(EVAL_DIR, { idempotent: true });
  // Los complementos de la mascota (2026-12-29): el paquete y lo instalado de él.
  await FileSystem.deleteAsync(MASCOT_PACK_DIR, { idempotent: true });
  await FileSystem.deleteAsync(MASCOT_EXTRAS_DIR, { idempotent: true });
  // SN-6: lo recibido a medias por P2P.
  await FileSystem.deleteAsync(P2P_PARTS_DIR, { idempotent: true });
  await FileSystem.deleteAsync(CACHE_DIR, { idempotent: true });
  // Lo que mandó una computadora por USB y no se llegó a guardar: sin esto,
  // la app recién borrada volvía a instalarlo al abrirse. DN-2: con cualquier
  // nombre dentro («modelo (1).gguf», «.DS_Store»); antes el primero así
  // cortaba el borrado a medias y dejaba la app en «wipe-blocked».
  await clearUsbFolder(usbFolder);
  await clearSettings();
  await clearOpenCard();
  // W-F1: el journal de instalación (nido-install-state.json) también se
  // elimina aquí. Sin esto sobrevivía al Clear All Data y contradecía la
  // garantía del wipe: una app "limpia" seguía arrastrando los registros
  // de instalación de los modelos.
  await FileSystem.deleteAsync(installStatePath(), { idempotent: true });
  // 0.1.47: respaldos locales, copia de restauración, revocados,
  // interruptores (el de pánico incluido: no debe delatar nada) y la
  // rotación a medias. Los interruptores en memoria vuelven a los de fábrica.
  await deleteLeftovers();
  try {
    const { resetFeatureFlagsInMemory } = await import("../config/featureFlags");
    resetFeatureFlagsInMemory();
  } catch {
    /* sin módulo: nada en memoria */
  }
  // Las guías que trae la app se borraron con el resto. Si se sigue en este
  // mismo proceso, hay que volver a ponerlas: con «ya están» en memoria, «cómo
  // curo una quemadura» se quedaba sin su guía (tablet emulada, 2026-12-23).
  try {
    (await import("./packsInUse")).forgetPlacedPacks();
  } catch {
    /* sin módulo (tests): nada en memoria */
  }
  // Carril F-REV: el registro del CrashGuard también vive en memoria
  // en el singleton del motor; sin este olvido, la siguiente carga lo
  // reescribiría al disco ya borrado con el conteo del mundo anterior.
  try {
    llamaEngine.resetCrashGuardMemory();
    llamaEngine.resetAccelGuardMemory();
    // M2+M3 (crash nativo): el registro de sesión nativa vive en el
    // mismo singleton y con la misma copia en memoria; su olvido va
    // con el del CrashGuard, junto a la degradación de la sesión.
    llamaEngine.resetNativeSessionMemory();
    llamaEngine.resetProvenLoadsMemory();
  } catch {
    /* motor sin CrashGuard (tests): nada en memoria */
  }

  // 4. Verificación: todo lo anterior debe haber desaparecido. Si algo
  //    sobrevive (o no se puede comprobar), se lanza en vez de declarar
  //    éxito en silencio.
  const survivors: string[] = [];
  // El nombre heredado pre-rebrand también se verifica: si la migración de
  // fichero nunca se ejecutó, Clear All Data debe igualmente eliminarlo.
  for (const db of [KNOWLEDGE_DB_NAME, LEGACY_KNOWLEDGE_DB_NAME, MEMORY_DB_NAME]) {
    for (const suffix of DB_SUFFIXES) {
      await checkGone(`${SQLITE_DIR}/${db}${suffix}`, survivors);
    }
  }
  for (const p of [
    SETTINGS_FILE,
    // W-F1: el journal de instalación se verifica ausente igual que el
    // resto del inventario. El éxito del wipe solo se declara si su
    // ausencia quedó verificada, no asumida.
    installStatePath(),
    MODELS_DIR,
    CORPUS_DIR,
    MAPS_DIR,
    EVAL_DIR,
    MASCOT_PACK_DIR,
    MASCOT_EXTRAS_DIR,
    // SN-6: y lo recibido a medias por P2P se verifica ausente.
    P2P_PARTS_DIR,
  ]) {
    await checkGone(p, survivors);
  }
  await checkEmpty(CACHE_DIR, survivors);
  for (const f of (await usbFolder?.list()) ?? []) survivors.push(`usb-import/${f.name}`);
  await checkLeftovers(survivors);
  if ((await peekDatabaseKey()) !== null) survivors.push("keystore:nido_db_key");
  if ((await readVaultBlob()) !== null) survivors.push("keystore:nido_db_key_wrapped_v1");
  // F2-02: la marca D9 no puede sobrevivir al borrado.
  if ((await readVaultSetting(LAST_BACKUP_KEY)) !== null)
    survivors.push(`secureStore:${LAST_BACKUP_KEY}`);
  // F2-06: tampoco la llave de sellado del staging de rotación.
  if ((await readVaultSetting(STAGING_KEY_NAME)) !== null)
    survivors.push(`secureStore:${STAGING_KEY_NAME}`);
  // Auditoría completa 2026-10-31 (F2-01): la KEK de hardware se borra
  // al principio del wipe (borrado criptográfico) sin comprobar el resultado, y deleteVaultKek traga el
  // fallo del módulo nativo. Aquí se verifica contra el propio módulo:
  // si sigue viendo una KEK, el wipe no declara éxito. Sin módulo
  // nativo no hay KEK posible (vaultStatus devuelve null).
  try {
    const { vaultStatus } = await import("../security/keyVault");
    const st = await vaultStatus();
    if (st && st.kekExists) survivors.push("keystore:KEK de hardware (bóveda)");
  } catch {
    survivors.push("keystore:KEK de hardware (no verificable)");
  }
  // Auditoría completa 2026-10-31 (F2-03): el prompt privado vive en
  // SecureStore y clearSettings lo borra sin comprobar el resultado.
  // Se verifica su ausencia: es texto del usuario y no puede
  // sobrevivir a un borrado que promete totalidad.
  if (await customPromptStillStored())
    survivors.push("secureStore:nido_private_custom_prompt");
  // La parte de la ficha que se veía sin desbloquear.
  if (await openCardStillStored()) survivors.push(`secureStore:${OPEN_CARD_KEY}`);
  {
    const revokedKey = await secureRevokedKeyStore.get();
    if (typeof revokedKey === "string") survivors.push("secureStore:nido_private_revoked_peers_key");
  }
  if ((await loadP2PPrivateKey()) !== null) survivors.push("keystore:nido_p2p_sk");
  if ((await loadP2PSigningKey()) !== null) survivors.push("keystore:nido_p2p_sign_sk");
  if ((await loadP2PPqSeed()) !== null) survivors.push("keystore:nido_p2p_pq_seed");
  // 5. Notificaciones del SO: ni programadas ni ya presentadas (bandeja)
  //    pueden sobrevivir. N1: las presentadas son un estado separado — la
  //    ceguera que las ignoraba fue la que creó el hallazgo.
  try {
    const pending = await Notifications.getAllScheduledNotificationsAsync();
    if (pending.length > 0)
      survivors.push(`notificaciones programadas: ${pending.length} pendiente(s)`);
  } catch {
    survivors.push("notificaciones programadas (no verificable)");
  }
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    if (presented.length > 0)
      survivors.push(`notificaciones presentadas: ${presented.length} visible(s)`);
  } catch {
    survivors.push("notificaciones presentadas (no verificable)");
  }
  if (survivors.length > 0) throw new WipeVerificationError(survivors);

  // R13: el marcador durable se retira y se VERIFICA su ausencia ANTES de
  // desbloquear el runtime P2P. Si la retirada falla (o no se puede
  // verificar), el wipe falla de forma honesta y el bloqueo P2P se mantiene
  // (fail-closed): el próximo arranque reanuda con recoverInterruptedWipe().
  // Nunca se desbloquea con un wipe sin confirmar.
  await clearWipeMarker();
  let markerGone = false;
  try {
    markerGone = !(await FileSystem.getInfoAsync(WIPE_MARKER)).exists;
  } catch {
    markerGone = false;
  }
  if (!markerGone) {
    throw new WipeVerificationError([`${WIPE_MARKER} (marcador no retirado/verificable)`]);
  }

  // R6: solo tras éxito verificado (incluido el marcador) se permite que
  // nazca un ciclo P2P nuevo (instancia fresca, identidad nueva, sin
  // sesiones heredadas). Si el wipe falla, el bloqueo queda: fail closed,
  // ningún messenger a medias.
  completeP2PDataReset();
}
