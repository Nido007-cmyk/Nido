/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * secureDatabase.test.ts — NIDO: tests de la migración plaintext→SQLCipher.
 *
 * El FakeDriver simula la semántica de SQLCipher (clave incorrecta / sin
 * clave / base en claro → "file is not a database"; ATTACH+sqlcipher_export;
 * PRAGMA cipher_version) para probar la MÁQUINA DE ESTADOS, el orden de
 * operaciones fail-closed y la recuperación. La semántica criptográfica REAL
 * se verifica en sqlcipherReal.test.ts contra SQLCipher 4.12 de verdad.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SQLiteBindParams } from "expo-sqlite";
import {
  assertDbHandleShape,
  assertFileSystemShape,
  assertSqliteModuleShape,
  beginRestoreGate,
  buildAttachEncryptedSql,
  buildKeyPragmaSql,
  ensureEncryptedDatabase,
  endRestoreGate,
  getMigrationState,
  getRestoreGate,
  migratePlaintextToEncrypted,
  openEncryptedDatabase,
  recoverInterruptedMigration,
  wrapSecureDbHandle,
  INTEGRITY_CHECK_SQL,
  SCHEMA_SQL,
  SECURE_DB_HANDLE_METHODS,
  SQLCIPHER_EXPORT_SQL,
  VERIFY_READ_SQL,
  WAL_CHECKPOINT_SQL,
  type ScrubHold,
  type SecureDbDriver,
  type SecureDbHandle,
} from "./secureDatabase";

const DEK = "aa".repeat(32);
const WRONG_DEK = "bb".repeat(32);
const NOT_A_DB = "file is not a database";

interface FakeTable {
  sql: string | null;
  count: number;
}
interface FakeDbFile {
  kind: "plaintext" | "encrypted";
  dekHex: string | null;
  tables: Map<string, FakeTable>;
  /** Contenido sintético del fichero, para probar la pasada de ceros. */
  bytes?: string;
}

export const PLAINTEXT_BYTES = "SQLite format 3 PLAINTEXT-MARKER ".repeat(4);

/** Simula un fichero SQLite con semántica SQLCipher. */
class FakeDriver implements SecureDbDriver {
  files = new Map<string, FakeDbFile>();
  texts = new Map<string, string>();
  failExport = false;
  tamperExport = false; // la exportación pierde una tabla → huella distinta
  failCheckpoint = false;
  /** Registro de pasadas de ceros: ruta, contenido antes y después. */
  scrubs: Array<{ path: string; before: string; after: string }> = [];
  /** Orden de las operaciones destructivas (auditoría 0.1.138, H-01). */
  ops: string[] = [];

  private dir = "/fake";
  dbDir(): string {
    return this.dir + "/";
  }

  /** Crea una base en claro con tablas. */
  seedPlaintext(name: string, tables: Record<string, number>): void {
    const m = new Map<string, FakeTable>();
    for (const [t, count] of Object.entries(tables)) {
      m.set(t, { sql: `CREATE TABLE ${t} (id INTEGER)`, count });
    }
    this.files.set(`${this.dir}/${name}`, { kind: "plaintext", dekHex: null, tables: m, bytes: PLAINTEXT_BYTES });
  }

  /**
   * Auditoría 0.1.138: el fichero queda «abierto» (se guarda el objeto, no
   * el nombre). Tras un rename que pone otro fichero en su nombre, los
   * ceros caen sobre el VIEJO, como el inodo que guarda un descriptor.
   */
  async holdForScrub(path: string): Promise<ScrubHold | null> {
    const f = this.files.get(path);
    if (!f) return null;
    this.ops.push(`hold ${path}`);
    return {
      zeroAndRelease: async () => {
        const before = f.bytes ?? "";
        const after = "\0".repeat(before.length);
        this.scrubs.push({ path, before, after });
        f.bytes = after;
        this.ops.push(`ceros-retenido ${path}`);
      },
      release: async () => {
        this.ops.push(`suelta ${path}`);
      },
    };
  }

  async scrubWithZeros(path: string): Promise<void> {
    this.ops.push(`ceros ${path}`);
    const f = this.files.get(path);
    if (f) {
      const before = f.bytes ?? "";
      const after = "\0".repeat(before.length);
      this.scrubs.push({ path, before, after });
      f.bytes = after;
      return;
    }
    const t = this.texts.get(path);
    if (t !== undefined) {
      const after = "\0".repeat(t.length);
      this.scrubs.push({ path, before: t, after });
      this.texts.set(path, after);
    }
  }

  /** Crea una base cifrada con tablas (simula una principal ya migrada). */
  seedEncrypted(name: string, dekHex: string, tables: Record<string, number>): void {
    const m = new Map<string, FakeTable>();
    for (const [t, count] of Object.entries(tables)) {
      m.set(t, { sql: `CREATE TABLE ${t} (id INTEGER)`, count });
    }
    this.files.set(`${this.dir}/${name}`, {
      kind: "encrypted",
      dekHex: dekHex.toLowerCase(),
      tables: m,
    });
  }

  /** Crea un temporal cifrado con tablas dadas (contenido controlado). */
  seedTmp(tables: Record<string, number>, dekHex: string = DEK): void {
    const m = new Map<string, FakeTable>();
    for (const [t, count] of Object.entries(tables)) {
      m.set(t, { sql: `CREATE TABLE ${t} (id INTEGER)`, count });
    }
    this.files.set(`${this.dir}/${DB}.migtmp`, {
      kind: "encrypted",
      dekHex: dekHex.toLowerCase(),
      tables: m,
    });
  }

  seedSidecar(name: string, suffix: "-wal" | "-shm" | "-journal"): void {
    this.texts.set(`${this.dir}/${name}${suffix}`, "sidecar-PLAINTEXT-MARKER-bytes");
  }

  async openDb(path: string): Promise<SecureDbHandle> {
    if (!this.files.has(path)) {
      this.files.set(path, { kind: "plaintext", dekHex: null, tables: new Map() });
    }
    return new FakeHandle(this, path);
  }

  async exists(path: string): Promise<boolean> {
    return this.files.has(path) || this.texts.has(path);
  }

  async remove(path: string): Promise<void> {
    if (this.files.has(path) || this.texts.has(path)) this.ops.push(`remove ${path}`);
    this.files.delete(path);
    this.texts.delete(path);
  }

  async rename(from: string, to: string): Promise<void> {
    const f = this.files.get(from);
    if (!f) throw new Error(`rename: no existe ${from}`);
    this.ops.push(`rename ${from} -> ${to}`);
    this.files.delete(to);
    this.files.set(to, f);
    this.files.delete(from);
  }

  async writeFile(path: string, content: string): Promise<void> {
    this.texts.set(path, content);
  }

  fileKind(path: string): string | undefined {
    return this.files.get(path)?.kind;
  }
}

class FakeHandle implements SecureDbHandle {
  private keyApplied: string | null = null;
  private attach: { path: string; key: string } | null = null;
  private closed = false;

  constructor(
    private driver: FakeDriver,
    private path: string,
  ) {}

  private file(): FakeDbFile {
    const f = this.driver.files.get(this.path);
    if (!f) throw new Error(`no existe ${this.path}`);
    return f;
  }

  private checkAccess(): void {
    const f = this.file();
    if (f.kind === "plaintext") return;
    if (this.keyApplied && f.dekHex && this.keyApplied.toLowerCase() === f.dekHex.toLowerCase()) {
      return;
    }
    throw new Error(NOT_A_DB);
  }

  async execAsync(sql: string): Promise<void> {
    if (this.closed) throw new Error("closed");
    const keyMatch = sql.match(/PRAGMA key = "x'([0-9a-f]{64})'";/i);
    if (keyMatch) {
      this.keyApplied = keyMatch[1].toLowerCase();
      return;
    }
    const attachMatch = sql.match(
      /ATTACH DATABASE '((?:[^']|'')+)' AS nido_enc KEY "x'([0-9a-f]{64})'";/i,
    );
    if (attachMatch) {
      this.attach = { path: attachMatch[1].replace(/''/g, "'"), key: attachMatch[2].toLowerCase() };
      return;
    }
    if (/DETACH DATABASE nido_enc/i.test(sql)) {
      this.attach = null;
      return;
    }
    if (/wal_checkpoint/i.test(sql)) {
      if (this.driver.failCheckpoint) throw new Error("checkpoint falló");
      return;
    }
    throw new Error(`FakeHandle.execAsync: SQL no soportado: ${sql.slice(0, 60)}`);
  }

  async getAllAsync<T>(sql: string): Promise<T[]> {
    if (this.closed) throw new Error("closed");
    if (/PRAGMA cipher_version/i.test(sql)) {
      return [{ cipher_version: "4.12.0 community" }] as unknown as T[];
    }
    if (/sqlcipher_export/i.test(sql)) {
      if (this.driver.failExport) throw new Error("export falló");
      if (!this.attach) throw new Error("sin ATTACH previo");
      const src = this.file();
      const tables = new Map<string, FakeTable>();
      for (const [name, t] of src.tables) {
        if (this.driver.tamperExport && name === "p2p_messages") continue; // pierde una tabla
        tables.set(name, { sql: t.sql, count: t.count });
      }
      this.driver.files.set(this.attach.path, {
        kind: "encrypted",
        dekHex: this.attach.key,
        tables,
        bytes: "ENCRYPTED-BYTES",
      });
      return [] as unknown as T[];
    }
    if (/FROM sqlite_master/i.test(sql) && /ORDER BY/i.test(sql)) {
      this.checkAccess();
      const rows = [...this.file().tables.entries()].map(([name, t]) => ({
        type: "table",
        name,
        sql: t.sql,
      }));
      rows.sort((a, b) => a.name.localeCompare(b.name));
      return rows as unknown as T[];
    }
    throw new Error(`FakeHandle.getAllAsync: SQL no soportado: ${sql.slice(0, 60)}`);
  }

  async getFirstAsync<T>(sql: string): Promise<T | null> {
    if (this.closed) throw new Error("closed");
    if (/PRAGMA integrity_check/i.test(sql)) {
      this.checkAccess();
      return { integrity_check: "ok" } as unknown as T;
    }
    const countMatch = sql.match(/SELECT count\(\*\) AS n FROM "((?:[^"]|"")+)";/i);
    if (countMatch && !/sqlite_master/.test(sql)) {
      this.checkAccess();
      const t = this.file().tables.get(countMatch[1].replace(/""/g, '"'));
      if (!t) throw new Error(`no such table: ${countMatch[1]}`);
      return { n: t.count } as unknown as T;
    }
    if (/FROM sqlite_master/i.test(sql)) {
      this.checkAccess();
      return { n: this.file().tables.size } as unknown as T;
    }
    throw new Error(`FakeHandle.getFirstAsync: SQL no soportado: ${sql.slice(0, 60)}`);
  }

  async closeAsync(): Promise<void> {
    this.closed = true;
  }

  // 2026-10-06: el wrapper real expone runAsync y withTransactionAsync;
  // el fake debe implementarlos para seguir siendo un SecureDbHandle válido.
  async runAsync(
    _sql: string,
    _params?: unknown[],
  ): Promise<{ lastInsertRowId: number; changes: number }> {
    if (this.closed) throw new Error("closed");
    return { lastInsertRowId: 0, changes: 0 };
  }

  async withTransactionAsync(task: () => Promise<void>): Promise<void> {
    if (this.closed) throw new Error("closed");
    await task();
  }
}

const DB = "nido_memory.db";
let driver: FakeDriver;

beforeEach(() => {
  driver = new FakeDriver();
});

describe("getMigrationState", () => {
  it("sin ficheros → MIGRATION_NOT_REQUIRED", async () => {
    await expect(getMigrationState(DB, DEK, driver)).resolves.toBe("MIGRATION_NOT_REQUIRED");
  });

  it("base en claro sin marcador → MIGRATION_REQUIRED", async () => {
    driver.seedPlaintext(DB, { agent_facts: 3 });
    await expect(getMigrationState(DB, DEK, driver)).resolves.toBe("MIGRATION_REQUIRED");
  });

  it("temporal existente → MIGRATION_IN_PROGRESS", async () => {
    driver.seedPlaintext(DB, { agent_facts: 3 });
    driver.files.set("/fake/nido_memory.db.migtmp", {
      kind: "encrypted",
      dekHex: DEK,
      tables: new Map(),
    });
    await expect(getMigrationState(DB, DEK, driver)).resolves.toBe("MIGRATION_IN_PROGRESS");
  });

  it("marcador existente → MIGRATION_COMPLETE", async () => {
    driver.seedPlaintext(DB, { agent_facts: 1 });
    driver.texts.set("/fake/nido_memory.db.sqlcipher", "{}");
    await expect(getMigrationState(DB, DEK, driver)).resolves.toBe("MIGRATION_COMPLETE");
  });

  it("cifrada con la DEK correcta y sin marcador → MIGRATION_COMPLETE", async () => {
    driver.files.set("/fake/" + DB, { kind: "encrypted", dekHex: DEK, tables: new Map() });
    await expect(getMigrationState(DB, DEK, driver)).resolves.toBe("MIGRATION_COMPLETE");
  });

  it("ilegible con la DEK (otra clave) → RECOVERY_REQUIRED", async () => {
    driver.files.set("/fake/" + DB, { kind: "encrypted", dekHex: WRONG_DEK, tables: new Map() });
    await expect(getMigrationState(DB, DEK, driver)).resolves.toBe("RECOVERY_REQUIRED");
  });
});

describe("migratePlaintextToEncrypted", () => {
  it("migración completa: datos preservados, cifrada, marcador y sin sidecars", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5, p2p_messages: 7 });
    driver.seedSidecar(DB, "-wal");
    driver.seedSidecar(DB, "-shm");

    await migratePlaintextToEncrypted(DB, DEK, driver);

    // La principal ahora es cifrada con la DEK.
    expect(driver.fileKind("/fake/" + DB)).toBe("encrypted");
    // Abre con la DEK y los conteos coinciden.
    const h = await driver.openDb("/fake/" + DB);
    await h.execAsync(buildKeyPragmaSql(DEK));
    const n = await h.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM "agent_facts";`);
    expect(n?.n).toBe(5);
    await h.closeAsync();
    // Sin clave no abre.
    const h2 = await driver.openDb("/fake/" + DB);
    await expect(h2.getFirstAsync(VERIFY_READ_SQL)).rejects.toThrow(NOT_A_DB);
    await h2.closeAsync();
    // Marcador presente, temporal fuera, sidecars fuera.
    expect(await driver.exists("/fake/nido_memory.db.sqlcipher")).toBe(true);
    expect(await driver.exists("/fake/nido_memory.db.migtmp")).toBe(false);
    expect(await driver.exists("/fake/nido_memory.db-wal")).toBe(false);
    expect(await driver.exists("/fake/nido_memory.db-shm")).toBe(false);
  });

  it("asiento 15: tras verificar la cifrada, ceros sobre la principal en claro y sus sidecars antes de borrarlos", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5 });
    driver.seedSidecar(DB, "-wal");
    driver.seedSidecar(DB, "-shm");

    await migratePlaintextToEncrypted(DB, DEK, driver);

    const mainScrub = driver.scrubs.find((s) => s.path === "/fake/" + DB);
    expect(mainScrub, "la principal en claro recibe la pasada de ceros").toBeDefined();
    expect(mainScrub!.before).toContain("PLAINTEXT-MARKER");
    expect(mainScrub!.after).toBe("\0".repeat(mainScrub!.before.length));
    expect(mainScrub!.after.length).toBeGreaterThan(0);
    // Los sidecars con datos también pasan por ceros antes de desaparecer.
    for (const suffix of ["-wal", "-shm"]) {
      const s = driver.scrubs.find((x) => x.path === `/fake/${DB}${suffix}`);
      expect(s, `sidecar ${suffix} con ceros`).toBeDefined();
      expect(s!.after).toBe("\0".repeat(s!.before.length));
      expect(await driver.exists(`/fake/${DB}${suffix}`)).toBe(false);
    }
    // Tras migrar, ningún contenido que quede contiene los bytes en claro.
    for (const f of driver.files.values()) expect(f.bytes ?? "").not.toContain("PLAINTEXT-MARKER");
    for (const t of driver.texts.values()) expect(t).not.toContain("PLAINTEXT-MARKER");
    expect(driver.fileKind("/fake/" + DB)).toBe("encrypted");
  });

  it("auditoría 0.1.138 (H-01): el rename atómico va ANTES de cualquier cero o borrado del claro", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5 });
    driver.seedSidecar(DB, "-wal");
    driver.seedSidecar(DB, "-shm");

    await migratePlaintextToEncrypted(DB, DEK, driver);

    const main = "/fake/" + DB;
    const renameAt = driver.ops.indexOf(`rename ${main}.migtmp -> ${main}`);
    expect(renameAt, "hubo rename").toBeGreaterThan(-1);
    // La principal se abre (hold) antes del rename; nada destructivo antes.
    expect(driver.ops.slice(0, renameAt)).toEqual([`hold ${main}`]);
    // Ceros de los sidecars y del inodo viejo de la principal, después.
    const after = driver.ops.slice(renameAt + 1);
    expect(after).toContain(`ceros ${main}-wal`);
    expect(after).toContain(`ceros-retenido ${main}`);
    // La principal NUNCA se borra por su nombre: el rename la sustituye.
    expect(driver.ops).not.toContain(`remove ${main}`);
  });

  it("auditoría 0.1.138 (H-01): si el rename falla, el claro sigue intacto y el descriptor se suelta", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5 });
    const original = driver.rename.bind(driver);
    driver.rename = async () => {
      throw new Error("rename falló (simulado)");
    };
    await expect(migratePlaintextToEncrypted(DB, DEK, driver)).rejects.toThrow(/rename falló/);
    driver.rename = original;
    expect(driver.files.get("/fake/" + DB)?.bytes).toBe(PLAINTEXT_BYTES);
    expect(driver.ops).toContain(`suelta /fake/${DB}`);
    expect(driver.scrubs.filter((x) => x.path === "/fake/" + DB)).toEqual([]);
  });

  it("asiento 15: si la verificación de la cifrada falla, NO hay pasada de ceros sobre la original", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5, p2p_messages: 2 });
    driver.tamperExport = true; // la huella no coincide → aborta en el paso 2
    await expect(migratePlaintextToEncrypted(DB, DEK, driver)).rejects.toThrow(/no coincide/);
    expect(driver.scrubs.filter((s) => s.path === "/fake/" + DB)).toEqual([]);
    expect(driver.files.get("/fake/" + DB)?.bytes).toBe(PLAINTEXT_BYTES);
  });

  it("fallo en export → la original queda intacta y no hay marcador", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5 });
    driver.failExport = true;
    await expect(migratePlaintextToEncrypted(DB, DEK, driver)).rejects.toThrow();
    expect(driver.fileKind("/fake/" + DB)).toBe("plaintext");
    const h = await driver.openDb("/fake/" + DB);
    const n = await h.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM "agent_facts";`);
    expect(n?.n).toBe(5); // legible en claro: no se perdió nada
    await h.closeAsync();
    expect(await driver.exists("/fake/nido_memory.db.sqlcipher")).toBe(false);
    // Sin temporal creado, el estado es REQUIRED: reintento limpio.
    await expect(getMigrationState(DB, DEK, driver)).resolves.toBe("MIGRATION_REQUIRED");
  });

  it("export a medias deja temporal parcial → IN_PROGRESS → recover lo descarta y re-migra", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5 });
    driver.failExport = true;
    await expect(migratePlaintextToEncrypted(DB, DEK, driver)).rejects.toThrow();
    // Simula el temporal parcial que SQLCipher deja tras un fallo a mitad de export.
    driver.failExport = false;
    driver.files.set("/fake/nido_memory.db.migtmp", {
      kind: "encrypted",
      dekHex: WRONG_DEK,
      tables: new Map(),
    });
    await expect(getMigrationState(DB, DEK, driver)).resolves.toBe("MIGRATION_IN_PROGRESS");
    await recoverInterruptedMigration(DB, DEK, driver);
    expect(driver.fileKind("/fake/" + DB)).toBe("encrypted");
    const h = await driver.openDb("/fake/" + DB);
    await h.execAsync(buildKeyPragmaSql(DEK));
    const n = await h.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM "agent_facts";`);
    expect(n?.n).toBe(5);
    await h.closeAsync();
  });

  it("huella distinta tras export → aborta y no sustituye la original", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5, p2p_messages: 2 });
    driver.tamperExport = true;
    await expect(migratePlaintextToEncrypted(DB, DEK, driver)).rejects.toThrow(/no coincide/);
    expect(driver.fileKind("/fake/" + DB)).toBe("plaintext");
    expect(await driver.exists("/fake/nido_memory.db.sqlcipher")).toBe(false);
  });

  it("DEK inválida → no toca nada", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5 });
    await expect(migratePlaintextToEncrypted(DB, "corta", driver)).rejects.toThrow(/DEK inválida/);
    expect(driver.fileKind("/fake/" + DB)).toBe("plaintext");
  });
});

describe("recoverInterruptedMigration", () => {
  it("temporal válido + principal en claro → completa el rename", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5 });
    // Simula crash tras export+verificación pero antes del rename.
    const src = await driver.openDb("/fake/" + DB);
    await src.execAsync(
      `ATTACH DATABASE '/fake/nido_memory.db.migtmp' AS nido_enc KEY "x'${DEK}'";`,
    );
    await src.getAllAsync(SQLCIPHER_EXPORT_SQL);
    await src.closeAsync();

    await recoverInterruptedMigration(DB, DEK, driver);

    expect(driver.fileKind("/fake/" + DB)).toBe("encrypted");
    expect(await driver.exists("/fake/nido_memory.db.sqlcipher")).toBe(true);
    expect(await driver.exists("/fake/nido_memory.db.migtmp")).toBe(false);
  });

  it("asiento 15: la recuperación que promueve el temporal también pasa ceros sobre la principal en claro", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5 });
    driver.seedSidecar(DB, "-wal");
    const src = await driver.openDb("/fake/" + DB);
    await src.execAsync(
      `ATTACH DATABASE '/fake/nido_memory.db.migtmp' AS nido_enc KEY "x'${DEK}'";`,
    );
    await src.getAllAsync(SQLCIPHER_EXPORT_SQL);
    await src.closeAsync();

    await recoverInterruptedMigration(DB, DEK, driver);

    const mainScrub = driver.scrubs.find((s) => s.path === "/fake/" + DB);
    expect(mainScrub).toBeDefined();
    expect(mainScrub!.before).toContain("PLAINTEXT-MARKER");
    expect(mainScrub!.after).toBe("\0".repeat(mainScrub!.before.length));
    expect(driver.scrubs.some((s) => s.path === `/fake/${DB}-wal`)).toBe(true);
    expect(driver.fileKind("/fake/" + DB)).toBe("encrypted");
  });

  it("temporal inválido + principal en claro → descarta y re-migra", async () => {
    driver.seedPlaintext(DB, { agent_facts: 4 });
    driver.files.set("/fake/nido_memory.db.migtmp", {
      kind: "encrypted",
      dekHex: WRONG_DEK, // basura de un intento corrupto
      tables: new Map(),
    });
    await recoverInterruptedMigration(DB, DEK, driver);
    expect(driver.fileKind("/fake/" + DB)).toBe("encrypted");
    const h = await driver.openDb("/fake/" + DB);
    await h.execAsync(buildKeyPragmaSql(DEK));
    const n = await h.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM "agent_facts";`);
    expect(n?.n).toBe(4);
    await h.closeAsync();
  });

  it("sin principal y temporal válido → recupera con el rename", async () => {
    driver.files.set("/fake/nido_memory.db.migtmp", {
      kind: "encrypted",
      dekHex: DEK,
      tables: new Map([["agent_facts", { sql: "CREATE TABLE agent_facts (id INTEGER)", count: 9 }]]),
    });
    await recoverInterruptedMigration(DB, DEK, driver);
    expect(driver.fileKind("/fake/" + DB)).toBe("encrypted");
  });

  it("ni temporal ni principal legibles → RECOVERY_REQUIRED", async () => {
    driver.files.set("/fake/nido_memory.db.migtmp", {
      kind: "encrypted",
      dekHex: WRONG_DEK,
      tables: new Map(),
    });
    driver.files.set("/fake/" + DB, { kind: "encrypted", dekHex: WRONG_DEK, tables: new Map() });
    await expect(recoverInterruptedMigration(DB, DEK, driver)).rejects.toThrow(/RECOVERY_REQUIRED/);
  });
});

describe("recoverInterruptedMigration — A/F-NEW-1: la principal nunca se destruye sin prueba de contenido", () => {
  async function readCount(path: string, dek: string | null, table: string): Promise<number> {
    const h = await driver.openDb(path);
    if (dek) await h.execAsync(buildKeyPragmaSql(dek));
    const n = await h.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM "${table}";`);
    await h.closeAsync();
    return n?.n ?? -1;
  }

  it("tmp válido-pero-vacío (kill durante export) → no se promueve; contenido original preservado", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5, p2p_messages: 2 });
    // El kill durante sqlcipher_export deja un tmp que pasa integrity_check
    // pero está vacío tras el rollback.
    driver.seedTmp({}, DEK);
    await recoverInterruptedMigration(DB, DEK, driver);
    // El vacío nunca sustituyó a la principal: se re-migró desde el original.
    expect(await readCount("/fake/" + DB, DEK, "agent_facts")).toBe(5);
    expect(await readCount("/fake/" + DB, DEK, "p2p_messages")).toBe(2);
    expect(await driver.exists("/fake/nido_memory.db.migtmp")).toBe(false);
    expect(await driver.exists("/fake/nido_memory.db.sqlcipher")).toBe(true);
  });

  it("tmp parcial (faltan tablas) → no se promueve", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5, p2p_messages: 2 });
    driver.seedTmp({ agent_facts: 5 }, DEK); // export interrumpido a mitad
    await recoverInterruptedMigration(DB, DEK, driver);
    expect(await readCount("/fake/" + DB, DEK, "agent_facts")).toBe(5);
    expect(await readCount("/fake/" + DB, DEK, "p2p_messages")).toBe(2);
    expect(await driver.exists("/fake/nido_memory.db.migtmp")).toBe(false);
  });

  it("tmp con conteos distintos → no se promueve", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5 });
    driver.seedTmp({ agent_facts: 4 }, DEK); // divergencia de contenido
    await recoverInterruptedMigration(DB, DEK, driver);
    expect(await readCount("/fake/" + DB, DEK, "agent_facts")).toBe(5);
  });

  it("principal en claro + tmp bueno (misma huella) → promueve con el contenido", async () => {
    driver.seedPlaintext(DB, { agent_facts: 5 });
    const src = await driver.openDb("/fake/" + DB);
    await src.execAsync(
      `ATTACH DATABASE '/fake/nido_memory.db.migtmp' AS nido_enc KEY "x'${DEK}'";`,
    );
    await src.getAllAsync(SQLCIPHER_EXPORT_SQL);
    await src.closeAsync();
    await recoverInterruptedMigration(DB, DEK, driver);
    expect(driver.fileKind("/fake/" + DB)).toBe("encrypted");
    expect(await readCount("/fake/" + DB, DEK, "agent_facts")).toBe(5);
    expect(await driver.exists("/fake/nido_memory.db.migtmp")).toBe(false);
    expect(await driver.exists("/fake/nido_memory.db.sqlcipher")).toBe(true);
  });

  it("principal cifrada + tmp bueno (misma huella) → promueve", async () => {
    driver.seedEncrypted(DB, DEK, { agent_facts: 3 });
    driver.seedTmp({ agent_facts: 3 }, DEK);
    await recoverInterruptedMigration(DB, DEK, driver);
    expect(driver.fileKind("/fake/" + DB)).toBe("encrypted");
    expect(await readCount("/fake/" + DB, DEK, "agent_facts")).toBe(3);
    expect(await driver.exists("/fake/nido_memory.db.migtmp")).toBe(false);
    expect(await driver.exists("/fake/nido_memory.db.sqlcipher")).toBe(true);
  });

  it("principal cifrada ilegible con la DEK → fallo explícito, nada se toca, nunca silencioso", async () => {
    driver.seedEncrypted(DB, WRONG_DEK, { agent_facts: 3 });
    driver.seedTmp({ agent_facts: 3 }, DEK);
    await expect(recoverInterruptedMigration(DB, DEK, driver)).rejects.toThrow(
      /RECOVERY_REQUIRED/,
    );
    // Nada tocado: ni la principal, ni el temporal, ni marcador.
    expect(driver.fileKind("/fake/" + DB)).toBe("encrypted");
    expect(await readCount("/fake/" + DB, WRONG_DEK, "agent_facts")).toBe(3);
    expect(await driver.exists("/fake/nido_memory.db.migtmp")).toBe(true);
    expect(await driver.exists("/fake/nido_memory.db.sqlcipher")).toBe(false);
    // Estado reintentable: sigue IN_PROGRESS para una futura intervención.
    await expect(getMigrationState(DB, DEK, driver)).resolves.toBe("MIGRATION_IN_PROGRESS");
  });

  it("kill-during-export de extremo a extremo: export real, rollback simulado, original intacto", async () => {
    driver.seedPlaintext(DB, { agent_facts: 7, p2p_messages: 11 });
    // 1. El export empieza de verdad vía ATTACH + sqlcipher_export.
    const src = await driver.openDb("/fake/" + DB);
    await src.execAsync(
      `ATTACH DATABASE '/fake/nido_memory.db.migtmp' AS nido_enc KEY "x'${DEK}'";`,
    );
    await src.getAllAsync(SQLCIPHER_EXPORT_SQL);
    await src.closeAsync();
    // 2. El kill a mitad deja el tmp vacío pero estructuralmente válido
    //    (SQLite revierte la transacción no confirmada al reabrir).
    driver.files.set("/fake/nido_memory.db.migtmp", {
      kind: "encrypted",
      dekHex: DEK,
      tables: new Map(),
    });
    await recoverInterruptedMigration(DB, DEK, driver);
    // 3. La principal nunca fue sustituida por el vacío.
    expect(await readCount("/fake/" + DB, DEK, "agent_facts")).toBe(7);
    expect(await readCount("/fake/" + DB, DEK, "p2p_messages")).toBe(11);
    expect(await driver.exists("/fake/nido_memory.db.sqlcipher")).toBe(true);
  });

  it("marcador solo en éxito genuino; el fallo deja estado reintentable sin marcador", async () => {
    // Éxito genuino → marcador.
    driver.seedPlaintext(DB, { agent_facts: 1 });
    driver.seedTmp({ agent_facts: 1 }, DEK);
    await recoverInterruptedMigration(DB, DEK, driver);
    expect(await driver.exists("/fake/nido_memory.db.sqlcipher")).toBe(true);

    // Fallo (principal ilegible) → sin marcador, tmp conservado, IN_PROGRESS.
    const d2 = new FakeDriver();
    d2.seedEncrypted(DB, WRONG_DEK, { agent_facts: 1 });
    d2.seedTmp({ agent_facts: 1 }, DEK);
    await expect(recoverInterruptedMigration(DB, DEK, d2)).rejects.toThrow(/RECOVERY_REQUIRED/);
    expect(await d2.exists("/fake/nido_memory.db.sqlcipher")).toBe(false);
    expect(await d2.exists("/fake/nido_memory.db.migtmp")).toBe(true);
    await expect(getMigrationState(DB, DEK, d2)).resolves.toBe("MIGRATION_IN_PROGRESS");
  });
});

describe("openEncryptedDatabase", () => {
  it("clave incorrecta → fail-closed", async () => {
    driver.files.set("/fake/" + DB, { kind: "encrypted", dekHex: DEK, tables: new Map() });
    await expect(openEncryptedDatabase(DB, WRONG_DEK, "test", driver)).rejects.toThrow(
      /no se pudo descifra/i,
    );
  });
});

describe("ensureEncryptedDatabase", () => {
  it("end-to-end: REQUIRED → migra → abre; segunda llamada usa COMPLETE", async () => {
    driver.seedPlaintext(DB, { agent_facts: 2, p2p_messages: 1 });
    const h = await ensureEncryptedDatabase(DB, "test", { driver, dekHex: DEK });
    const n = await h.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM "p2p_messages";`);
    expect(n?.n).toBe(1);
    await h.closeAsync();

    const h2 = await ensureEncryptedDatabase(DB, "test", { driver, dekHex: DEK });
    const m = await h2.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM "agent_facts";`);
    expect(m?.n).toBe(2);
    await h2.closeAsync();
    // El marcador sigue ahí: no se re-migró.
    expect(await driver.exists("/fake/nido_memory.db.sqlcipher")).toBe(true);
  });

  it("sin DEK (dev) → abre en claro sin migrar", async () => {
    driver.seedPlaintext(DB, { agent_facts: 1 });
    const h = await ensureEncryptedDatabase(DB, "test", { driver, dekHex: null });
    const n = await h.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM "agent_facts";`);
    expect(n?.n).toBe(1);
    await h.closeAsync();
    expect(driver.fileKind("/fake/" + DB)).toBe("plaintext");
  });
});

describe("constructores de SQL", () => {
  it("buildKeyPragmaSql usa formato x'hex'", () => {
    expect(buildKeyPragmaSql(DEK)).toBe(`PRAGMA key = "x'${DEK}'";`);
  });

  it("buildAttachEncryptedSql escapa comillas simples en la ruta", () => {
    const sql = buildAttachEncryptedSql("/fake/a'b.db.migtmp", DEK);
    expect(sql).toContain(`ATTACH DATABASE '/fake/a''b.db.migtmp' AS nido_enc KEY "x'${DEK}'";`);
  });

  it("las constantes SQL son las verificadas contra SQLCipher real", () => {
    expect(SQLCIPHER_EXPORT_SQL).toBe("SELECT sqlcipher_export('nido_enc');");
    expect(VERIFY_READ_SQL).toContain("sqlite_master");
    expect(INTEGRITY_CHECK_SQL).toBe("PRAGMA integrity_check;");
    expect(WAL_CHECKPOINT_SQL).toBe("PRAGMA wal_checkpoint(TRUNCATE);");
    expect(SCHEMA_SQL).toContain("sqlite_master");
  });
});

describe("verificación de forma del módulo SQLite en runtime (regresión 2026-10-06)", () => {
  // El build diagnóstico d830374 mostró en el dispositivo físico
  // "[seed-stage:getDb:openAndMigrate] undefined is not a function":
  // ensureEncryptedDatabase() terminaba pero el handle devuelto no exponía
  // execAsync en runtime. Estas pruebas fijan que una forma de módulo o de
  // handle incorrecta falle con un mensaje claro en las aserciones, en vez
  // de "undefined is not a function" tres llamadas más tarde.

  const goodModule = {
    openDatabaseAsync: async () => ({}),
    openDatabaseSync: () => ({}),
  };
  const goodHandle = {
    execAsync: async (_sql: string) => {},
    getAllAsync: async (_sql: string) => [],
    getFirstAsync: async (_sql: string) => null,
    closeAsync: async () => {},
    // 2026-10-06: el wrapper debe exponer TODO lo que el código llama.
    // El build bbfe047 falló en el dispositivo físico porque runAsync
    // no estaba en el wrapper ("undefined is not a function" en db.ts:486).
    runAsync: async (_sql: string, _params?: unknown[]) => ({
      lastInsertRowId: 0,
      changes: 0,
    }),
    withTransactionAsync: async (_task: () => Promise<void>) => {},
  };
  const goodFs = {
    documentDirectory: "file:///docs/",
    getInfoAsync: async (_p: string) => ({ exists: false }),
    deleteAsync: async (_p: string) => {},
    moveAsync: async (_o: { from: string; to: string }) => {},
    writeAsStringAsync: async (_p: string, _c: string) => {},
  };

  it("assertSqliteModuleShape acepta un módulo con openDatabaseAsync", () => {
    expect(() => assertSqliteModuleShape(goodModule)).not.toThrow();
  });

  it("assertSqliteModuleShape rechaza un módulo sin openDatabaseAsync", () => {
    expect(() => assertSqliteModuleShape({})).toThrow(
      /openDatabaseAsync is undefined/,
    );
  });

  it("assertSqliteModuleShape rechaza el wrapper { default } de interop rota", () => {
    // Si el bundler resolviera ESM/CJS mal y dejara los exports bajo
    // .default, openDatabaseAsync no estaría en el primer nivel.
    expect(() =>
      assertSqliteModuleShape({ default: goodModule, __esModule: true }),
    ).toThrow(/Has \.default: true/);
  });

  it("assertSqliteModuleShape rechaza null/undefined", () => {
    expect(() => assertSqliteModuleShape(null)).toThrow(/shape mismatch/);
    expect(() => assertSqliteModuleShape(undefined)).toThrow(/shape mismatch/);
  });

  it("assertFileSystemShape acepta el módulo legacy completo", () => {
    expect(() => assertFileSystemShape(goodFs)).not.toThrow();
  });

  it("assertFileSystemShape rechaza funciones faltantes", () => {
    const { moveAsync: _dropped, ...rest } = goodFs;
    expect(() => assertFileSystemShape(rest)).toThrow(/missing functions: moveAsync/);
  });

  it("assertDbHandleShape acepta un handle con las 6 funciones", () => {
    expect(() => assertDbHandleShape(goodHandle, "test")).not.toThrow();
  });

  it("assertDbHandleShape rechaza un handle sin execAsync (el caso d830374)", () => {
    const { execAsync: _dropped, ...rest } = goodHandle;
    expect(() => assertDbHandleShape(rest, "test")).toThrow(
      /missing functions: execAsync/,
    );
  });

  it("assertDbHandleShape lista todas las funciones faltantes", () => {
    expect(() => assertDbHandleShape({}, "test")).toThrow(
      /missing functions: execAsync, getAllAsync, getFirstAsync, closeAsync, runAsync, withTransactionAsync/,
    );
  });

  it("assertDbHandleShape rechaza un handle sin runAsync (el caso bbfe047)", () => {
    // MODO DE FALLO EXACTO del build bbfe047 en el dispositivo físico:
    // el check parcial solo verificaba execAsync, pasaba, y luego
    // openAndMigrate() llamaba db.runAsync(...) (db.ts:486) sobre un
    // wrapper que no lo exponía → "undefined is not a function" sin
    // etiqueta de sub-stage. La aserción debe nombrar runAsync.
    const { runAsync: _dropped, ...rest } = goodHandle;
    expect(() => assertDbHandleShape(rest, "test")).toThrow(
      /missing functions:.*runAsync/,
    );
  });

  it("assertDbHandleShape rechaza un handle sin withTransactionAsync", () => {
    // withTransactionAsync lo usan db.ts (writeTransaction) y
    // databaseManager.ts; también faltaba en el wrapper.
    const { withTransactionAsync: _dropped, ...rest } = goodHandle;
    expect(() => assertDbHandleShape(rest, "test")).toThrow(
      /missing functions:.*withTransactionAsync/,
    );
  });

  it("assertDbHandleShape rechaza null/undefined", () => {
    expect(() => assertDbHandleShape(null, "test")).toThrow(/missing functions/);
  });

  it("SECURE_DB_HANDLE_METHODS cubre cada método faltante (guardia anti-desincronía)", () => {
    // Si el código consumidor empieza a llamar un método nuevo y alguien
    // lo agrega a la interfaz + wrapper pero olvida la lista (o viceversa),
    // este test lo delata: cada método de la lista, al faltar, debe hacer
    // fallar la aserción nombrándolo.
    expect(SECURE_DB_HANDLE_METHODS).toHaveLength(6);
    for (const method of SECURE_DB_HANDLE_METHODS) {
      const { [method]: _dropped, ...rest } = goodHandle;
      expect(() => assertDbHandleShape(rest, "test")).toThrow(
        new RegExp(`missing functions:.*${method}`),
      );
    }
  });
});

describe("wrapSecureDbHandle delega al handle nativo (regresión 2026-10-06)", () => {
  // Estos tests fijan que el wrapper preserve argumentos, retorno y
  // comportamiento transaccional al delegar a la implementación SQLite
  // subyacente. Si el wrapper vuelve a quedar fuera de sincronía con las
  // operaciones que openAndMigrate/RAG usan, aquí se rompe primero.

  // Mock con la forma del handle nativo (el cast es solo para salvar
  // los overloads estrictos de bind-params de expo-sqlite en tipos; en
  // runtime el objeto tiene exactamente los 6 métodos).
  type NativeHandle = Parameters<typeof wrapSecureDbHandle>[0];
  const makeNative = () =>
    ({
      execAsync: vi.fn(async (_sql: string) => {}),
      getAllAsync: vi.fn(async (_sql: string) => [{ n: 1 }]),
      getFirstAsync: vi.fn(async (_sql: string) => ({ n: 1 })),
      closeAsync: vi.fn(async () => {}),
      runAsync: vi.fn(async (_sql: string, _params?: unknown[]) => ({
        lastInsertRowId: 7,
        changes: 3,
      })),
      withTransactionAsync: vi.fn(async (task: () => Promise<void>) => {
        await task();
      }),
    }) as unknown as NativeHandle & {
      execAsync: ReturnType<typeof vi.fn>;
      getAllAsync: ReturnType<typeof vi.fn>;
      getFirstAsync: ReturnType<typeof vi.fn>;
      closeAsync: ReturnType<typeof vi.fn>;
      runAsync: ReturnType<typeof vi.fn>;
      withTransactionAsync: ReturnType<typeof vi.fn>;
    };

  it("runAsync preserva sql, params y el retorno nativo", async () => {
    const native = makeNative();
    const wrapped = wrapSecureDbHandle(native);
    const res = await wrapped.runAsync(
      "INSERT INTO meta (key, value) VALUES (?, ?);",
      ["schema_version", "1"],
    );
    expect(native.runAsync).toHaveBeenCalledTimes(1);
    expect(native.runAsync).toHaveBeenCalledWith(
      "INSERT INTO meta (key, value) VALUES (?, ?);",
      ["schema_version", "1"],
    );
    expect(res).toEqual({ lastInsertRowId: 7, changes: 3 });
  });

  it("runAsync sin params llama al nativo sin params", async () => {
    const native = makeNative();
    const wrapped = wrapSecureDbHandle(native);
    await wrapped.runAsync("DELETE FROM facts;");
    expect(native.runAsync).toHaveBeenCalledTimes(1);
    expect(native.runAsync).toHaveBeenCalledWith("DELETE FROM facts;");
  });

  it("withTransactionAsync ejecuta la tarea dentro de la transacción nativa", async () => {
    const native = makeNative();
    const wrapped = wrapSecureDbHandle(native);
    const order: string[] = [];
    await wrapped.withTransactionAsync(async () => {
      order.push("task");
    });
    expect(native.withTransactionAsync).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["task"]);
  });

  it("withTransactionAsync propaga el error de la tarea", async () => {
    const native = makeNative();
    native.withTransactionAsync = vi.fn(async (_task: () => Promise<void>) => {
      throw new Error("tx falló");
    });
    const wrapped = wrapSecureDbHandle(native);
    await expect(wrapped.withTransactionAsync(async () => {})).rejects.toThrow(
      "tx falló",
    );
  });

  it("el wrapper expone exactamente los métodos de SECURE_DB_HANDLE_METHODS", () => {
    const native = makeNative();
    const wrapped = wrapSecureDbHandle(native);
    for (const method of SECURE_DB_HANDLE_METHODS) {
      expect(
        typeof (wrapped as unknown as Record<string, unknown>)[method],
        `wrapper sin ${method}`,
      ).toBe("function");
    }
    // Y la aserción acepta el wrapper resultante.
    expect(() =>
      assertDbHandleShape(wrapped, "wrapSecureDbHandle"),
    ).not.toThrow();
  });

  // Bug 3 (2026-10-06, "datatype mismatch" en dispositivo físico al enviar
  // "Hola"): getAllAsync/getFirstAsync descartaban los params en silencio.
  // `SELECT ... LIMIT ?` corría con `?` sin bindear (= NULL) y SQLite
  // lanzaba SQLITE_MISMATCH. Estos tests fijan el reenvío.
  it("getAllAsync reenvía sql y params al nativo", async () => {
    const native = makeNative();
    const wrapped = wrapSecureDbHandle(native);
    const rows = await wrapped.getAllAsync<{ n: number }>(
      "SELECT n FROM t LIMIT ?;",
      [50],
    );
    expect(native.getAllAsync).toHaveBeenCalledTimes(1);
    expect(native.getAllAsync).toHaveBeenCalledWith(
      "SELECT n FROM t LIMIT ?;",
      [50],
    );
    expect(rows).toEqual([{ n: 1 }]);
  });

  it("getAllAsync sin params llama al nativo sin params", async () => {
    const native = makeNative();
    const wrapped = wrapSecureDbHandle(native);
    await wrapped.getAllAsync("SELECT n FROM t;");
    expect(native.getAllAsync).toHaveBeenCalledTimes(1);
    expect(native.getAllAsync).toHaveBeenCalledWith("SELECT n FROM t;");
  });

  it("getFirstAsync reenvía sql y params al nativo", async () => {
    const native = makeNative();
    const wrapped = wrapSecureDbHandle(native);
    const row = await wrapped.getFirstAsync<{ n: number }>(
      "SELECT n FROM t WHERE id = ?;",
      ["abc"],
    );
    expect(native.getFirstAsync).toHaveBeenCalledTimes(1);
    expect(native.getFirstAsync).toHaveBeenCalledWith(
      "SELECT n FROM t WHERE id = ?;",
      ["abc"],
    );
    expect(row).toEqual({ n: 1 });
  });

  it("getFirstAsync sin params llama al nativo sin params", async () => {
    const native = makeNative();
    const wrapped = wrapSecureDbHandle(native);
    await wrapped.getFirstAsync("SELECT n FROM t;");
    expect(native.getFirstAsync).toHaveBeenCalledTimes(1);
    expect(native.getFirstAsync).toHaveBeenCalledWith("SELECT n FROM t;");
  });
});

describe("puerta de restauración (S13)", () => {
  it("sin restauración en curso no hay puerta", () => {
    expect(getRestoreGate()).toBeNull();
  });

  it("quien llega durante la restauración espera, y sigue cuando termina bien", async () => {
    beginRestoreGate();
    const gate = getRestoreGate();
    expect(gate).not.toBeNull();
    let paso = false;
    const esperando = gate!.then(() => {
      paso = true;
    });
    await Promise.resolve();
    expect(paso).toBe(false);
    endRestoreGate();
    await esperando;
    expect(paso).toBe(true);
    expect(getRestoreGate()).toBeNull();
  });

  it("si la restauración falla, la puerta se envenena con su error (fail-closed)", async () => {
    beginRestoreGate();
    const gate = getRestoreGate()!;
    const fallo = new Error("restauración rota");
    endRestoreGate(fallo);
    await expect(gate).rejects.toBe(fallo);
    expect(getRestoreGate()).toBeNull();
  });

  it("una segunda instalación no pisa la puerta vigente", async () => {
    beginRestoreGate();
    const primera = getRestoreGate();
    beginRestoreGate();
    expect(getRestoreGate()).toBe(primera);
    // Capas anidadas (S13 por fuera, SP3-S1-N1 por dentro): cerrar la
    // interior no suelta la exterior; solo el último cierre la suelta.
    endRestoreGate();
    expect(getRestoreGate()).toBe(primera);
    endRestoreGate();
    expect(getRestoreGate()).toBeNull();
    await expect(primera!).resolves.toBeUndefined();
  });

  it("un error en la capa interior envenena la barrera al soltarse la exterior (fail-closed)", async () => {
    beginRestoreGate();
    const gate = getRestoreGate()!;
    beginRestoreGate();
    endRestoreGate(new Error("copia fallida"));
    expect(getRestoreGate()).toBe(gate);
    endRestoreGate();
    expect(getRestoreGate()).toBeNull();
    await expect(gate).rejects.toThrow("copia fallida");
  });

  it("un cierre de más sin barrera levantada no deja la cuenta en negativo", () => {
    endRestoreGate();
    beginRestoreGate();
    endRestoreGate();
    expect(getRestoreGate()).toBeNull();
  });
});
