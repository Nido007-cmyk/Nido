/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Guardar el respaldo en una carpeta que elige la persona (tablet emulada con
 * Android, 2026-12-22): en la 0.1.155 y la 0.1.156 fallaba siempre. El fichero
 * se abría con open(), y en Android ese descriptor se cierra solo en cuanto pasa
 * el recolector de basura. Aquí, abrir así un documento falla a la segunda
 * escritura, como en la tablet.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({
  files: new Map<string, Uint8Array>(),
  appends: 0,
  /** Una carpeta que no sabe añadir: cada bloque pisa al anterior. */
  overwrites: false,
  /** Una carpeta que no dice el tamaño. */
  blind: false,
}));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  cacheDirectory: "file:///cache/",
  EncodingType: { UTF8: "utf8", Base64: "base64" },
  getInfoAsync: async (uri: string) => {
    const d = disk.files.get(uri);
    return d ? { exists: true, size: disk.blind && uri.startsWith("content://") ? 0 : d.length } : { exists: false };
  },
  readAsStringAsync: async (uri: string, o?: { encoding?: string; position?: number; length?: number }) => {
    const d = Buffer.from(disk.files.get(uri)!);
    const from = o?.position ?? 0;
    return d.subarray(from, o?.length === undefined ? d.length : from + o.length).toString(o?.encoding === "base64" ? "base64" : "utf8");
  },
  getFreeDiskStorageAsync: async () => 1e12,
}));

vi.mock("expo-file-system", () => ({
  FileMode: { ReadOnly: "r", ReadWrite: "rw", WriteOnly: "w", Append: "wa", Truncate: "wt" },
  File: class {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    create() {
      if (this.uri.startsWith("content://")) throw new Error("File.create function does not work with SAF content:// uris");
      disk.files.set(this.uri, new Uint8Array(0));
    }
    write(bytes: Uint8Array, options?: { append?: boolean }) {
      const cur = options?.append && !disk.overwrites ? disk.files.get(this.uri)! : new Uint8Array(0);
      const next = new Uint8Array(cur.length + bytes.length);
      next.set(cur);
      next.set(bytes, cur.length);
      disk.files.set(this.uri, next);
      disk.appends++;
    }
    open() {
      const uri = this.uri;
      let offset = 0;
      let writes = 0;
      return {
        get offset() { return offset; },
        set offset(v: number) { offset = v; },
        get size() { return disk.files.get(uri)!.length; },
        readBytes(length: number) {
          const out = disk.files.get(uri)!.slice(offset, offset + length);
          offset += out.length;
          return out;
        },
        writeBytes(bytes: Uint8Array) {
          if (uri.startsWith("content://") && ++writes > 1) throw new Error("write failed: EBADF (Bad file descriptor)");
          const cur = disk.files.get(uri)!.slice(0, offset);
          const next = new Uint8Array(cur.length + bytes.length);
          next.set(cur);
          next.set(bytes, cur.length);
          disk.files.set(uri, next);
          offset = next.length;
        },
        close() {},
      };
    }
  },
}));
vi.mock("expo-crypto", () => ({}));
vi.mock("./secureDatabase", () => ({}));
vi.mock("../rag/db", () => ({}));

import { writePortableBundle } from "./backup";

const DB = "file:///docs/nido-backup-x.db";
const CHOSEN = "content://com.android.externalstorage.documents/tree/primary%3ADocuments/document/primary%3ADocuments%2Fnido.json";
const noise = (n: number, seed: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + seed + (i >> 8)) & 255);

beforeEach(() => {
  disk.files.clear();
  disk.appends = 0;
  disk.overwrites = false;
  disk.blind = false;
  disk.files.set(DB, noise(2_500_000, 7));
  disk.files.set(`${DB}.manifest.json`, new TextEncoder().encode('{"app":"NIDO","nota":"mañana"}'));
  disk.files.set("file:///docs/nido-backup-x.knowledge.db", noise(400_000, 3));
  // Android crea el documento vacío antes de escribir (createFileAsync).
  disk.files.set(CHOSEN, new Uint8Array(0));
});

describe("el respaldo, en una carpeta elegida", () => {
  it("queda entero, y es el mismo que el de compartir", async () => {
    await writePortableBundle(DB, CHOSEN, false);
    await writePortableBundle(DB, "file:///cache/compartir.json", true);
    const saved = Buffer.from(disk.files.get(CHOSEN)!);
    expect(saved.equals(Buffer.from(disk.files.get("file:///cache/compartir.json")!))).toBe(true);
    const bundle = JSON.parse(saved.toString("utf8")) as { manifest: { nota: string }; db: string };
    expect(bundle.manifest.nota).toBe("mañana");
    expect(Buffer.from(bundle.db, "base64").equals(Buffer.from(disk.files.get(DB)!))).toBe(true);
    // De un mega en un mega: ni una apertura por trozo, ni todo en memoria.
    expect(disk.appends).toBeGreaterThan(2);
    expect(disk.appends).toBeLessThan(8);
  });

  it("si la carpeta no guarda todos los bloques, lo dice ahora y no al restaurar", async () => {
    disk.overwrites = true;
    await expect(writePortableBundle(DB, CHOSEN, false)).rejects.toThrow(/a medias/);
  });

  it("una carpeta que aún no sabe el tamaño no es un fallo", async () => {
    disk.blind = true;
    await expect(writePortableBundle(DB, CHOSEN, false)).resolves.toBeUndefined();
  });
});
