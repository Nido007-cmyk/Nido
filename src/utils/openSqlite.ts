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
