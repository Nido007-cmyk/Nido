/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Rotación de DEK (F-KEY-1).
 *
 * Permite al usuario rotar la clave de cifrado de la base de datos.
 * Usa SQLCipher `PRAGMA rekey` que es atómico.
 *
 * Flujo (crash-safe, CR-3):
 * 1. Biométrico (obligatorio)
 * 2. Generar nuevo DEK (32 bytes aleatorios)
 * 3. Guardar nuevo DEK en staging (archivo temporal) ANTES del rekey
 * 4. Abrir DB con DEK viejo
 * 5. PRAGMA rekey = '<nuevo>'
 * 6. Guardar nuevo DEK en Keystore
 * 7. Borrar staging
 * 8. Si Keystore falla → revertir con rekey a la vieja
 *
 * Si la app crashea entre 5 y 6, el staging permite recuperar en el próximo
 * arranque (checkStaleRekeyStaging).
 *
 * Seguridad:
 * - Nunca loggear DEKs
 * - Los bytes sueltos del DEK nuevo se ponen a cero con fill(0) al
 *   terminar, pero los DEK viajan como strings hex, y un string en JS es
 *   inmutable: no se puede borrar de memoria; lo que se hace es soltar
 *   las referencias y dejar que el GC lo recoja. La compensación de ese
 *   residuo es el nivel B de la bóveda (lockAndTerminate al pasar la app
 *   a segundo plano), no un borrado que JS no puede hacer.
 * - Biométrico obligatorio
 * - El staging (rekey-staging.json) va CIFRADO con una llave guardada en
 *   SecureStore (Keystore de Android): ver stagingSeal.ts. Hasta 0.1.62 iba
 *   en claro (riesgo aceptado); la auditoría del 29-10-2026 lo cerró.
 */

import { getDatabaseKeyHex } from "../privacy/keyManager";
import { openStaging, sealStaging, secureStagingKeyStore, type StagingKeyStore } from "./stagingSeal";
import { requireUnlock } from "./biometricGate";
import { MANAGED_DB_NAMES, beginRekeyGate, endRekeyGate, getCurrentDriver } from "./secureDatabase";

export type RekeyErrorCode =
  | "authCancelled"
  | "authFailed"
  | "noKey"
  | "noDatabases"
  | "staging"
  | "storeFailed"
  // SN-2: el Keystore falló y una base no volvió; el staging queda y el arranque lo completa.
  | "storeFailedPending"
  // SN-3: una base viva no se dejó cerrar a tiempo; no se tocó nada.
  | "busy";

export interface RekeyResult {
  ok: boolean;
  /** Internal message (Spanish; logs and tests). */
  error?: string;
  /** Final audit (0.1.17): stable code so the screen can say it in the app language. */
  code?: RekeyErrorCode;
}

/** Default text of the unlock prompt when the caller doesn't pass a translated one. */
const DEFAULT_UNLOCK_REASON = "Rotar clave de cifrado";

/**
 * S5: cierra las conexiones vivas de las bases gestionadas. La
 * rotación abre cada base por una conexión NUEVA y le aplica el
 * rekey; si la conexión de la app sigue abierta con la clave
 * vieja en memoria, sus lecturas siguientes fallan contra el
 * archivo ya recifrado, y un cierre tardío podría volcar páginas
 * con la clave anterior. El mismo cierre que la restauración
 * hace antes de reemplazar archivos (BK-2).
 */
async function closeLiveDatabases(): Promise<void> {
  // SN-3 (auditoría 2026-12-23): cierre estricto. Desde de678793 un
  // cierre normal no falla nunca (solo avisa en el registro) y la
  // rotación seguía recifrando con la conexión vieja abierta. El
  // estricto espera a la transacción en curso, reintenta y, si la
  // base sigue ocupada, lanza DbCloseError: la rotación sale con
  // «busy» sin haber tocado ninguna base.
  const { closeDatabase } = await import("./databaseManager");
  await closeDatabase({ strict: true });
  const { closeDb } = await import("../rag/db");
  await closeDb({ strict: true });
}

/**
 * S5: reabre las bases tras la rotación, ya con la clave que
 * quedó guardada (la nueva si la rotación terminó, la de antes
 * si falló antes de guardarla). De mejor esfuerzo: si una
 * reapertura falla aquí, el próximo uso la reintenta.
 */
async function reopenLiveDatabases(): Promise<void> {
  try {
    const { getDatabase } = await import("./databaseManager");
    await getDatabase();
  } catch { /* el próximo uso de la base reintenta la apertura */ }
  try {
    const { getDb } = await import("../rag/db");
    await getDb();
  } catch { /* el próximo uso de la base reintenta la apertura */ }
}

/**
 * FIX 2026-10-09 (CR2-MULTIDB): rota la DEK de TODAS las bases gestionadas.
 *
 * Las 3 DBs de MANAGED_DB_NAMES comparten la misma DEK del Keystore, así que
 * el rekey debe cubrirlas todas con el MISMO DEK nuevo. Si solo se rotara
 * una, las otras quedarían inaccesibles (brick).
 *
 * El staging lista todas las rutas para que checkStaleRekeyStaging pueda
 * verificar cada una en el recovery.
 *
 * @param openDb Función que abre una DB con un DEK hex (inyectable para tests)
 * @param storeDek Función que guarda el DEK en Keystore (inyectable para tests)
 * @param stagingPath Ruta del archivo de staging (inyectable para tests)
 */
export async function rotateAllDatabaseKeys(
  openDb: (path: string, dekHex: string) => Promise<{ exec: (sql: string) => Promise<void>; close: () => Promise<void> }>,
  storeDek: (dekHex: string) => Promise<void>,
  stagingPath?: string,
  unlockReason: string = DEFAULT_UNLOCK_REASON,
  stagingKeys: StagingKeyStore = secureStagingKeyStore,
  gateAlreadyPassed = false
): Promise<RekeyResult> {
  // 1. Biométrico obligatorio — salvo que el llamante ya haya pasado
  // la puerta de secretos (S9). La pantalla de respaldo pasa por
  // unlockForSecret, cuya política (B-2) admite «no-lock» en un
  // teléfono sin PIN ni biometría, igual que al crear un respaldo;
  // antes, esta función volvía a pedir desbloqueo con requireUnlock,
  // que en ese teléfono lanza BiometricUnavailable y la rotación
  // moría siempre con authFailed, y en un teléfono con PIN pedía la
  // autenticación dos veces seguidas. Con gateAlreadyPassed el
  // llamante atestigua que la puerta ya se pasó (desbloqueado o
  // no-lock aceptado por la política) y no se vuelve a pedir.
  // FIX 2026-10-09: distinguir cancelación de error real.
  try {
    if (!gateAlreadyPassed) await requireUnlock(unlockReason);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    // El usuario canceló explícitamente vs. fallo del hardware/sistema.
    if (/cancel|cancelled|dismissed|user_cancel/i.test(msg)) {
      return { ok: false, error: "Autenticación cancelada", code: "authCancelled" };
    }
    return { ok: false, error: `No se pudo autenticar: ${msg || "error desconocido"}`, code: "authFailed" };
  }

  // 2. Cargar DEK actual
  const oldDekHex = await getDatabaseKeyHex();
  if (!oldDekHex) {
    return { ok: false, error: "No hay clave actual (fail-closed)", code: "noKey" };
  }
  // La DEK vieja se interpola en los PRAGMA key/rekey de abajo (al abrir
  // cada base y en la reversión): si lo guardado no son exactamente 64
  // caracteres hexadecimales, la rotación sale sin tocar nada, con la
  // misma guarda que ya usan backup.ts y keyManager.ts.
  if (!/^[0-9a-f]{64}$/i.test(oldDekHex)) {
    return { ok: false, error: "La clave actual tiene un formato inválido (fail-closed)", code: "noKey" };
  }

  // 3. Derivar rutas canónicas de las DBs existentes (CR2-PATH: no hardcodear)
  const driver = getCurrentDriver();
  const dir = driver.dbDir().replace(/\/$/, "");
  const dbPaths: string[] = [];
  for (const name of MANAGED_DB_NAMES) {
    const fullPath = `${dir}/${name}`;
    if (await driver.exists(fullPath)) {
      dbPaths.push(fullPath);
    }
  }
  if (dbPaths.length === 0) {
    return { ok: false, error: "No se encontraron bases de datos", code: "noDatabases" };
  }

  // 4. Generar nuevo DEK (uno solo para todas las DBs)
  const { getRandomBytesAsync } = await import("expo-crypto");
  const newDekBytes = await getRandomBytesAsync(32);
  const newDekHex = Array.from(newDekBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  newDekBytes.fill(0);

  // 5. Staging con TODAS las rutas + DEK viejo (crash-safe, CR-3, PARTIAL-REKEY).
  // FIX 2026-10-09 (PARTIAL-REKEY): guardar también oldDekHex para que el
  // recovery pueda converger cada DB individualmente al DEK correcto,
  // en vez de asumir que todas quedaron con el nuevo.
  const FS = await import("expo-file-system/legacy");
  const staging = stagingPath ?? `${FS.documentDirectory}rekey-staging.json`;
  try {
    await FS.writeAsStringAsync(staging, await sealStaging(JSON.stringify({
      newDekHex,
      oldDekHex,
      dbPaths,
      rekeyed: [] as string[],
      at: Date.now(),
    }), stagingKeys));
  } catch {
    return { ok: false, error: "No se pudo crear el staging (fail-closed)", code: "staging" };
  }

  // 6. Rekey de cada DB con el DEK nuevo.
  // FIX 2026-10-09 (PARTIAL-REKEY): actualizar el staging tras cada DB
  // para que el recovery sepa exactamente cuáles quedaron con el DEK nuevo.
  const openedDbs: { exec: (sql: string) => Promise<void>; close: () => Promise<void> }[] = [];
  const rekeyedPaths: string[] = [];
  let liveClosed = false;
  // La vuelta a la clave de antes, una sola sentencia para las dos
  // reversiones (fallo del keystore y rotación cortada a mitad).
  const rekeyBackSql = `PRAGMA rekey = "x'${oldDekHex}'";`;
  try {
    // S5 (barrera): la puerta de rekey sube ANTES de cerrar las
    // conexiones vivas y baja en el finally, ya con la clave
    // asentada y antes de reabrir. Mientras está subida, los
    // gestores no abren ninguna base (ver secureDatabase): cerrar
    // las vivas no basta si un uso concurrente puede reabrir a
    // mitad del recifrado con la clave vieja.
    beginRekeyGate();
    // S5: antes del primer rekey se cierran las conexiones vivas
    // de la app; si un cierre falla, la rotación no sigue (el
    // catch de fuera lo devuelve como «busy» y el finally reabre).
    // SN-3: ese «si falla» vuelve a ser verdad con el cierre
    // estricto. liveClosed va antes: si la memoria cerró y los
    // documentos no, la memoria también se reabre.
    liveClosed = true;
    try {
      await closeLiveDatabases();
    } catch (e) {
      if (e instanceof Error && e.name === "DbCloseError") {
        // Ninguna base se tocó: el staging sobra.
        try {
          await FS.deleteAsync(staging, { idempotent: true });
        } catch { /* noop: la recuperación del arranque lo trata */ }
        return { ok: false, error: e.message, code: "busy" };
      }
      throw e;
    }
    for (const dbPath of dbPaths) {
      const db = await openDb(dbPath, oldDekHex);
      openedDbs.push(db);
      await db.exec(`PRAGMA rekey = "x'${newDekHex}'";`);
      rekeyedPaths.push(dbPath);
      // Persistir progreso: si crashea aquí, el recovery sabe cuáles converger.
      try {
        await FS.writeAsStringAsync(staging, await sealStaging(JSON.stringify({
          newDekHex,
          oldDekHex,
          dbPaths,
          rekeyed: rekeyedPaths,
          at: Date.now(),
        }), stagingKeys));
      } catch { /* noop: el staging original sigue válido */ }
    }

    // 7. Guardar nuevo DEK en Keystore
    try {
      await storeDek(newDekHex);
    } catch (storeErr) {
      // Revertir TODAS las DBs al DEK viejo.
      // SN-2 (auditoría 2026-12-23): el staging solo se borra si TODAS
      // volvieron. Antes se borraba siempre: una base cuya vuelta atrás
      // fallaba (disco lleno, base ocupada) se quedaba con la DEK nueva,
      // el Keystore con la vieja, y la única copia de la nueva se iba
      // con el staging: base ilegible para siempre. Es la misma cura que
      // S4 dio a la rama general de abajo: el staging se queda y la
      // recuperación del siguiente arranque (checkStaleRekeyStaging)
      // converge cada base hacia la clave nueva.
      let allReverted = true;
      for (const db of openedDbs) {
        try {
          await db.exec(rekeyBackSql);
        } catch {
          allReverted = false;
        }
      }
      if (!allReverted) {
        return {
          ok: false,
          error: "No se pudo guardar la nueva clave y una base no volvió a la anterior; el próximo arranque lo completa",
          code: "storeFailedPending",
        };
      }
      try {
        await FS.deleteAsync(staging, { idempotent: true });
      } catch { /* noop */ }
      return { ok: false, error: "No se pudo guardar la nueva clave; se revirtió el cambio", code: "storeFailed" };
    }

    // 8. Éxito: borrar staging
    try {
      await FS.deleteAsync(staging, { idempotent: true });
    } catch { /* noop */ }

    return { ok: true };
  } catch (e) {
    // Rotación cortada a mitad (una base no se deja recifrar, o falla
    // la apertura de la siguiente): las que YA pasaron a la clave nueva
    // vuelven a la de antes, como en el fallo del keystore. Antes se
    // quedaban con la nueva mientras el keystore guardaba la vieja: la
    // reapertura del finally fallaba y la app se quedaba sin esas
    // bases hasta que la recuperación del siguiente arranque las
    // convergía hacia delante. Si todas vuelven, el staging sobra y se
    // borra; si alguna no vuelve, el staging se queda (lleva la clave
    // nueva) para que esa recuperación la complete sin perder nada.
    let allReverted = true;
    for (let i = 0; i < rekeyedPaths.length; i++) {
      try {
        await openedDbs[i].exec(rekeyBackSql);
      } catch {
        allReverted = false;
      }
    }
    if (allReverted) {
      try {
        await FS.deleteAsync(staging, { idempotent: true });
      } catch { /* noop: la recuperación del arranque lo trata */ }
    }
    return { ok: false, error: e instanceof Error ? e.message : "Error desconocido" };
  } finally {
    for (const db of openedDbs) {
      try { await db.close(); } catch { /* noop */ }
    }
    // S5: la puerta baja antes de reabrir — la clave ya quedó
    // asentada (la nueva, o la de antes si se revirtió) — y las
    // aperturas que esperaban detrás de la puerta comparten la
    // reapertura de los gestores.
    endRekeyGate();
    // S5: la app no se queda con las bases cerradas: se reabren
    // con la clave vigente, haya salido bien la rotación o no.
    if (liveClosed) await reopenLiveDatabases();
  }
}

/**
 * FIX 2026-10-09 (CR-3, CR3-NEW): verifica si hay un staging pendiente de una
 * rotación interrumpida por crash.
 *
 * CRÍTICO: no escribe ciegamente el DEK del staging al keystore. Primero hace
 * probe-open de la DB con el DEK del staging:
 * - Si abre → el rekey SÍ ocurrió antes del crash → guardar en keystore.
 * - Si NO abre → el crash fue ANTES del rekey (DB tiene DEK viejo) →
 *   borrar staging y no tocar el keystore (si lo tocáramos, brick).
 *
 * Debe llamarse al arranque de la app.
 */
export async function checkStaleRekeyStaging(
  stagingPath: string,
  storeDek: (dekHex: string) => Promise<void>,
  openDb: (path: string, dekHex: string) => Promise<{ exec: (sql: string) => Promise<void>; close: () => Promise<void> }>,
  stagingKeys: StagingKeyStore = secureStagingKeyStore
): Promise<{ recovered: boolean; error?: string }> {
  try {
    const FS = await import("expo-file-system/legacy");
    const info = await FS.getInfoAsync(stagingPath);
    if (!info.exists) return { recovered: false };
    
    // Cifrado desde la auditoría del 29-10-2026; uno en claro (0.1.62 o
    // antes) ya no se lee: openStaging lo rechaza (formato retirado en
    // 0.1.99, T-16 · P-05). Sin la llave se lanza, y ante cualquier error
    // de apertura el archivo NO se borra: el próximo arranque lo
    // reintenta (el catch de abajo).
    const raw = await openStaging(await FS.readAsStringAsync(stagingPath), stagingKeys);
    const parsed = JSON.parse(raw);
    const newDekHex = parsed.newDekHex;
    const oldDekHex: unknown = parsed.oldDekHex;
    // Solo se lee dbPaths (array): es lo único que escribe el escritor
    // vivo, rotateAllDatabaseKeys. La alternativa singular del formato
    // legacy se retiró tras cumplirse su condición (cadena post-0.1.69).
    const dbPaths: string[] = Array.isArray(parsed.dbPaths) ? parsed.dbPaths : [];
    if (!newDekHex || typeof newDekHex !== "string" || dbPaths.length === 0) {
      await FS.deleteAsync(stagingPath, { idempotent: true }).catch(() => {});
      return { recovered: false, error: "Staging corrupto, eliminado" };
    }

    // FIX 2026-10-09 (PARTIAL-REKEY): convergencia por DB cuando hay oldDekHex.
    // Para cada DB: si abre con el nuevo → ya convergida; si abre con el
    // viejo → completar su rekey ahora; si no abre con ninguno → fail-closed.
    // Solo guardar en keystore cuando TODAS convergen.
    if (typeof oldDekHex === "string" && oldDekHex.length > 0) {
      for (const dbPath of dbPaths) {
        let db: { exec: (sql: string) => Promise<void>; close: () => Promise<void> } | null = null;
        try {
          let opensWithNew = false;
          let opensWithOld = false;
          try {
            db = await openDb(dbPath, newDekHex);
            await db.exec("SELECT 1;");
            opensWithNew = true;
          } catch {
            if (db) { try { await db.close(); } catch { /* noop */ } db = null; }
            try {
              db = await openDb(dbPath, oldDekHex);
              await db.exec("SELECT 1;");
              opensWithOld = true;
            } catch {
              // No abre con ninguno.
            }
          }
          if (opensWithNew) {
            // Ya convergida.
          } else if (opensWithOld && db) {
            await db.exec(`PRAGMA rekey = "x'${newDekHex}'";`);
          } else {
            // S4 (auditoría de Claude, verificada por la casa
            // 2026-12-19): aquí NO se borra el staging. El borrado
            // anterior destruía la única copia de la DEK nueva: si
            // una base ya convergió (abre con la nueva) y otra no
            // abre con ninguna, sin el staging las convergidas
            // quedan ilegibles para siempre. La recuperación de PC
            // es fail-closed sin borrar; se adopta ese principio:
            // error en voz alta y el staging queda en pie para que
            // el siguiente arranque lo reintente con la DEK nueva
            // todavía disponible.
            return { recovered: false, error: `DB inaccesible: ${dbPath} (fail-closed)` };
          }
        } finally {
          if (db) {
            try { await db.close(); } catch { /* noop */ }
          }
        }
      }
      await storeDek(newDekHex);
      await FS.deleteAsync(stagingPath, { idempotent: true }).catch(() => {});
      return { recovered: true };
    }

    // Staging legacy sin oldDekHex: lógica anterior (CR3-NEW).
    // FIX 2026-10-09 (CR3-NEW): probe-open antes de tocar el keystore.
    // Verificar CADA DB: si alguna abre con el DEK nuevo, el rekey ocurrió.
    // Si ninguna abre, el crash fue antes del rekey.
    let anyOpened = false;
    for (const dbPath of dbPaths) {
      let probeDb: { exec: (sql: string) => Promise<void>; close: () => Promise<void> } | null = null;
      try {
        probeDb = await openDb(dbPath, newDekHex);
        await probeDb.exec("SELECT 1;");
        anyOpened = true;
      } catch {
        // Esta DB no abre con el DEK nuevo; continuar con las demás.
      } finally {
        if (probeDb) {
          try { await probeDb.close(); } catch { /* noop */ }
        }
      }
      if (anyOpened) break;
    }
    if (!anyOpened) {
      // Ninguna DB abre con el DEK nuevo → el crash fue ANTES del rekey.
      // Las DBs tienen el DEK viejo. Borrar staging, no tocar keystore.
      await FS.deleteAsync(stagingPath, { idempotent: true }).catch(() => {});
      return { recovered: false, error: "Crash antes del rekey; staging eliminado, keystore intacto" };
    }

    // El rekey SÍ ocurrió. Ahora sí guardar en keystore.
    await storeDek(newDekHex);
    await FS.deleteAsync(stagingPath, { idempotent: true }).catch(() => {});
    return { recovered: true };
  } catch (e) {
    return { recovered: false, error: e instanceof Error ? e.message : "Error" };
  }
}
