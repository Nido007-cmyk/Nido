/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La única puerta para abrir una base de datos.
 *
 * Al cerrar, expo-sqlite finaliza por su cuenta todas las consultas abiertas de
 * la conexión (finalizeUnusedStatementsBeforeClosing, encendido de fábrica).
 * Entre ellas van las internas del índice de texto (FTS5), que son suyas y que
 * sqlite3_close libera después: dos veces la misma memoria, y Android mata la
 * app («Scudo ERROR: invalid chunk state»). Pasaba al cerrar los documentos o un
 * paquete con el que ya se había buscado: al restaurar un respaldo, NIDO se
 * cerraba sin restaurar (tablet emulada, 2026-12-23).
 *
 * Con la opción apagada, SQLite cierra primero sus índices y luego la conexión.
 * NIDO no deja consultas abiertas: expo-sqlite cierra las de cada llamada.
 *
 * En el primer arranque se abren dos bases a la vez y las dos crean la carpeta.
 * La que llega segunda fallaba con «Couldn't create directory», aunque la
 * carpeta ya estaba (tablet emulada, 2026-12-23): se vuelve a intentar una vez.
 */
import * as SQLite from "expo-sqlite";
import * as FileSystem from "expo-file-system/legacy";

export const SQLITE_OPEN_OPTIONS = {
  useNewConnection: true,
  finalizeUnusedStatementsBeforeClosing: false,
} as const;

/** Lo que dice expo-sqlite cuando otra apertura creó la carpeta antes que ella. */
export const FOLDER_RACE = "Couldn't create directory";

/** Abre la base de esa ruta en una conexión propia. */
export async function openSqlite(path: string): Promise<SQLite.SQLiteDatabase> {
  const slash = path.lastIndexOf("/");
  const open = () => SQLite.openDatabaseAsync(path.slice(slash + 1), SQLITE_OPEN_OPTIONS, path.slice(0, slash));
  try {
    return await open();
  } catch (err) {
    if (!String(err).includes(FOLDER_RACE)) throw err;
    return open();
  }
}

/** Lo que lanza openSqliteReadOnly cuando el fichero no está. */
export const SQLITE_MISSING = "sqlite: el fichero no existe";

/**
 * B-13 (auditoría del 19 dic): abre un fichero que solo se lee (un pack de
 * mapa, uno que se va a importar). expo-sqlite no tiene modo de solo
 * lectura: abre en lectura y escritura, y si el fichero falta lo crea. Aquí
 * no se abre lo que no existe; si desapareció justo entre la comprobación y
 * la apertura, el fichero vacío que dejó SQLite se borra; y la conexión
 * queda en `query_only`, así que no puede escribir en él.
 */
export async function openSqliteReadOnly(path: string): Promise<SQLite.SQLiteDatabase> {
  const uri = path.startsWith("file://") ? path : `file://${path}`;
  const before = await FileSystem.getInfoAsync(uri);
  if (!before?.exists || before.isDirectory) throw new Error(SQLITE_MISSING);
  const db = await openSqlite(uri.replace(/^file:\/\//, ""));
  try {
    await db.execAsync("PRAGMA query_only = ON");
    const after = await FileSystem.getInfoAsync(uri);
    if (!after?.exists || after.isDirectory || after.size === 0) {
      throw new Error(SQLITE_MISSING);
    }
    return db;
  } catch (err) {
    await db.closeAsync().catch(() => undefined); // silencio-justificado: cerrar tras un fallo de apertura es limpieza; el error que importa es el de arriba
    if (err instanceof Error && err.message === SQLITE_MISSING) {
      // Solo el fichero vacío que acaba de crear esta apertura: nunca uno con datos.
      const left = await FileSystem.getInfoAsync(uri).catch(() => null); // silencio-justificado: sin poder mirarlo no se borra nada
      if (left?.exists && !left.isDirectory && left.size === 0) {
        await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined); // silencio-justificado: queda un fichero vacío, que la puerta de confianza ya rechaza
      }
    }
    throw err;
  }
}

