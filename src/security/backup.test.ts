/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { createHash } from "node:crypto";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock expo-file-system/legacy
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "/mock/",
  EncodingType: { UTF8: "utf8", Base64: "base64" },
  getInfoAsync: vi.fn(),
  copyAsync: vi.fn(),
  moveAsync: vi.fn(),
  makeDirectoryAsync: vi.fn(async () => {}),
  readDirectoryAsync: vi.fn().mockResolvedValue([]),
  writeAsStringAsync: vi.fn(),
  readAsStringAsync: vi.fn(),
  deleteAsync: vi.fn(),
}));

// F6-5 (Tanda F-alto): la API nueva de ficheros, con un almacén en
// memoria (strings latin1 = bytes 1:1). La creación y la extracción
// del bundle escriben por bloques con FileHandle sobre este almacén.
const filex = vi.hoisted(() => ({ files: new Map<string, string>() }));
vi.mock("expo-file-system", () => ({
  FileMode: { ReadOnly: "r", ReadWrite: "rw", WriteOnly: "w", Append: "wa", Truncate: "wt" },
  File: class {
    uri: string;
    constructor(...uris: unknown[]) {
      this.uri = uris.map(String).join("");
    }
    get exists() {
      return filex.files.has(this.uri);
    }
    create() {
      if (!filex.files.has(this.uri)) filex.files.set(this.uri, "");
    }
    open() {
      const uri = this.uri;
      let offset = 0;
      return {
        get offset() {
          return offset;
        },
        set offset(v: number) {
          offset = v;
        },
        get size() {
          return filex.files.get(uri)?.length ?? 0;
        },
        readBytes(length: number) {
          const d = filex.files.get(uri) ?? "";
          const out = new Uint8Array(Math.max(0, Math.min(length, d.length - offset)));
          for (let i = 0; i < out.length; i++) out[i] = d.charCodeAt(offset + i);
          offset += out.length;
          return out;
        },
        writeBytes(bytes: Uint8Array) {
          const cur = filex.files.get(uri) ?? "";
          let s = cur.slice(0, offset);
          for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
          s += cur.slice(offset + bytes.length);
          filex.files.set(uri, s);
          offset += bytes.length;
        },
        close() {},
      };
    }
  },
}));

// Auditoría de la mascota (2026-12-25, F2): cómo va vestida viaja con el respaldo.
const mascotx = vi.hoisted(() => ({ look: null as unknown, hidden: false, put: [] as unknown[], putHidden: [] as boolean[] }));
vi.mock("../models/settings", () => ({
  getMascotLook: async () => mascotx.look,
  getMascotHidden: async () => mascotx.hidden,
  setMascotLook: async (l: unknown) => void mascotx.put.push(l),
  setMascotHidden: async (h: boolean) => void mascotx.putHidden.push(h),
}));

// S7: el módulo de avisos, con un espía para la cancelación al restaurar.
const notifySpy = vi.hoisted(() => ({
  cancelAll: vi.fn().mockResolvedValue(undefined),
  cancelAllTasks: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../notify/notifications", () => ({
  cancelAllReminderNotifications: notifySpy.cancelAll,
  cancelAllTaskNotifications: notifySpy.cancelAllTasks,
}));

// keyManager: el compuesto nombrado del arnés (B-01, paso 4) — la DEK
// reprogramable y el handshake como doble mudo DECLARADO: el db falso
// de esta suite no puede ejecutar el real.
vi.mock("../privacy/keyManager", async () => {
  const { backupKeyManagerModule } = await import("./secureDbTestHarness");
  return backupKeyManagerModule();
});

// 0.1.47: la copia del respaldo se abre para quitar los mensajes temporales.
const sqlx = vi.hoisted(() => ({ sql: [] as string[], failWith: null as string | null, allowOpen: false, integrity: "ok" }));
vi.mock("expo-sqlite", () => ({
  // Solo se puede abrir en las pruebas de 0.1.47: el resto (p. ej. A5)
  // depende de que la apertura de prueba NO pueda completarse.
  openDatabaseAsync: async () => {
    if (!sqlx.allowOpen) return undefined; // como el stub global de vitest.setup
    return {
    execAsync: async (q: string) => {
      sqlx.sql.push(q);
      if (sqlx.failWith && q.startsWith("DELETE")) throw new Error(sqlx.failWith);
    },
    closeAsync: async () => {},
    // Auditoría 0.1.146 (B-2): la validación pasa el candidato por
    // PRAGMA integrity_check antes de tocar la base viva.
    getFirstAsync: async () => ({ n: 3 }),
    getAllAsync: async (q: string) => {
      sqlx.sql.push(q);
      return [{ integrity_check: sqlx.integrity }];
    },
    };
  },
}));

const gateLog = vi.hoisted(() => ({ events: [] as string[] }));

vi.mock("./secureDatabase", () => ({
  WAL_CHECKPOINT_SQL: "PRAGMA wal_checkpoint(TRUNCATE);",
  // SP3-S1-N1 + S13: la barrera de restauración existe en el doble con
  // su sitio registrado en el orden único (se levanta antes del cierre
  // y se suelta tras el renombrado) y en el registro de la puerta, que
  // distingue un cierre limpio de uno con error.
  beginRestoreGate: () => {
    kdbx.orden.push("barrera-restauracion-inicio");
    gateLog.events.push("begin");
  },
  endRestoreGate: (e?: unknown) => {
    kdbx.orden.push("barrera-restauracion-fin");
    gateLog.events.push(e ? "end-error" : "end");
  },
  getRestoreGate: () => null,
}));

vi.mock("./databaseManager", () => ({
  getDatabase: vi.fn().mockResolvedValue({ execAsync: vi.fn() }),
  // vi.fn para que S2 pueda juzgar su orden; el cuerpo registra el
  // cierre en el eje de la puerta (S13).
  closeDatabase: vi.fn(async () => {
    gateLog.events.push("close");
  }),
}));

// Auditoría 2026-10-31 (F3-03): la conexión de la base de conocimiento
// es la de rag/db; su checkpoint se registra aquí. T-03 de la 0.1.99
// (M-31): la limpieza post-restauración también lee su
// integrity_check, así que el doble modela una base sana legible.
const kdbx = vi.hoisted(() => ({ sql: [] as string[], failWith: null as string | null, events: [] as string[], orden: [] as string[] }));
vi.mock("../rag/db", () => ({
  getDb: async () => ({
    execAsync: async (q: string) => {
      kdbx.sql.push(q);
      kdbx.events.push("checkpoint-conocimiento");
      if (kdbx.failWith) throw new Error(kdbx.failWith);
    },
    getFirstAsync: async () => ({ n: 10 }),
    getAllAsync: async () => [{ integrity_check: "ok" }],
  }),
  // S1 (2026-12-19): la restauración cierra esta conexión antes de
  // reemplazar el archivo de conocimiento; el cierre se registra.
  closeDb: async () => {
    kdbx.events.push("cierre-conocimiento");
    // SP3-S1-N2: el cierre también entra en el registro ordenado
    // ÚNICO que comparte con los dobles de FileSystem del bloque S1,
    // para que el orden cierre→renombrado se fije sin cruzar dos
    // registros (una mutación que moviera solo el closeDb() a
    // después del renombrado quedaba verde con los dos registros).
    kdbx.orden.push("cierre-conocimiento");
  },
}));

import * as FileSystem from "expo-file-system/legacy";
import { validateBackup, exportDatabaseKey } from "./backup";
import { at } from "../testing/at";

describe("backup.ts — validación (BK-4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rechaza archivo inexistente", async () => {
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: false });
    const r = await validateBackup("/no/existe.db");
    expect(r.valid).toBe(false);
    expect(r.reason).toContain("no existe");
  });

  it("rechaza archivo demasiado pequeño", async () => {
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: 100 });
    const r = await validateBackup("/pequeno.db");
    expect(r.valid).toBe(false);
    expect(r.reason).toContain("pequeño");
  });

  it("rechaza archivo sin magic header SQLite (obsoleto - ahora usa trial-open)", async () => {
    // FIX 2026-10-09 (B13): el check de magic header se eliminó porque
    // SQLCipher cifra el header. Ahora se usa trial-open con el DEK.
    // Este test verifica que un archivo inválido sigue siendo rechazado
    // (por manifest corrupto, no por header).
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: 5000 });
    (FileSystem.readAsStringAsync as any).mockResolvedValue("esto no es sqlite");
    const r = await validateBackup("/falso.db");
    expect(r.valid).toBe(false);
    // Ahora falla por manifest, no por header (el header ya no se verifica).
  });

  it("A5: rechaza un archivo que no se pudo verificar por ninguna vía", async () => {
    // Sin manifest, y la apertura de prueba no puede completarse en este
    // entorno (módulos nativos simulados). Antes este caso se ACEPTABA
    // (fail-open): cualquier archivo de más de 1 KB pasaba la validación y
    // podía sobrescribir la base viva.
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return { exists: false };
      return { exists: true, size: 5000 };
    });
    (FileSystem.readAsStringAsync as any).mockResolvedValue("SQLite format 3\0 resto...");
    const r = await validateBackup("/sin-verificar.db");
    expect(r.valid).toBe(false);
    // Con la clave del teléfono disponible el motivo es "no se pudo
    // comprobar con la clave"; sin ella, "no se pudo verificar".
    expect(r.reason).toMatch(/verificar|comprobar/);
  });
});

describe("backup.ts — exportDatabaseKey", () => {
  it("retorna la clave en hex", async () => {
    const key = await exportDatabaseKey();
    expect(key).toBe("ab".repeat(32));
    expect(key.length).toBe(64);
  });
});

describe("backup.ts — nombre del backup de conocimiento (A2)", () => {
  it("createBackup, el bundle y la restauración usan el mismo nombre", async () => {
    const { knowledgeBackupUriFor, createPortableBundle } = await import("./backup");
    expect(knowledgeBackupUriFor("/mock/nido-backup-X.db")).toBe("/mock/nido-backup-X.knowledge.db");
    expect(knowledgeBackupUriFor("/mock/sin-extension")).toBe("/mock/sin-extension.knowledge.db");

    vi.clearAllMocks();
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: 5000 });
    (FileSystem.readAsStringAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return JSON.stringify({ sha256: "aa", dekFingerprint: "bb" });
      if (uri === "/mock/nido-backup-X.knowledge.db") return btoa("contenido conocimiento");
      return btoa("contenido principal");
    });
    filex.files.clear();
    await createPortableBundle("/mock/nido-backup-X.db");
    // F6-5: el bundle se escribe por bloques con la API nueva de
    // ficheros, no con un solo writeAsStringAsync del string entero.
    // Los datos de los dobles son base64 canónico: la creación por
    // bloques decodifica y re-codifica cada trozo y el resultado
    // tiene que ser el mismo string.
    const bundleText = filex.files.get("/mock/nido-backup-X.nidobackup.json");
    expect(bundleText).toBeDefined();
    expect(JSON.parse(bundleText!).knowledge).toBe(btoa("contenido conocimiento"));
    expect(JSON.parse(bundleText!).db).toBe(btoa("contenido principal"));
  });
});

describe("backup.ts — restaurar con la clave del respaldo (A1)", () => {
  it("normalizeBackupKey acepta 64 hex con espacios o mayúsculas y rechaza lo demás", async () => {
    const { normalizeBackupKey } = await import("./backup");
    const key = "ab".repeat(32);
    expect(normalizeBackupKey(key)).toBe(key);
    expect(normalizeBackupKey(` ${key.toUpperCase().slice(0, 32)} \n${key.slice(32)} `)).toBe(key);
    expect(normalizeBackupKey(key.slice(1))).toBeNull();
    expect(normalizeBackupKey(`${key}0`)).toBeNull();
    expect(normalizeBackupKey("zz".repeat(32))).toBeNull();
    expect(normalizeBackupKey("")).toBeNull();
  });

  it("una clave mal formada se rechaza antes de tocar ningún archivo", async () => {
    const { restoreBackupWithKey } = await import("./backup");
    vi.clearAllMocks();
    await expect(restoreBackupWithKey("/mock/b.db", "no-es-una-clave")).rejects.toThrow(/64 caracteres/);
    expect(FileSystem.copyAsync).not.toHaveBeenCalled();
  });
});

describe("backup.ts — auditoría ofensiva 2026-10-12 (0.1.29)", () => {
  it("B-1: con clave en el teléfono, un manifest correcto NO basta si no se pudo abrir el archivo", async () => {
    vi.clearAllMocks();
    // El manifest «cuadra» (SHA recalculado por el atacante), pero la
    // apertura de prueba no llega a ejecutarse en este entorno.
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: 5000 });
    (FileSystem.readAsStringAsync as any).mockImplementation(async (uri: string) =>
      uri.endsWith(".manifest.json") ? JSON.stringify({ sha256: "x", dekFingerprint: "y" }) : "BASURA",
    );
    const r = await validateBackup("/fabricado.db");
    expect(r.valid).toBe(false);
  });

  it("B-1: sin clave en el teléfono, restaurar se niega antes de tocar nada", async () => {
    const km = await import("../privacy/keyManager");
    (km.getDatabaseKeyHex as any).mockResolvedValueOnce(null);
    vi.clearAllMocks();
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup("/mock/b.db")).rejects.toMatchObject({ code: "noDeviceKey" });
    expect(FileSystem.copyAsync).not.toHaveBeenCalled();
    expect(FileSystem.writeAsStringAsync).not.toHaveBeenCalled();
  });

  it("B-3: los archivos extraídos de un bundle se borran aunque la restauración falle", async () => {
    vi.clearAllMocks();
    (FileSystem.readAsStringAsync as any).mockImplementation(async (uri: string) =>
      uri.endsWith(".nidobackup.json")
        ? JSON.stringify({ format: "nidobackup", version: 1, manifest: {}, db: "AAAA", knowledge: "BBBB" })
        : "BASURA",
    );
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: 5000 });
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup("/mock/x.nidobackup.json")).rejects.toBeTruthy();
    const deleted = (FileSystem.deleteAsync as any).mock.calls.map((c: unknown[]) => c[0]);
    // F3-19: los nombres extraídos llevan sufijo único tras el prefijo.
    expect(deleted).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^\/mock\/restored\.db-[a-z0-9-]+$/),
        expect.stringMatching(/^\/mock\/restored\.db-[a-z0-9-]+\.manifest\.json$/),
        expect.stringMatching(/^\/mock\/restored\.db-[a-z0-9-]+\.knowledge\.db$/),
      ]),
    );
  });
});

describe("backup.ts — auditoría completa 2026-10-31 (F3-03): respaldos consolidados o en voz alta", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    kdbx.sql = [];
    kdbx.failWith = null;
    kdbx.events = [];
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: 5000 });
  });

  it("si el checkpoint de la base principal falla, no hay respaldo", async () => {
    const dm = await import("./databaseManager");
    (dm.getDatabase as any).mockResolvedValueOnce({
      execAsync: async () => {
        throw new Error("checkpoint boom");
      },
    });
    const { createBackup } = await import("./backup");
    await expect(createBackup("/mock/nido-backup-T.db")).rejects.toThrow(/consolidar la base/);
    expect(FileSystem.copyAsync).not.toHaveBeenCalled();
  });

  it("el conocimiento se consolida con su conexión antes de copiarse", async () => {
    (FileSystem.copyAsync as any).mockImplementation(async (args: { from: string }) => {
      if (args.from.endsWith("nido_knowledge.db")) kdbx.events.push("copia-conocimiento");
    });
    const { createBackup } = await import("./backup");
    await createBackup("/mock/nido-backup-T.db");
    expect(kdbx.sql).toContain("PRAGMA wal_checkpoint(TRUNCATE);");
    expect(kdbx.events.indexOf("checkpoint-conocimiento")).toBeGreaterThanOrEqual(0);
    expect(at(kdbx.events, "checkpoint-conocimiento")).toBeLessThan(
      kdbx.events.indexOf("copia-conocimiento"),
    );
  });

  it("si el checkpoint del conocimiento falla, el respaldo falla en voz alta", async () => {
    kdbx.failWith = "knowledge boom";
    const { createBackup } = await import("./backup");
    try {
      await expect(createBackup("/mock/nido-backup-T.db")).rejects.toThrow(/base de conocimiento/);
    } finally {
      kdbx.failWith = null;
    }
  });
});

describe("backup.ts — 0.1.47: los mensajes temporales no van en los respaldos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: 5000 });
  });

  it("borra los temporales de la COPIA y la compacta", async () => {
    const { createBackup } = await import("./backup");
    await createBackup("/mock/nido-backup-T.db");
    expect(sqlx.sql).toContain("DELETE FROM p2p_messages WHERE ttl_sec > 0;");
    expect(sqlx.sql).toContain("VACUUM;");
    expect(at(sqlx.sql, "PRAGMA secure_delete = ON;")).toBeLessThan(at(sqlx.sql, "VACUUM;"));
  });

  it("una base anterior sin la columna se respalda igual", async () => {
    sqlx.failWith = "no such column: ttl_sec";
    const { createBackup } = await import("./backup");
    await expect(createBackup("/mock/nido-backup-T.db")).resolves.toBe("/mock/nido-backup-T.db");
  });

  it("si no se puede limpiar, no hay respaldo (y la copia se borra)", async () => {
    sqlx.failWith = "disk I/O error";
    const { createBackup } = await import("./backup");
    await expect(createBackup("/mock/nido-backup-T.db")).rejects.toThrow(/preparar el respaldo/);
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith("/mock/nido-backup-T.db", { idempotent: true });
  });
});

describe("backup.ts — auditoría completa 2026-10-31 (F3-04): restaurar sin dejar la base a medias", () => {
  const backupUri = "/mock/nido-backup-T.db";
  const dbPath = "/mock/SQLite/nido_memory.db";

  beforeEach(() => {
    vi.clearAllMocks();
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true; // la apertura de prueba debe poder pasar
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return { exists: false };
      if (uri.endsWith(".knowledge.db")) return { exists: false };
      return { exists: true, size: 5000 };
    });
    (FileSystem.copyAsync as any).mockResolvedValue(undefined);
    (FileSystem.moveAsync as any).mockResolvedValue(undefined);
    (FileSystem.deleteAsync as any).mockResolvedValue(undefined);
    (FileSystem.readDirectoryAsync as any).mockResolvedValue([]);
  });

  afterEach(() => {
    sqlx.allowOpen = false;
  });

  it("si la copia de seguridad previa falla, se aborta sin tocar la base viva", async () => {
    (FileSystem.copyAsync as any).mockImplementation(async (args: { from: string; to: string }) => {
      // SN-4: la copia previa se escribe primero a su temporal.
      if (args.to.includes("nido-restore-copy-")) throw new Error("sin espacio");
    });
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).rejects.toThrow(/copia de la base actual/);
    const copies = (FileSystem.copyAsync as any).mock.calls.map((c: any[]) => c[0]);
    expect(copies.some((c: any) => c.to === dbPath)).toBe(false);
    expect(FileSystem.moveAsync).not.toHaveBeenCalled();
  });

  it("el reemplazo es por temporal y renombrado, nunca copia directa sobre la base viva", async () => {
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).resolves.toBeDefined();
    // SN-4: también se renombran la copia previa y el marcador; sobre la
    // base viva, un solo renombrado desde el temporal.
    const moves = (FileSystem.moveAsync as any).mock.calls
      .map((c: any[]) => c[0])
      .filter((m: any) => m.to === dbPath);
    expect(moves).toHaveLength(1);
    expect(moves[0].from).toContain("nido-restore-");
    const copies = (FileSystem.copyAsync as any).mock.calls.map((c: any[]) => c[0]);
    expect(copies.some((c: any) => c.to === dbPath)).toBe(false);
    expect(copies.some((c: any) => String(c.to).includes("nido-restore-"))).toBe(true);
  });
});

describe("backup.ts — S14: el marcador durable de restauración en curso", () => {
  const backupUri = "/mock/nido-backup-T.db";
  const dbPath = "/mock/SQLite/nido_memory.db";
  const knowledgeDbPath = "/mock/SQLite/nido_knowledge.db";
  const markerUri = "/mock/SQLite/nido-restore-in-progress.json";

  beforeEach(() => {
    vi.clearAllMocks();
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return { exists: false };
      if (uri.endsWith(".knowledge.db")) return { exists: false };
      return { exists: true, size: 5000 };
    });
    (FileSystem.copyAsync as any).mockResolvedValue(undefined);
    (FileSystem.moveAsync as any).mockResolvedValue(undefined);
    (FileSystem.deleteAsync as any).mockResolvedValue(undefined);
    (FileSystem.writeAsStringAsync as any).mockResolvedValue(undefined);
    (FileSystem.readDirectoryAsync as any).mockResolvedValue([]);
  });

  afterEach(() => {
    sqlx.allowOpen = false;
  });

  it("una restauración que termina escribe el marcador antes del primer renombrado y lo borra al final", async () => {
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).resolves.toBeDefined();
    // SN-4: el marcador se escribe a su temporal y se renombra; va antes
    // del primer renombrado sobre una base viva.
    const moveCalls = (FileSystem.moveAsync as any).mock.calls.map((c: any[]) => c[0]);
    const moveOrder = (FileSystem.moveAsync as any).mock.invocationCallOrder;
    const markerMove = moveCalls.findIndex((m: any) => m.to === markerUri);
    expect(markerMove, "el marcador se escribe").toBeGreaterThanOrEqual(0);
    const firstLiveMove = moveCalls.findIndex((m: any) => m.to === dbPath || m.to === knowledgeDbPath);
    expect(firstLiveMove).toBeGreaterThanOrEqual(0);
    expect(moveOrder[markerMove]).toBeLessThan(moveOrder[firstLiveMove]);
    const deleteCalls = (FileSystem.deleteAsync as any).mock.calls.map((c: any[]) => c[0]);
    expect(deleteCalls).toContain(markerUri);
  });

  it("el barrido de arranque resuelve una restauración interrumpida: ambas bases vuelven a su copia previa", async () => {
    (FileSystem.readDirectoryAsync as any).mockResolvedValue([
      "nido-restore-in-progress.json",
      "nido_memory.db.pre-restore-2026-01-01",
      "nido_knowledge.db.pre-restore-2026-01-01",
      "nido_memory.db",
      "nido_knowledge.db",
    ]);
    const { resolveInterruptedRestore } = await import("./backup");
    await expect(resolveInterruptedRestore()).resolves.toBe(true);
    const moves = (FileSystem.moveAsync as any).mock.calls.map((c: any[]) => c[0]);
    expect(moves.some((m: any) => m.to === dbPath)).toBe(true);
    expect(moves.some((m: any) => m.to === knowledgeDbPath)).toBe(true);
    const deleteCalls = (FileSystem.deleteAsync as any).mock.calls.map((c: any[]) => c[0]);
    expect(deleteCalls).toContain(markerUri);
  });

  it("sin marcador, el barrido no toca nada", async () => {
    (FileSystem.readDirectoryAsync as any).mockResolvedValue(["nido_memory.db.pre-restore-2026-01-01"]);
    const { resolveInterruptedRestore } = await import("./backup");
    await expect(resolveInterruptedRestore()).resolves.toBe(false);
    expect(FileSystem.moveAsync).not.toHaveBeenCalled();
  });

  it("con el marcador vivo, la salud de la pareja es «no sana» aunque cada base abra bien, y no se limpia nada", async () => {
    (FileSystem.readDirectoryAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith("SQLite/")) {
        return [
          "nido-restore-in-progress.json",
          "nido_memory.db.pre-restore-2026-01-01",
          "nido_knowledge.db.pre-restore-2026-01-01",
        ];
      }
      return [];
    });
    const { checkRestoredDatabases } = await import("./backup");
    const health = await checkRestoredDatabases();
    expect(health).toEqual({ state: "unhealthy", bases: ["memory", "knowledge"] });
    const deleteCalls = (FileSystem.deleteAsync as any).mock.calls.map((c: any[]) => c[0]);
    expect(deleteCalls.some((u: string) => u.includes(".pre-restore-"))).toBe(false);
  });
});

describe("backup.ts — S13: la puerta de restauración cubre la ventana cierre→renombrado", () => {
  const backupUri = "/mock/nido-backup-T.db";

  beforeEach(() => {
    vi.clearAllMocks();
    gateLog.events.length = 0;
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return { exists: false };
      if (uri.endsWith(".knowledge.db")) return { exists: false };
      return { exists: true, size: 5000 };
    });
    (FileSystem.copyAsync as any).mockResolvedValue(undefined);
    (FileSystem.moveAsync as any).mockResolvedValue(undefined);
    (FileSystem.deleteAsync as any).mockResolvedValue(undefined);
    (FileSystem.writeAsStringAsync as any).mockResolvedValue(undefined);
    (FileSystem.readDirectoryAsync as any).mockResolvedValue([]);
  });

  afterEach(() => {
    sqlx.allowOpen = false;
  });

  it("la puerta se instala antes de cerrar la base y se levanta al final, sin error", async () => {
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).resolves.toBeDefined();
    const begin = gateLog.events.indexOf("begin");
    const close = gateLog.events.indexOf("close");
    expect(begin).toBeGreaterThanOrEqual(0);
    expect(close).toBeGreaterThan(begin);
    expect(gateLog.events[gateLog.events.length - 1]).toBe("end");
    expect(gateLog.events).not.toContain("end-error");
  });

  it("si la restauración falla, la puerta se levanta con su error (fail-closed)", async () => {
    (FileSystem.copyAsync as any).mockImplementation(async (args: { from: string; to: string }) => {
      // SN-4: la copia previa se escribe primero a su temporal.
      if (args.to.includes("nido-restore-copy-")) throw new Error("sin espacio");
    });
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).rejects.toThrow(/copia de la base actual/);
    expect(gateLog.events).toContain("begin");
    expect(gateLog.events[gateLog.events.length - 1]).toBe("end-error");
  });

  it("un respaldo inválido ni siquiera instala la puerta", async () => {
    sqlx.allowOpen = false;
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).rejects.toBeTruthy();
    expect(gateLog.events).not.toContain("begin");
  });
});

describe("backup.ts — S2: las copias previas se toman de bases ya cerradas", () => {
  const backupUri = "/mock/nido-backup-T.db";
  const dbPath = "/mock/SQLite/nido_memory.db";
  const knowledgeDbPath = "/mock/SQLite/nido_knowledge.db";

  beforeEach(() => {
    vi.clearAllMocks();
    kdbx.events.length = 0;
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return { exists: false };
      return { exists: true, size: 5000 };
    });
    (FileSystem.copyAsync as any).mockImplementation(async (args: { from: string; to: string }) => {
      // Al mismo registro que usa el doble de rag/db para su cierre:
      // un solo eje de tiempo para la base de conocimiento.
      kdbx.events.push(`copy:${args.from}->${args.to}`);
    });
    (FileSystem.moveAsync as any).mockResolvedValue(undefined);
    (FileSystem.deleteAsync as any).mockResolvedValue(undefined);
    (FileSystem.writeAsStringAsync as any).mockResolvedValue(undefined);
    (FileSystem.readDirectoryAsync as any).mockResolvedValue([]);
  });

  afterEach(() => {
    sqlx.allowOpen = false;
  });

  it("la principal se cierra antes de copiarla (orden entre dobles)", async () => {
    const { closeDatabase } = await import("./databaseManager");
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).resolves.toBeDefined();
    const closeOrder = (closeDatabase as any).mock.invocationCallOrder[0];
    const safetyCall = (FileSystem.copyAsync as any).mock.calls
      .map((c: any[], i: number) => ({ to: String(c[0]?.to ?? ""), order: (FileSystem.copyAsync as any).mock.invocationCallOrder[i] }))
      .find((c: any) => c.to.includes("nido-restore-copy-m-")); // SN-4: el temporal de la copia previa
    expect(safetyCall, "debe existir la copia previa de la principal").toBeDefined();
    expect(closeOrder).toBeLessThan(safetyCall.order);
  });

  it("la de conocimiento se cierra antes de copiarla (mismo registro)", async () => {
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).resolves.toBeDefined();
    const cierre = kdbx.events.indexOf("cierre-conocimiento");
    const copia = kdbx.events.findIndex(
      (e) => e.startsWith(`copy:${knowledgeDbPath}->`) && e.includes("nido-restore-copy-k-"),
    );
    expect(cierre, "debe cerrarse la base de conocimiento").toBeGreaterThanOrEqual(0);
    expect(copia, "debe existir su copia previa").toBeGreaterThanOrEqual(0);
    expect(cierre).toBeLessThan(copia);
  });
});

describe("backup.ts — S7: al restaurar se cancelan los avisos de la base sustituida", () => {
  const backupUri = "/mock/nido-backup-T.db";

  beforeEach(() => {
    vi.clearAllMocks();
    notifySpy.cancelAll.mockResolvedValue(undefined);
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return { exists: false };
      if (uri.endsWith(".knowledge.db")) return { exists: false };
      return { exists: true, size: 5000 };
    });
    (FileSystem.copyAsync as any).mockResolvedValue(undefined);
    (FileSystem.moveAsync as any).mockResolvedValue(undefined);
    (FileSystem.deleteAsync as any).mockResolvedValue(undefined);
    (FileSystem.writeAsStringAsync as any).mockResolvedValue(undefined);
    (FileSystem.readDirectoryAsync as any).mockResolvedValue([]);
  });

  afterEach(() => {
    sqlx.allowOpen = false;
  });

  it("una restauración que termina cancela todos los avisos de recordatorio", async () => {
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).resolves.toBeDefined();
    expect(notifySpy.cancelAll).toHaveBeenCalledTimes(1);
  });

  it("S7 (resto): también cancela los avisos de las tareas programadas de la base sustituida", async () => {
    notifySpy.cancelAllTasks.mockResolvedValue(undefined);
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).resolves.toBeDefined();
    expect(notifySpy.cancelAllTasks).toHaveBeenCalledTimes(1);
  });
});

describe("backup.ts — auditoría completa 2026-10-31 (F3-07): el conocimiento se restaura con la misma red", () => {
  const backupUri = "/mock/nido-backup-T.db";
  const knowledgeBackupUri = "/mock/nido-backup-T.knowledge.db";
  const dbPath = "/mock/SQLite/nido_memory.db";
  const knowledgeDbPath = "/mock/SQLite/nido_knowledge.db";
  const events: string[] = [];

  beforeEach(() => {
    vi.clearAllMocks();
    events.length = 0;
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return { exists: false };
      return { exists: true, size: 5000 };
    });
    (FileSystem.copyAsync as any).mockImplementation(async (args: { from: string; to: string }) => {
      events.push(`copy:${args.from}->${args.to}`);
    });
    (FileSystem.moveAsync as any).mockImplementation(async (args: { from: string; to: string }) => {
      events.push(`move:${args.from}->${args.to}`);
    });
    (FileSystem.deleteAsync as any).mockResolvedValue(undefined);
    (FileSystem.readDirectoryAsync as any).mockResolvedValue([]);
  });

  afterEach(() => {
    sqlx.allowOpen = false;
  });

  it("copia previa del conocimiento vivo antes de reemplazarlo, y reemplazo por renombrado", async () => {
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).resolves.toBeDefined();
    // SN-4: la copia previa va a su temporal y se renombra al terminar.
    const safety = events.findIndex(
      (e) => e.startsWith(`copy:${knowledgeDbPath}->`) && e.includes("nido-restore-copy-k-"),
    );
    const safetyRename = events.findIndex(
      (e) => e.startsWith("move:") && e.includes("nido-restore-copy-k-") && e.includes(`->${knowledgeDbPath}.pre-restore-`),
    );
    expect(safetyRename, "la copia previa se renombra a su nombre").toBeGreaterThan(safety);
    const kbMove = events.findIndex((e) => e.endsWith(`->${knowledgeDbPath}`) && e.startsWith("move:"));
    expect(safety, "debe existir copia previa del conocimiento").toBeGreaterThanOrEqual(0);
    expect(kbMove, "el conocimiento se reemplaza por renombrado").toBeGreaterThan(safety);
    expect(events[kbMove]).toContain("nido-restore-k-");
    // Nunca copia directa sobre la base de conocimiento viva.
    expect(events.some((e) => e === `copy:${knowledgeBackupUri}->${knowledgeDbPath}`)).toBe(false);
  });

  it("un respaldo de conocimiento inválido aborta sin tocar ninguna base", async () => {
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return { exists: false };
      if (uri === knowledgeBackupUri) return { exists: true, size: 100 }; // demasiado pequeño: inválido
      return { exists: true, size: 5000 };
    });
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).rejects.toThrow(/conocimiento no es válido/);
    // M-04 (2026-12-21): se juzga antes de tocar nada; ya no hay
    // sustitución que revertir.
    expect(events).toEqual([]);
    expect(events.some((e) => e.endsWith(`->${knowledgeDbPath}`))).toBe(false);
  });
});

describe("backup.ts — S1 (2026-12-19): el conocimiento se reemplaza con su conexión cerrada y sin sidecars viejos", () => {
  const backupUri = "/mock/nido-backup-T.db";
  const knowledgeDbPath = "/mock/SQLite/nido_knowledge.db";
  const events: string[] = [];

  beforeEach(() => {
    vi.clearAllMocks();
    events.length = 0;
    kdbx.events.length = 0;
    kdbx.orden.length = 0;
    kdbx.sql = [];
    kdbx.failWith = null;
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return { exists: false };
      return { exists: true, size: 5000 };
    });
    (FileSystem.copyAsync as any).mockImplementation(async (args: { from: string; to: string }) => {
      events.push(`copy:${args.from}->${args.to}`);
      kdbx.orden.push(`copy:${args.from}->${args.to}`);
    });
    (FileSystem.moveAsync as any).mockImplementation(async (args: { from: string; to: string }) => {
      events.push(`move:${args.from}->${args.to}`);
      kdbx.orden.push(`move:${args.from}->${args.to}`);
    });
    (FileSystem.deleteAsync as any).mockImplementation(async (uri: string) => {
      events.push(`delete:${uri}`);
      kdbx.orden.push(`delete:${uri}`);
    });
    (FileSystem.readDirectoryAsync as any).mockResolvedValue([]);
  });

  afterEach(() => {
    sqlx.allowOpen = false;
  });

  it("cierra la base de conocimiento y borra su -wal/-shm ANTES del renombrado que la sustituye", async () => {
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).resolves.toBeDefined();
    const kbMove = events.findIndex((e) => e.endsWith(`->${knowledgeDbPath}`) && e.startsWith("move:"));
    expect(kbMove, "el conocimiento se reemplaza por renombrado").toBeGreaterThanOrEqual(0);
    const cierre = kdbx.events.indexOf("cierre-conocimiento");
    expect(cierre, "la conexión de conocimiento se cierra").toBeGreaterThanOrEqual(0);
    // El orden entre el cierre y el renombrado se lee cruzando los
    // dos registros por el borrado de sidecars, que va entre ambos.
    const delWal = events.findIndex((e) => e === `delete:${knowledgeDbPath}-wal`);
    const delShm = events.findIndex((e) => e === `delete:${knowledgeDbPath}-shm`);
    expect(delWal, "se borra el -wal viejo del conocimiento").toBeGreaterThanOrEqual(0);
    expect(delShm, "se borra el -shm viejo del conocimiento").toBeGreaterThanOrEqual(0);
    expect(delWal).toBeLessThan(kbMove);
    expect(delShm).toBeLessThan(kbMove);
    // SP3-S1-N2: el orden cierre→renombrado fijado en UN solo
    // registro ordenado. Con los dos registros separados, mover
    // solo el closeDb() a después del renombrado (dejando los
    // borrados en su sitio) quedaba verde con el bug vivo: la
    // conexión viva atravesaba la sustitución.
    const cierreOrd = kdbx.orden.indexOf("cierre-conocimiento");
    const kbMoveOrd = kdbx.orden.findIndex((e) => e.endsWith(`->${knowledgeDbPath}`) && e.startsWith("move:"));
    expect(cierreOrd, "el cierre entra en el registro ordenado").toBeGreaterThanOrEqual(0);
    expect(kbMoveOrd, "el renombrado entra en el registro ordenado").toBeGreaterThanOrEqual(0);
    expect(cierreOrd).toBeLessThan(kbMoveOrd);
    // SP3-S1-N1: la barrera de restauración envuelve la ventana
    // entera: se levanta antes del cierre y se suelta después del
    // renombrado, para que ninguna apertura nueva caiga sobre el
    // fichero viejo a mitad del reemplazo.
    const barreraIni = kdbx.orden.indexOf("barrera-restauracion-inicio");
    const barreraFin = kdbx.orden.indexOf("barrera-restauracion-fin");
    expect(barreraIni, "la barrera se levanta").toBeGreaterThanOrEqual(0);
    expect(barreraFin, "la barrera se suelta").toBeGreaterThan(barreraIni);
    expect(barreraIni).toBeLessThan(cierreOrd);
    expect(barreraFin).toBeGreaterThan(kbMoveOrd);
  });

  it("un respaldo SIN conocimiento no cierra la base ni borra sus sidecars (no se toca)", async () => {
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".knowledge.db")) return { exists: false };
      if (uri.endsWith(".manifest.json")) return { exists: false };
      return { exists: true, size: 5000 };
    });
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).resolves.toBeDefined();
    expect(kdbx.events).not.toContain("cierre-conocimiento");
    expect(events.some((e) => e.startsWith(`delete:${knowledgeDbPath}`))).toBe(false);
  });
});

describe("backup.ts — auditoría completa 2026-10-31 (F3-08): huella del conocimiento en el manifest", () => {
  const backupUri = "/mock/nido-backup-T.db";
  const knowledgeBackupUri = "/mock/nido-backup-T.knowledge.db";
  const knowledgeDbPath = "/mock/SQLite/nido_knowledge.db";
  const MAIN_B64 = btoa("contenido de la base principal de prueba");
  const KNOW_B64 = btoa("contenido de la base de conocimiento de prueba");
  const events: string[] = [];

  // F6-5 (Tanda F-alto): el hash de fichero ya no pasa por
  // expo-crypto (one-shot) sino por el SHA-256 incremental puro de
  // la casa (src/models/sha256): la huella esperada es el SHA-256
  // real de los bytes, calculado aquí con node:crypto.
  const shaOfB64 = (b64: string) => createHash("sha256").update(Buffer.from(b64, "base64")).digest("hex");

  beforeEach(() => {
    vi.clearAllMocks();
    events.length = 0;
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    kdbx.sql = [];
    kdbx.failWith = null;
    (FileSystem.copyAsync as any).mockImplementation(async (args: { from: string; to: string }) => {
      events.push(`copy:${args.from}->${args.to}`);
    });
    (FileSystem.moveAsync as any).mockImplementation(async (args: { from: string; to: string }) => {
      events.push(`move:${args.from}->${args.to}`);
    });
    (FileSystem.deleteAsync as any).mockResolvedValue(undefined);
    (FileSystem.readDirectoryAsync as any).mockResolvedValue([]);
  });

  afterEach(() => {
    sqlx.allowOpen = false;
  });

  it("createBackup declara la huella del conocimiento en el manifest", async () => {
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: 5000 });
    (FileSystem.readAsStringAsync as any).mockImplementation(async (uri: string) =>
      // F6-2: las copias se leen por su nombre temporal (.partial-…)
      // antes del renombrado; el de conocimiento se reconoce por el
      // nombre, como en disco.
      uri.includes("knowledge") ? KNOW_B64 : MAIN_B64,
    );
    const written: Record<string, string> = {};
    (FileSystem.writeAsStringAsync as any).mockImplementation(async (uri: string, content: string) => {
      written[uri] = content;
    });
    const { createBackup } = await import("./backup");
    await createBackup(backupUri);
    // F6-2: el manifest se escribe a su nombre temporal y se renombra
    // al definitivo al completar; lo escrito es lo que se comprueba.
    const manifestKey = Object.keys(written).find((k) => k.startsWith(`${backupUri}.manifest.json`))!;
    const manifest = JSON.parse(written[manifestKey]);
    expect(manifest.knowledgeSha256).toBe(shaOfB64(KNOW_B64));
    expect(manifest.sha256).toBe(shaOfB64(MAIN_B64));
    expect(manifest.knowledgeSha256).not.toBe(manifest.sha256);
  });

  function manifestWith(kbSha: string): string {
    return JSON.stringify({
      version: 1,
      appVersion: "0.1.65",
      sha256: shaOfB64(MAIN_B64),
      sha256Kind: "bytes",
      dekFingerprint: createHash("sha256").update("ab".repeat(32)).digest("hex"),
      knowledgeSha256: kbSha,
    });
  }

  function setupRestore(kbSha: string) {
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri === `${knowledgeBackupUri}.manifest.json`) return { exists: false };
      return { exists: true, size: 5000 };
    });
    (FileSystem.readAsStringAsync as any).mockImplementation(async (uri: string) => {
      if (uri === `${backupUri}.manifest.json`) return manifestWith(kbSha);
      if (uri === knowledgeBackupUri) return KNOW_B64;
      return MAIN_B64;
    });
    (FileSystem.writeAsStringAsync as any).mockResolvedValue(undefined);
  }

  it("restaurar con la huella del conocimiento correcta pasa", async () => {
    setupRestore(shaOfB64(KNOW_B64));
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).resolves.toBeDefined();
    expect(events.some((e) => e.endsWith(`->${knowledgeDbPath}`) && e.startsWith("move:"))).toBe(true);
  });

  it("restaurar con la huella del conocimiento distinta aborta y no toca el conocimiento vivo", async () => {
    setupRestore("00".repeat(32));
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).rejects.toThrow(/conocimiento está corrupto/);
    expect(events.some((e) => e.endsWith(`->${knowledgeDbPath}`))).toBe(false);
  });
});

describe("backup.ts — auditoría completa 2026-10-31 (F3-16): la limpieza post-restauración exige integridad", () => {
  const deleted: string[] = [];

  function setupCleanup(integrity: string) {
    deleted.length = 0;
    (FileSystem.readDirectoryAsync as any).mockImplementation(async (uri: string) => {
      if (uri === "/mock/SQLite/") {
        return [
          "nido_memory.db.pre-restore-2026-01-01",
          "nido_knowledge.db.pre-restore-2026-01-01",
          "nido_memory.db",
        ];
      }
      return ["restored.db", "restored.knowledge.db", "settings.json"];
    });
    (FileSystem.deleteAsync as any).mockImplementation(async (uri: string) => {
      deleted.push(uri);
    });
    return import("./databaseManager").then((dm) => {
      (dm.getDatabase as any).mockResolvedValue({
        execAsync: vi.fn(),
        getFirstAsync: async () => ({ n: 10 }),
        getAllAsync: async () => [{ integrity_check: integrity }],
      });
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("con la base íntegra borra las copias previas de las dos bases y los restos de extracción", async () => {
    await setupCleanup("ok");
    const { cleanupAfterSuccessfulRestore } = await import("./backup");
    await expect(cleanupAfterSuccessfulRestore()).resolves.toBe(4);
    expect(deleted).toEqual(
      expect.arrayContaining([
        "/mock/SQLite/nido_memory.db.pre-restore-2026-01-01",
        "/mock/SQLite/nido_knowledge.db.pre-restore-2026-01-01",
        "/mock/restored.db",
        "/mock/restored.knowledge.db",
      ]),
    );
  });

  it("con la base corrupta no borra nada: la copia previa es la única red", async () => {
    await setupCleanup("database disk image is malformed");
    const { cleanupAfterSuccessfulRestore } = await import("./backup");
    await expect(cleanupAfterSuccessfulRestore()).resolves.toBe(0);
    expect(deleted).toEqual([]);
  });
});

describe("backup.ts — auditoría completa 2026-10-31 (F3-15): nada parcial con nombre válido", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    kdbx.sql = [];
    kdbx.failWith = null;
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: 5000 });
    (FileSystem.copyAsync as any).mockResolvedValue(undefined);
    (FileSystem.deleteAsync as any).mockResolvedValue(undefined);
    (FileSystem.readAsStringAsync as any).mockResolvedValue("QUJD");
  });

  afterEach(() => {
    sqlx.allowOpen = false;
  });

  it("si crear el respaldo muere a mitad, los parciales se borran", async () => {
    (FileSystem.writeAsStringAsync as any).mockImplementation(async (uri: string) => {
      // F6-2: el manifest se escribe a su nombre temporal
      // («…manifest.json.partial-…»): la muerte se inyecta ahí.
      if (uri.includes(".manifest.json")) throw new Error("disco lleno");
    });
    const { createBackup } = await import("./backup");
    await expect(createBackup("/mock/nido-backup-T.db")).rejects.toThrow(/disco lleno/);
    const deleted = (FileSystem.deleteAsync as any).mock.calls.map((c: any[]) => c[0]);
    expect(deleted).toEqual(
      expect.arrayContaining([
        "/mock/nido-backup-T.db",
        "/mock/nido-backup-T.db.manifest.json",
        "/mock/nido-backup-T.knowledge.db",
      ]),
    );
  });

  it("el bundle comprueba el tope antes de leer los ficheros enteros", async () => {
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: 900_000_000 });
    const { createPortableBundle } = await import("./backup");
    await expect(createPortableBundle("/mock/nido-backup-T.db")).rejects.toThrow(/demasiado grande/);
    expect(FileSystem.readAsStringAsync).not.toHaveBeenCalled();
  });
});

describe("auditoría 0.1.146 (B-2): el candidato pasa integrity_check antes de tocar la base viva", () => {
  const backupUri = "/mock/nido-backup-T.db";
  beforeEach(() => {
    vi.clearAllMocks();
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    sqlx.integrity = "ok";
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return { exists: false };
      if (uri.endsWith(".knowledge.db")) return { exists: false };
      return { exists: true, size: 5000 };
    });
    (FileSystem.copyAsync as any).mockResolvedValue(undefined);
    (FileSystem.moveAsync as any).mockResolvedValue(undefined);
    (FileSystem.deleteAsync as any).mockResolvedValue(undefined);
    (FileSystem.readDirectoryAsync as any).mockResolvedValue([]);
  });
  afterEach(() => {
    sqlx.allowOpen = false;
    sqlx.integrity = "ok";
  });

  it("un candidato íntegro es válido y la comprobación se hizo", async () => {
    const r = await validateBackup(backupUri);
    expect(r.valid).toBe(true);
    expect(sqlx.sql).toContain("PRAGMA integrity_check;");
  });

  it("un candidato que abre con la clave pero está dañado se rechaza con su motivo", async () => {
    sqlx.integrity = "*** in database main ***\nPage 7: btreeInitPage() returns error code 11";
    const r = await validateBackup(backupUri);
    expect(r).toMatchObject({ valid: false, reasonCode: "integrity" });
  });

  it("restaurar un candidato dañado no toca la base viva", async () => {
    sqlx.integrity = "database disk image is malformed";
    const { restoreBackup } = await import("./backup");
    await expect(restoreBackup(backupUri)).rejects.toThrow(/integridad/);
    expect(FileSystem.copyAsync).not.toHaveBeenCalled();
    expect(FileSystem.moveAsync).not.toHaveBeenCalled();
  });
});

describe("VA-05: el respaldo crudo también tiene tope antes de abrirse", () => {
  const backupUri = "/mock/nido-backup-T.db";
  beforeEach(() => {
    vi.clearAllMocks();
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    sqlx.integrity = "ok";
    (FileSystem.copyAsync as any).mockResolvedValue(undefined);
    (FileSystem.moveAsync as any).mockResolvedValue(undefined);
    (FileSystem.deleteAsync as any).mockResolvedValue(undefined);
    (FileSystem.readDirectoryAsync as any).mockResolvedValue([]);
  });
  afterEach(() => {
    sqlx.allowOpen = false;
    sqlx.integrity = "ok";
  });

  it("un .db crudo de MAX_BUNDLE_BYTES + 1 se rechaza tooLarge y la apertura de prueba NO se ejecuta", async () => {
    const { MAX_BUNDLE_BYTES } = await import("./backup");
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: MAX_BUNDLE_BYTES + 1 });
    const r = await validateBackup(backupUri);
    expect(r).toMatchObject({ valid: false, reasonCode: "tooLarge" });
    // Sin SQL registrado: ni se abrió ni se pasó integrity_check.
    expect(sqlx.sql).toEqual([]);
  });

  it("un .db crudo de exactamente MAX_BUNDLE_BYTES pasa la puerta de tamaño y sigue a la apertura", async () => {
    const { MAX_BUNDLE_BYTES } = await import("./backup");
    (FileSystem.getInfoAsync as any).mockImplementation(async (uri: string) => {
      if (uri.endsWith(".manifest.json")) return { exists: false };
      if (uri.endsWith(".knowledge.db")) return { exists: false };
      return { exists: true, size: MAX_BUNDLE_BYTES };
    });
    const r = await validateBackup(backupUri);
    expect(r.valid).toBe(true);
    expect(sqlx.sql).toContain("PRAGMA integrity_check;");
  });

  it("restoreBackupWithKey con origen crudo por encima del tope: tooLarge y copyAsync no se llama", async () => {
    const { MAX_BUNDLE_BYTES, restoreBackupWithKey } = await import("./backup");
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: MAX_BUNDLE_BYTES + 1 });
    await expect(restoreBackupWithKey(backupUri, "cd".repeat(32))).rejects.toMatchObject({
      code: "invalid",
      detail: "tooLarge",
    });
    expect(FileSystem.copyAsync).not.toHaveBeenCalled();
  });

  it("restoreBackupWithKey con tamaño que no viene como número: también tooLarge, sin copiar", async () => {
    const { restoreBackupWithKey } = await import("./backup");
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true });
    await expect(restoreBackupWithKey(backupUri, "cd".repeat(32))).rejects.toMatchObject({
      code: "invalid",
      detail: "tooLarge",
    });
    expect(FileSystem.copyAsync).not.toHaveBeenCalled();
  });
});

describe("backup.ts — auditoría de la mascota (2026-12-25, F2): el aspecto viaja con el respaldo", () => {
  const LOOK = { outfit: "hoodie-blue", hat: "headphones", object: "none", face: "joyful", sprout: "star", extra: "none", light: "violet", eyes: "green", wool: "gray", scene: "none" };
  beforeEach(() => {
    vi.clearAllMocks();
    sqlx.sql = [];
    sqlx.failWith = null;
    sqlx.allowOpen = true;
    kdbx.sql = [];
    kdbx.failWith = null;
    kdbx.events = [];
    mascotx.look = null;
    mascotx.hidden = false;
    mascotx.put = [];
    mascotx.putHidden = [];
    (FileSystem.getInfoAsync as any).mockResolvedValue({ exists: true, size: 5000 });
    (FileSystem.writeAsStringAsync as any).mockReset().mockResolvedValue(undefined);
    (FileSystem.copyAsync as any).mockReset().mockResolvedValue(undefined);
    (FileSystem.moveAsync as any).mockReset().mockResolvedValue(undefined);
  });

  it("el manifest lleva cómo va vestida y si va escondida", async () => {
    mascotx.look = LOOK;
    mascotx.hidden = true;
    const { createBackup } = await import("./backup");
    await createBackup("/mock/nido-backup-T.db");
    const written = (FileSystem.writeAsStringAsync as any).mock.calls.find(([uri]: [string]) => uri.includes(".manifest.json"));
    expect(JSON.parse(written[1]).mascot).toEqual({ look: LOOK, hidden: true });
  });

  it("al restaurar se pone; lo que no exista vuelve a lo de fábrica, y un respaldo de antes no cambia nada", async () => {
    const { restoreMascotFromManifest } = await import("./backup");
    (FileSystem.readAsStringAsync as any).mockResolvedValueOnce(JSON.stringify({ version: 2, mascot: { look: { ...LOOK, hat: "corona-de-oro" }, hidden: true } }));
    expect(await restoreMascotFromManifest("/mock/x.manifest.json")).toBe(true);
    expect(mascotx.put).toEqual([{ ...LOOK, hat: "felt-cream" }]);
    expect(mascotx.putHidden).toEqual([true]);
    (FileSystem.readAsStringAsync as any).mockResolvedValueOnce(JSON.stringify({ version: 2 }));
    expect(await restoreMascotFromManifest("/mock/y.manifest.json")).toBe(false);
    (FileSystem.readAsStringAsync as any).mockResolvedValueOnce("{roto");
    expect(await restoreMascotFromManifest("/mock/z.manifest.json")).toBe(false);
    expect(mascotx.put.length).toBe(1);
  });
});

