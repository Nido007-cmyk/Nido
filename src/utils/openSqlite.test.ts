/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Cerrar una base con índice de texto (FTS5) mataba la app: expo-sqlite
 * finalizaba también las consultas internas del índice, y SQLite las liberaba
 * otra vez. Ver openSqlite.ts. Aquí se exige la opción en la única puerta, que
 * nadie abra por otro lado, y que la librería siga leyendo esa opción.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const sqlite = vi.hoisted(() => ({ open: vi.fn(async (..._args: unknown[]) => ({ closeAsync: async () => {} })) }));
vi.mock("expo-sqlite", () => ({ openDatabaseAsync: sqlite.open }));
const fs = vi.hoisted(() => ({
  info: vi.fn(async (_uri: string): Promise<unknown> => ({ exists: true, isDirectory: false, size: 4096 })),
  remove: vi.fn(async (_uri: string, _o?: unknown) => undefined),
}));
vi.mock("expo-file-system/legacy", () => ({ getInfoAsync: fs.info, deleteAsync: fs.remove }));

import { closeOrWarn } from "./closeOrWarn";
import { FOLDER_RACE, openSqlite, openSqliteReadOnly, SQLITE_MISSING, SQLITE_OPEN_OPTIONS } from "./openSqlite";

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "node_modules" || name === "android") return [];
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });

describe("la única puerta para abrir una base", () => {
  it("abre en su conexión y sin que expo-sqlite finalice consultas al cerrar", async () => {
    await openSqlite("file:///docs/SQLite/nido_knowledge.db");
    expect(sqlite.open).toHaveBeenCalledWith("nido_knowledge.db", { useNewConnection: true, finalizeUnusedStatementsBeforeClosing: false }, "file:///docs/SQLite");
    expect(SQLITE_OPEN_OPTIONS.finalizeUnusedStatementsBeforeClosing).toBe(false);
  });

  it("si no se puede cerrar, sigue adelante y lo dice", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await closeOrWarn({ closeAsync: async () => Promise.reject(new Error("unable to close due to unfinalized statements")) }, "la memoria");
    expect(warn).toHaveBeenCalledWith("[sqlite] la memoria no se cerró:", "unable to close due to unfinalized statements");
    warn.mockRestore();
  });

  it("si otra apertura creó la carpeta a la vez, abre a la segunda", async () => {
    sqlite.open.mockClear();
    sqlite.open.mockRejectedValueOnce(new Error("Call to function 'ExpoSQLite.ensureDatabasePathExistsAsync' has been rejected.\n→ Caused by: Could not open database file:///docs/SQLite/a.db. Couldn't create directory '/docs/SQLite'. Path already points to a non-normal file."));
    await expect(openSqlite("file:///docs/SQLite/a.db")).resolves.toBeDefined();
    expect(sqlite.open).toHaveBeenCalledTimes(2);
  });

  it("cualquier otro fallo sale tal cual, sin reintento", async () => {
    sqlite.open.mockClear();
    sqlite.open.mockRejectedValueOnce(new Error("file is not a database"));
    await expect(openSqlite("file:///docs/SQLite/a.db")).rejects.toThrow("file is not a database");
    expect(sqlite.open).toHaveBeenCalledTimes(1);
  });

  it("nadie abre por otro lado", () => {
    const others = [...files("src"), ...files("modules"), "App.tsx"].filter(
      (f) =>
        !f.endsWith("openSqlite.ts") &&
        // Sin comentarios: secureDatabase.ts explica ahí cómo se abría antes.
        /\b(?:openDatabase(?:Async|Sync)|withExclusiveTransactionAsync|useSQLiteContext|SQLiteProvider)\s*[(<]/.test(readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")),
    );
    expect(others).toEqual([]);
  });

  it("la librería instalada sigue diciendo eso cuando la carpeta aparece en medio", () => {
    const kt = readFileSync("node_modules/expo-sqlite/android/src/main/java/expo/modules/sqlite/SQLiteHelpers.kt", "utf8");
    expect(kt).toContain(`throw IOException("${FOLDER_RACE} `);
  });

  it("la librería instalada sigue leyendo esa opción al cerrar", () => {
    const kt = readFileSync("node_modules/expo-sqlite/android/src/main/java/expo/modules/sqlite/SQLiteModule.kt", "utf8");
    expect(kt).toMatch(/if \(!database\.openOptions\.finalizeUnusedStatementsBeforeClosing\) \{\s*return/);
  });
});

describe("B-13: abrir un fichero que solo se lee", () => {
  const db = () => ({ closeAsync: vi.fn(async () => {}), execAsync: vi.fn(async (_sql: string) => {}) });

  it("no abre (ni crea) lo que no existe", async () => {
    sqlite.open.mockClear();
    fs.info.mockResolvedValueOnce({ exists: false, isDirectory: false });
    await expect(openSqliteReadOnly("/docs/maps/a.mbtiles")).rejects.toThrow(SQLITE_MISSING);
    expect(sqlite.open).not.toHaveBeenCalled();
  });

  it("la conexión queda en solo lectura (query_only)", async () => {
    sqlite.open.mockClear();
    const d = db();
    sqlite.open.mockResolvedValueOnce(d);
    await expect(openSqliteReadOnly("/docs/maps/a.mbtiles")).resolves.toBe(d);
    expect(sqlite.open).toHaveBeenCalledWith("a.mbtiles", expect.anything(), "/docs/maps");
    expect(fs.info).toHaveBeenCalledWith("file:///docs/maps/a.mbtiles");
    expect(d.execAsync).toHaveBeenCalledWith("PRAGMA query_only = ON");
  });

  it("si desapareció justo antes de abrir, cierra y borra el fichero vacío que dejó SQLite", async () => {
    fs.remove.mockClear();
    const d = db();
    sqlite.open.mockResolvedValueOnce(d);
    fs.info
      .mockResolvedValueOnce({ exists: true, isDirectory: false, size: 4096 })
      .mockResolvedValueOnce({ exists: true, isDirectory: false, size: 0 })
      .mockResolvedValueOnce({ exists: true, isDirectory: false, size: 0 });
    await expect(openSqliteReadOnly("/docs/maps/a.mbtiles")).rejects.toThrow(SQLITE_MISSING);
    expect(d.closeAsync).toHaveBeenCalled();
    expect(fs.remove).toHaveBeenCalledWith("file:///docs/maps/a.mbtiles", { idempotent: true });
  });

  it("un fallo de otra clase no borra nada", async () => {
    fs.remove.mockClear();
    const d = db();
    d.execAsync.mockRejectedValueOnce(new Error("database is locked"));
    sqlite.open.mockResolvedValueOnce(d);
    await expect(openSqliteReadOnly("/docs/maps/a.mbtiles")).rejects.toThrow("database is locked");
    expect(d.closeAsync).toHaveBeenCalled();
    expect(fs.remove).not.toHaveBeenCalled();
  });
});
