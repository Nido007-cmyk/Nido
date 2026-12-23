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
 */
import * as SQLite from "expo-sqlite";

export const SQLITE_OPEN_OPTIONS = {
  useNewConnection: true,
  finalizeUnusedStatementsBeforeClosing: false,
} as const;

/** Abre la base de esa ruta en una conexión propia. */
export async function openSqlite(path: string): Promise<SQLite.SQLiteDatabase> {
  const slash = path.lastIndexOf("/");
  return SQLite.openDatabaseAsync(path.slice(slash + 1), SQLITE_OPEN_OPTIONS, path.slice(0, slash));
}
