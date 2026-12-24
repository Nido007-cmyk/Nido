/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Restauraciones que mueren o no pueden empezar (auditoría 2026-12-23).
 *
 * SN-4: morir durante la copia previa de los documentos ya no pone una
 * copia a medias encima de la base viva: cada copia previa se escribe a
 * un temporal, se comprueba su tamaño, se renombra y se anota en el
 * marcador; el barrido del arranque solo usa copias anotadas y completas.
 * S14 (resto): los temporales nido-restore-* huérfanos se barren al
 * arrancar. SN-3: si una base no se deja cerrar, la restauración (y la
 * vuelta atrás) salen con «busy» sin tocar nada.
 *
 * Mismo disco simulado que backup.restaurarSinPerder.test.ts; los
 * gestores de las bases y su cierre estricto son dobles (el cierre real
 * se prueba en databaseManager.lifecycle.test.ts y rag/db.lifecycle.test.ts).
 * SQLCipher no interviene: los ficheros son bytes.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  files: new Map<string, Uint8Array>(),
  freeDisk: null as number | null,
  diskFull: false,
  fillOn: null as string | null,
  moveFails: null as string | null,
  big: new Map<string, number>(),
  // Proceso muerto: la copia o el renombrado a una ruta que contenga esto
  // deja el fichero a medias y no vuelve nunca.
  dieOn: null as string | null,
}));
const close = vi.hoisted(() => ({ memoryBusy: false, knowledgeBusy: false, calls: [] as string[] }));

const DEST = "/mock/nido-backup-2026-12-21T00-00-00.db";
const MEM = "/mock/SQLite/nido_memory.db";
const KB = "/mock/SQLite/nido_knowledge.db";
const MARK = "/mock/SQLite/nido-restore-in-progress.json";

function enc(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}
function dec(b: Uint8Array): string {
  return new TextDecoder().decode(b);
}
function pseudoRandom(n: number, seed: number): Uint8Array {
  const out = new Uint8Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    out[i] = (x >> 8) & 0xff;
  }
  return out;
}
const sha256Hex = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const DEK_HEX = "ab".repeat(32);
const FINGERPRINT = createHash("sha256").update(DEK_HEX, "utf8").digest("hex");

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "/mock/",
  EncodingType: { UTF8: "utf8", Base64: "base64" },
  getInfoAsync: async (uri: string) =>
    store.files.has(uri) ? { exists: true, size: store.big.get(uri) ?? store.files.get(uri)!.length } : { exists: false },
  getFreeDiskStorageAsync: async () => store.freeDisk ?? 2 ** 40,
  readAsStringAsync: async (uri: string, opts?: { encoding?: string; position?: number; length?: number }) => {
    const data = store.files.get(uri);
    if (!data) throw new Error("no file");
    const pos = opts?.position ?? 0;
    const len = opts?.length ?? Math.max(0, data.length - pos);
    const slice = data.subarray(pos, Math.min(data.length, pos + len));
    return opts?.encoding === "base64" ? Buffer.from(slice).toString("base64") : dec(slice);
  },
  writeAsStringAsync: async (uri: string, data: string, opts?: { encoding?: string }) => {
    store.files.set(uri, opts?.encoding === "base64" ? new Uint8Array(Buffer.from(data, "base64")) : enc(data));
  },
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    if (store.moveFails && from.includes(store.moveFails)) throw new Error("EIO");
    const d = store.files.get(from);
    if (d === undefined) throw new Error("no file");
    store.files.delete(from);
    store.files.set(to, d);
  },
  copyAsync: async ({ from, to }: { from: string; to: string }) => {
    if (store.dieOn && to.includes(store.dieOn)) {
      const d = store.files.get(from) ?? new Uint8Array(0);
      store.files.set(to, d.slice(0, Math.floor(d.length / 2)));
      await new Promise(() => {});
    }
    if (store.fillOn && to.includes(store.fillOn)) store.diskFull = true;
    if (store.diskFull) {
      // Como el disco real: la copia deja un fichero a medias.
      store.files.set(to, new Uint8Array(3));
      throw new Error("ENOSPC");
    }
    const d = store.files.get(from);
    if (d === undefined) throw new Error("no file");
    store.files.set(to, d);
  },
  deleteAsync: async (uri: string) => {
    store.files.delete(uri);
  },
  makeDirectoryAsync: async () => {},
  readDirectoryAsync: async (uri: string) =>
    [...store.files.keys()].filter((k) => k.startsWith(uri)).map((k) => k.slice(uri.length)),
}));

vi.mock("expo-file-system", () => ({
  FileMode: { ReadOnly: "r", ReadWrite: "rw", WriteOnly: "w", Append: "wa", Truncate: "wt" },
  File: class {
    uri: string;
    constructor(...uris: unknown[]) {
      this.uri = uris.map(String).join("");
    }
    get exists() {
      return store.files.has(this.uri);
    }
    create() {
      if (!store.files.has(this.uri)) store.files.set(this.uri, new Uint8Array(0));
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
          return store.files.get(uri)?.length ?? 0;
        },
        readBytes(length: number) {
          const d = store.files.get(uri) ?? new Uint8Array(0);
          const out = d.subarray(offset, Math.min(d.length, offset + length));
          offset += out.length;
          return new Uint8Array(out);
        },
        writeBytes(bytes: Uint8Array) {
          const cur = store.files.get(uri) ?? new Uint8Array(0);
          const need = offset + bytes.length;
          const next = need > cur.length ? new Uint8Array(need) : cur.slice();
          if (need > cur.length) next.set(cur);
          next.set(bytes, offset);
          store.files.set(uri, next);
          offset = need;
        },
        close() {},
      };
    }
  },
}));

vi.mock("../privacy/keyManager", async () => {
  const { backupKeyManagerModule } = await import("./secureDbTestHarness");
  return backupKeyManagerModule({ dekHex: "ab".repeat(32) });
});

const fakeDb = {
  execAsync: async () => {},
  closeAsync: async () => {},
  getFirstAsync: async () => ({ n: 1 }),
  getAllAsync: async () => [{ integrity_check: "ok" }],
};
vi.mock("expo-sqlite", () => ({ openDatabaseAsync: async () => fakeDb }));
vi.mock("./secureDatabase", () => ({
  WAL_CHECKPOINT_SQL: "PRAGMA wal_checkpoint(TRUNCATE);",
  beginRestoreGate: () => {},
  endRestoreGate: () => {},
}));
vi.mock("./databaseManager", async () => {
  const { DbCloseError } = await import("../utils/closeOrWarn");
  return {
    getDatabase: async () => fakeDb,
    closeDatabase: async (o?: { strict?: boolean }) => {
      close.calls.push(`memoria${o?.strict ? ":estricto" : ""}`);
      if (close.memoryBusy && o?.strict) throw new DbCloseError("la memoria", new Error("unable to close due to unfinalized statements"));
    },
  };
});
vi.mock("../rag/db", async () => {
  const { DbCloseError } = await import("../utils/closeOrWarn");
  return {
    getDb: async () => fakeDb,
    closeDb: async (o?: { strict?: boolean }) => {
      close.calls.push(`documentos${o?.strict ? ":estricto" : ""}`);
      if (close.knowledgeBusy && o?.strict) throw new DbCloseError("los documentos", new Error("unable to close due to unfinalized statements"));
    },
  };
});
vi.mock("../notify/notifications", () => ({
  cancelAllReminderNotifications: async () => {},
  cancelAllTaskNotifications: async () => {},
}));


import {
  checkRestoredDatabases,
  createBackup,
  resolveInterruptedRestore,
  restoreBackup,
  rollbackLastRestore,
  sweepOrphanRestoreTemps,
} from "./backup";

const OLD_MEM = pseudoRandom(3000, 1);
const OLD_KB = pseudoRandom(2500, 2);
const NOW_MEM = pseudoRandom(3100, 3);
const NOW_KB = pseudoRandom(2600, 4);
const get = (uri: string) => store.files.get(uri);
const names = () => [...store.files.keys()];
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

async function seed(): Promise<void> {
  store.files.set(MEM, OLD_MEM);
  store.files.set(KB, OLD_KB);
  await createBackup(DEST);
  store.files.set(MEM, NOW_MEM);
  store.files.set(KB, NOW_KB);
}

/** Lanza la restauración y espera a que el proceso «muera» en dieOn. */
async function restoreUntilDeath(point: string): Promise<void> {
  store.dieOn = point;
  void restoreBackup(DEST).catch(() => {});
  for (let i = 0; i < 200 && !names().some((n) => n.includes(point)); i++) await tick();
  expect(names().some((n) => n.includes(point)), "el proceso murió donde se quería").toBe(true);
  store.dieOn = null;
}

beforeEach(() => {
  store.files.clear();
  store.big.clear();
  store.freeDisk = null;
  store.diskFull = false;
  store.fillOn = null;
  store.moveFails = null;
  store.dieOn = null;
  close.memoryBusy = false;
  close.knowledgeBusy = false;
  close.calls.length = 0;
});

describe("SN-4: morir a mitad de una copia previa no cuesta la base viva", () => {
  it("muerte durante la copia previa de los documentos: los documentos siguen, la memoria vuelve", async () => {
    await seed();
    await restoreUntilDeath("nido-restore-copy-k-");
    // La principal ya se había sustituido por la del respaldo.
    expect(get(MEM)).toEqual(OLD_MEM);
    expect(names().some((n) => n.includes("nido_knowledge.db.pre-restore-")), "una copia a medias no recibe nombre de copia previa").toBe(false);
    // Arranque siguiente.
    await expect(resolveInterruptedRestore()).resolves.toBe(true);
    await sweepOrphanRestoreTemps();
    expect(get(KB)).toEqual(NOW_KB);
    expect(get(MEM)).toEqual(NOW_MEM);
    expect(store.files.has(MARK)).toBe(false);
    expect(names().filter((n) => n.includes("nido-restore-"))).toEqual([]);
  });

  it("muerte durante la copia previa de la memoria: nada se sustituyó y nada se toca", async () => {
    await seed();
    await restoreUntilDeath("nido-restore-copy-m-");
    await expect(resolveInterruptedRestore()).resolves.toBe(false);
    await sweepOrphanRestoreTemps();
    await checkRestoredDatabases();
    expect(get(MEM)).toEqual(NOW_MEM);
    expect(get(KB)).toEqual(NOW_KB);
    expect(names().filter((n) => n.includes("pre-restore") || n.includes("nido-restore-"))).toEqual([]);
  });

  it("control: muerte al sustituir los documentos, con las dos copias completas: vuelven las dos", async () => {
    await seed();
    await restoreUntilDeath("nido-restore-k-");
    await expect(resolveInterruptedRestore()).resolves.toBe(true);
    expect(get(MEM)).toEqual(NOW_MEM);
    expect(get(KB)).toEqual(NOW_KB);
  });

  it("una copia anotada que ya no mide lo anotado no se usa", async () => {
    await seed();
    await restoreUntilDeath("nido-restore-k-");
    const copy = names().find((n) => n.includes("nido_knowledge.db.pre-restore-"))!;
    store.files.set(copy, get(copy)!.slice(0, 10));
    await expect(resolveInterruptedRestore()).resolves.toBe(true);
    // La memoria vuelve; los documentos, sin copia de fiar, no se pisan con la rota.
    expect(get(MEM)).toEqual(NOW_MEM);
    expect(get(KB)!.length).toBeGreaterThan(10);
  });
});

describe("S14 (resto): temporales huérfanos al arrancar", () => {
  it("barre nido-restore-* (la copia recifrada de «Restaurar con clave» incluida) y deja el marcador y las bases", async () => {
    store.files.set(MEM, NOW_MEM);
    store.files.set(KB, NOW_KB);
    store.files.set("/mock/SQLite/nido-restore-1766000000000.db", OLD_MEM);
    store.files.set("/mock/SQLite/nido-restore-1766000000000.knowledge.db", OLD_KB);
    store.files.set("/mock/SQLite/nido-restore-1766000000000.db-wal", new Uint8Array(4));
    store.files.set("/mock/SQLite/nido-restore-copy-k-2026.part", new Uint8Array(4));
    store.files.set(MARK, new TextEncoder().encode("{}"));
    await expect(sweepOrphanRestoreTemps()).resolves.toBe(4);
    expect(names().sort()).toEqual([KB, MARK, MEM].sort());
  });

  it("el arranque lo llama después del barrido de la restauración interrumpida", () => {
    const startup = readFileSync("src/routines/startup.ts", "utf8");
    const resolve = startup.indexOf("await resolveInterruptedRestore()");
    const sweep = startup.indexOf("await sweepOrphanRestoreTemps()");
    expect(resolve).toBeGreaterThan(0);
    expect(sweep).toBeGreaterThan(resolve);
  });
});

describe("SN-3: con una base que no se deja cerrar, restaurar no toca nada", () => {
  it.each([
    ["la memoria", "memoryBusy"],
    ["los documentos", "knowledgeBusy"],
  ] as const)("%s ocupada: «busy», sin copias, sin marcador y sin sustituir", async (_n, flag) => {
    await seed();
    const before = new Map(store.files);
    close[flag] = true;
    await expect(restoreBackup(DEST)).rejects.toMatchObject({ name: "BackupError", code: "busy" });
    expect(store.files).toEqual(before);
    expect(close.calls).toContain(flag === "memoryBusy" ? "memoria:estricto" : "documentos:estricto");
  });

  it("los dos cierres van en modo estricto antes de copiar nada", async () => {
    await seed();
    await restoreBackup(DEST);
    expect(close.calls.slice(0, 2)).toEqual(["memoria:estricto", "documentos:estricto"]);
  });

  it("la vuelta atrás tampoco renombra debajo de una conexión viva", async () => {
    await seed();
    await restoreUntilDeath("nido-restore-k-");
    const before = new Map(store.files);
    close.knowledgeBusy = true;
    await expect(rollbackLastRestore(["knowledge"])).rejects.toMatchObject({ code: "busy" });
    expect(store.files).toEqual(before);
  });
});
