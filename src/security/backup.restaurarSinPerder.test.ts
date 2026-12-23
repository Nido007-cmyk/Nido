/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Restaurar nunca puede costar los datos actuales (auditoría de las dos
 * NIDO, 2026-12-21). Escudo permanente de M-01, M-02, M-04, N-01 y N-02.
 *
 * El escudo de M-01 es de CLASE: recorre todos los puntos de copia de
 * una restauración, llena el disco en cada uno y exige el mismo
 * invariante: tras el fallo y tras el arranque siguiente, los datos de
 * antes están en su sitio o su copia sigue guardada y se ofrece.
 */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  files: new Map<string, Uint8Array>(),
  freeDisk: null as number | null,
  diskFull: false,
  fillOn: null as string | null,
  moveFails: null as string | null,
  big: new Map<string, number>(),
}));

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
vi.mock("./databaseManager", () => ({
  getDatabase: async () => fakeDb,
  closeDatabase: async () => {},
}));
vi.mock("../rag/db", () => ({
  getDb: async () => fakeDb,
  closeDb: async () => {},
}));

import {
  MAX_BUNDLE_BYTES,
  checkRestoredDatabases,
  createBackup,
  createPortableBundle,
  isPortableBundle,
  restoreBackup,
  restoreBackupWithKey,
  rollbackLastRestore,
  validateBackup,
} from "./backup";

const OLD_MEM = pseudoRandom(3000, 1);
const OLD_KB = pseudoRandom(2500, 2);
const NOW_MEM = pseudoRandom(3100, 3);
const NOW_KB = pseudoRandom(2600, 4);
const get = (uri: string) => store.files.get(uri);

/** Un respaldo de ayer y unos datos de hoy distintos. */
async function seed(): Promise<void> {
  store.files.set(MEM, OLD_MEM);
  store.files.set(KB, OLD_KB);
  await createBackup(DEST);
  store.files.set(MEM, NOW_MEM);
  store.files.set(KB, NOW_KB);
}

beforeEach(() => {
  store.files.clear();
  store.big.clear();
  store.freeDisk = null;
  store.diskFull = false;
  store.fillOn = null;
  store.moveFails = null;
});

describe("M-01 · disco lleno a mitad de restaurar: los datos actuales no se pierden", () => {
  const POINTS = [
    // SN-4: las copias previas se escriben primero a su temporal.
    ["la copia previa de la memoria", "nido-restore-copy-m-"],
    ["el reemplazo de la memoria", "nido-restore-2"],
    ["la copia previa de los documentos", "nido-restore-copy-k-"],
    ["el reemplazo de los documentos", "nido-restore-k-"],
  ] as const;

  it.each(POINTS)("se llena en %s: todo vuelve, y el arranque no lo borra", async (_n, point) => {
    await seed();
    store.fillOn = point;
    await expect(restoreBackup(DEST)).rejects.toMatchObject({ name: "BackupError" });
    expect(store.diskFull, "el punto de fallo se alcanzó").toBe(true);
    // El disco sigue lleno en el arranque siguiente.
    await checkRestoredDatabases();
    expect(get(MEM)).toEqual(NOW_MEM);
    expect(get(KB)).toEqual(NOW_KB);
    expect(store.files.has(MARK)).toBe(false);
    // Ninguna copia a medias queda con nombre de red.
    for (const [name, data] of store.files) {
      if (name.includes(".pre-restore-")) expect(data.length, name).toBeGreaterThan(3);
    }
  });

  it("si ni renombrar se puede, la copia y el marcador se quedan y el arranque ofrece volver", async () => {
    await seed();
    store.fillOn = "nido-restore-copy-k-";
    store.moveFails = "nido_memory.db.pre-restore-";
    await expect(restoreBackup(DEST)).rejects.toMatchObject({ code: "rollbackPending" });
    expect(store.files.has(MARK)).toBe(true);
    expect(await checkRestoredDatabases()).toEqual({ state: "unhealthy", bases: ["memory"] });
    const copy = [...store.files.keys()].find((k) => k.includes("nido_memory.db.pre-restore-"));
    expect(get(copy!)).toEqual(NOW_MEM);
    // Y la vuelta atrás funciona con el disco TODAVÍA lleno.
    store.moveFails = null;
    await rollbackLastRestore(["memory"]);
    expect(get(MEM)).toEqual(NOW_MEM);
  });

  it("control: con sitio, restaura las dos bases", async () => {
    await seed();
    await expect(restoreBackup(DEST)).resolves.toEqual({ knowledgeIncluded: true });
    expect(get(MEM)).toEqual(OLD_MEM);
    expect(get(KB)).toEqual(OLD_KB);
  });
});

describe("M-02 · lo que se crea se puede restaurar", () => {
  it("una biblioteca de 300 MB crea un respaldo que pasa la puerta", async () => {
    await seed();
    const kb = DEST.replace(/\.db$/, ".knowledge.db");
    store.big.set(kb, 300 * 1024 * 1024);
    expect((await validateBackup(kb)).valid).toBe(true);
    await expect(restoreBackup(DEST)).resolves.toBeDefined();
  });

  it("lo que no cabría al restaurar se dice al crear, antes de copiar nada", async () => {
    store.files.set(MEM, NOW_MEM);
    store.files.set(KB, NOW_KB);
    store.big.set(KB, MAX_BUNDLE_BYTES);
    await expect(createBackup(DEST)).rejects.toMatchObject({ code: "invalid", detail: "tooLargeToCreate" });
    expect([...store.files.keys()].sort()).toEqual([KB, MEM].sort());
  });
});

describe("M-04 · un respaldo con los documentos dañados se rechaza sin tocar nada", () => {
  it("ninguna base viva cambia ni nace una copia previa", async () => {
    await seed();
    const kb = DEST.replace(/\.db$/, ".knowledge.db");
    const broken = OLD_KB.slice();
    broken[900] ^= 1;
    store.files.set(kb, broken);
    const before = new Map(store.files);
    await expect(restoreBackup(DEST)).rejects.toMatchObject({ code: "invalid", detail: "corrupt" });
    expect(store.files).toEqual(before);
  });
});

describe("N-01 · el respaldo portable se reconoce por su contenido, no por su nombre", () => {
  // Lo que entrega el selector de Android: UUID + última extensión.
  const PICKED = "/mock/cache/DocumentPicker/7f0e2c1a-9f0b-4c55-8d0e-0a1b2c3d4e5f.json";

  async function pick(): Promise<void> {
    await seed();
    const bundle = await createPortableBundle(DEST);
    store.files.set(PICKED, get(bundle)!);
  }

  it("la copia del selector valida y restaura las dos bases", async () => {
    await pick();
    expect((await validateBackup(PICKED)).valid).toBe(true);
    await restoreBackup(PICKED);
    expect(get(MEM)).toEqual(OLD_MEM);
    expect(get(KB)).toEqual(OLD_KB);
  });

  it("también al restaurar con la clave del respaldo", async () => {
    await pick();
    await expect(restoreBackupWithKey(PICKED, "ab".repeat(32))).resolves.toEqual({ knowledgeSkipped: false });
    expect(get(MEM)).toEqual(OLD_MEM);
  });

  it("control: una base suelta y un JSON cualquiera no se confunden con uno", async () => {
    store.files.set("/mock/x.db", OLD_MEM);
    store.files.set("/mock/y.json", enc("[1,2,3]"));
    store.files.set("/mock/z.db", enc("SQLite format 3\0" + "x".repeat(2000)));
    for (const u of ["/mock/x.db", "/mock/y.json", "/mock/z.db", "/mock/no-esta"]) {
      expect(await isPortableBundle(u), u).toBe(false);
    }
  });

  it("N-02: una base suelta sin sus documentos lo dice", async () => {
    await seed();
    store.files.delete(DEST.replace(/\.db$/, ".knowledge.db"));
    store.files.set("/mock/suelta.db", get(DEST)!);
    await expect(restoreBackup("/mock/suelta.db")).resolves.toEqual({ knowledgeIncluded: false });
    expect(get(KB)).toEqual(NOW_KB);
  });
});

/**
 * La huella de la clave salía vacía en todos los respaldos hasta la 0.1.156, y
 * al restaurar se exigía: ninguno se podía restaurar desde la pantalla (tablet
 * emulada, 2026-12-22). Las pruebas no lo veían porque simulaban un expo-crypto
 * con un «default» que el de verdad no tiene. Aquí no se simula.
 */
describe("la huella de la clave no impide restaurar", () => {
  const PICKED = "/mock/cache/DocumentPicker/0b1c2d3e-1111-4222-8333-444455556666.json";
  const OTHER_KEY = "cd".repeat(32);
  const print = (key: string) => createHash("sha256").update(key, "utf8").digest("hex");

  /** El respaldo portable, con la huella que se diga (undefined: sin ella). */
  async function pickedWith(fingerprint: unknown): Promise<void> {
    await seed();
    const bundle = JSON.parse(dec(get(await createPortableBundle(DEST))!)) as { manifest: Record<string, unknown> };
    if (fingerprint === undefined) delete bundle.manifest.dekFingerprint;
    else bundle.manifest.dekFingerprint = fingerprint;
    store.files.set(PICKED, enc(JSON.stringify(bundle)));
  }

  it("un respaldo nuevo lleva la huella de su clave", async () => {
    await seed();
    const manifest = JSON.parse(dec(get(`${DEST}.manifest.json`)!)) as { dekFingerprint: string };
    expect(manifest.dekFingerprint).toBe(print(DEK_HEX));
  });

  it.each([["vacía, como hasta la 0.1.156", null], ["sin ponerla", undefined]])("un respaldo con la huella %s se restaura", async (_n, fingerprint) => {
    await pickedWith(fingerprint);
    expect(await validateBackup(PICKED)).toMatchObject({ valid: true });
    await restoreBackup(PICKED);
    expect(get(MEM)).toEqual(OLD_MEM);
    expect(get(KB)).toEqual(OLD_KB);
    store.files.set(MEM, NOW_MEM);
    await expect(restoreBackupWithKey(PICKED, OTHER_KEY)).resolves.toEqual({ knowledgeSkipped: false });
    expect(get(MEM)).toEqual(OLD_MEM);
  });

  it("el de otro teléfono: con su clave entra, sin ella dice cuál hace falta, y con otra no toca nada", async () => {
    await pickedWith(print(OTHER_KEY));
    expect(await validateBackup(PICKED)).toMatchObject({ valid: false, reasonCode: "otherInstall" });
    await expect(restoreBackup(PICKED)).rejects.toMatchObject({ name: "BackupError" });
    await expect(restoreBackupWithKey(PICKED, "ef".repeat(32))).rejects.toMatchObject({ code: "wrongKey" });
    expect(get(MEM)).toEqual(NOW_MEM);
    expect(get(KB)).toEqual(NOW_KB);
    expect(await validateBackup(PICKED, OTHER_KEY)).toMatchObject({ valid: true });
    await expect(restoreBackupWithKey(PICKED, OTHER_KEY.toUpperCase())).resolves.toEqual({ knowledgeSkipped: false });
    expect(get(MEM)).toEqual(OLD_MEM);
    expect(get(KB)).toEqual(OLD_KB);
  });

  it("una huella que no es texto se rechaza", async () => {
    await pickedWith(7);
    expect(await validateBackup(PICKED)).toMatchObject({ valid: false, reasonCode: "manifestIncomplete" });
  });
});
