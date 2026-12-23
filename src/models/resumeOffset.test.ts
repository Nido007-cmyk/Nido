/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// resumeOffset.test.ts — frente B (0.1.141). Un doble de expo-file-system
// que se porta como el de verdad en Android (FileSystemLegacyModule.kt):
// al reanudar pide `Range: bytes=<resumeData>-` y ESCRIBE AÑADIENDO al
// final del fichero (FileOutputStream(file, append=true)), sea cual sea la
// respuesta; el progreso declara longitud de la respuesta + resumeData.
// Con él se prueban tres fallos que el doble antiguo no podía ver:
//  1. un token con un desplazamiento viejo (pausa → reanudar → la app
//     muere) empalmaba bytes repetidos;
//  2. un servidor que ignora el Range (200 con el fichero entero) hacía
//     bajar el modelo completo otra vez para fallar al final;
//  3. un staging ya completo se pedía con `bytes=<tamaño>-` (416) y se
//     borraba.
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("ram-monitor", () => ({
  getDeviceTotalRamBytes: () => 8 * 1024 ** 3,
  getMemoryInfo: () => ({ rssBytes: 0 }),
}));

import { createHash } from "crypto";

// ---------- GGUF-shaped server bytes (same builder as installReliability) ----------
function ggufHeaderPrefix(): Uint8Array {
  const bytes: number[] = [];
  const push = (...bs: number[]) => bytes.push(...bs);
  const u32 = (v: number) => {
    for (let i = 0; i < 4; i++) push((v >>> (8 * i)) & 0xff);
  };
  const u64 = (v: number) => {
    let x = BigInt(v);
    for (let i = 0; i < 8; i++) {
      push(Number(x & 0xffn));
      x >>= 8n;
    }
  };
  const str = (s: string) => {
    const e = new TextEncoder().encode(s);
    u64(e.length);
    push(...e);
  };
  push(0x47, 0x47, 0x55, 0x46); // "GGUF"
  u32(3);
  u64(1); // tensores
  u64(1); // metadatos
  str("general.name");
  u32(8); // STRING
  str("modelo de prueba");
  str("token_embd.weight");
  u32(2);
  u64(4);
  u64(8);
  u32(0);
  u64(0);
  return new Uint8Array(bytes);
}
function serverBytes(size: number, seed: number): Uint8Array {
  const b = new Uint8Array(size);
  const header = ggufHeaderPrefix();
  b.set(header.slice(0, size));
  for (let i = Math.min(header.length, size); i < size; i++) b[i] = (i * 31 + seed) % 251;
  return b;
}
const shaOf = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");


let serverSize = 0;
let serverIgnoresRange = false;
let bytesServed = 0;
const requests: Array<{ kind: "download" | "resume"; range: number | null }> = [];
const files = new Map<string, Uint8Array>();
const te = new TextEncoder();
const td = new TextDecoder();
let content: Uint8Array = new Uint8Array(0);

class ExpoLikeResumable {
  private cancelled = false;
  constructor(
    private url: string,
    private fileUri: string,
    private options: any,
    private cb: ((d: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => void) | undefined,
    private resumeData?: string,
  ) {}
  async pauseAsync() {
    this.cancelled = true;
    const len = files.get(this.fileUri)?.length ?? 0;
    this.resumeData = String(len);
    return { resumeData: this.resumeData };
  }
  savable() {
    return { url: this.url, fileUri: this.fileUri, options: this.options ?? {}, resumeData: this.resumeData };
  }
  resumeAsync() {
    return this.run(true);
  }
  downloadAsync() {
    return this.run(false);
  }
  private async run(isResume: boolean): Promise<{ uri: string; status: number } | undefined> {
    this.cancelled = false;
    const offset = isResume && this.resumeData ? Number(this.resumeData) : 0;
    requests.push({ kind: isResume ? "resume" : "download", range: isResume ? offset : null });
    const honored = isResume && !serverIgnoresRange && offset > 0;
    if (honored && offset >= serverSize) return { uri: this.fileUri, status: 416 };
    const body = honored ? content.subarray(offset) : content;
    const status = honored ? 206 : 200;
    // FileOutputStream(file, append = isResume)
    let file = isResume ? files.get(this.fileUri) ?? new Uint8Array(0) : new Uint8Array(0);
    files.set(this.fileUri, file);
    let read = 0;
    const CHUNK = 256;
    while (read < body.length) {
      if (this.cancelled) return undefined;
      const step = Math.min(CHUNK, body.length - read);
      const next = new Uint8Array(file.length + step);
      next.set(file);
      next.set(body.subarray(read, read + step), file.length);
      file = next;
      files.set(this.fileUri, file);
      read += step;
      bytesServed += step;
      this.cb?.({ totalBytesWritten: read + offset, totalBytesExpectedToWrite: body.length + offset });
      await new Promise((r) => setTimeout(r, 0));
    }
    return { uri: this.fileUri, status };
  }
}

vi.mock("expo-file-system/legacy", () => ({
  default: undefined,
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: vi.fn(async (path: string) => {
    const b = files.get(path);
    return b ? { exists: true, isDirectory: false, size: b.length } : { exists: false, isDirectory: false, size: 0 };
  }),
  readAsStringAsync: vi.fn(async (path: string, opts?: any) => {
    const b = files.get(path);
    if (!b) throw new Error(`not found: ${path}`);
    if (opts?.encoding === "base64") {
      const pos = opts.position ?? 0;
      const len = opts.length ?? b.length - pos;
      return Buffer.from(b.subarray(pos, pos + len)).toString("base64");
    }
    return td.decode(b);
  }),
  writeAsStringAsync: vi.fn(async (path: string, c: string) => {
    files.set(path, te.encode(c));
  }),
  deleteAsync: vi.fn(async (path: string) => {
    files.delete(path);
  }),
  moveAsync: vi.fn(async ({ from, to }: { from: string; to: string }) => {
    const b = files.get(from);
    if (!b) throw new Error(`move: not found ${from}`);
    files.delete(from);
    files.set(to, b);
  }),
  makeDirectoryAsync: vi.fn(async () => {}),
  getFreeDiskStorageAsync: vi.fn(async () => 8 * 1024 ** 3),
  readDirectoryAsync: vi.fn(async () => []),
  createDownloadResumable: (url: string, fileUri: string, options: any, cb: any, resumeData?: string) =>
    new ExpoLikeResumable(url, fileUri, options, cb, resumeData),
}));

// D-06 (auditoría 2026-12-19): el hash de verificación lee con la API
// NUEVA de expo-file-system (FileHandle, offset de 64 bits); la legada
// satura la posición en 2 GiB. Doble sobre el mismo almacén en memoria.
vi.mock("expo-file-system", () => ({
  FileMode: { ReadOnly: "r" },
  File: class {
    constructor(private uri: string) {}
    open() {
      const uri = this.uri;
      let offset = 0;
      const bytesOf = () => {
        const f = files.get(uri) as unknown;
        if (f instanceof Uint8Array) return f;
        return (f as { bytes: Uint8Array } | undefined)?.bytes;
      };
      return {
        get offset() {
          return offset;
        },
        set offset(v: number | null) {
          if (v !== null) offset = v;
        },
        get size() {
          return bytesOf()?.length ?? null;
        },
        readBytes: (len: number) => {
          const bytes = bytesOf();
          if (!bytes) throw new Error(`mock FS: no such file ${uri}`);
          const slice = bytes.subarray(offset, offset + len);
          offset += slice.length;
          return slice.slice();
        },
        close: () => {},
      };
    }
  },
}));


vi.mock("bundled-assets", () => ({ copyBundledAssetToFile: async () => 0 }));
vi.mock("../privacy/networkAudit", () => ({
  networkAudit: { log: () => {} },
  sanitizeEndpoint: (u: string) => u,
}));

import { ModelManager, stagingPathFor, resumeTokenPathFor, resetInstallReconcileForTests } from "./ModelManager";
import { getInstallRecord, recordInstall } from "./installState";
import { assetPath } from "./modelTrust";
import type { CatalogModel } from "./manifest";

const REV = "0123456789abcdef0123456789abcdef01234567";
const SOURCE_URL = "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/t09.gguf";
const PINNED_URL = `https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/${REV}/t09.gguf`;
const SIZE = 8192;

function makeAsset(id: string): CatalogModel {
  return {
    id,
    kind: "llm",
    label: id,
    filename: `models/${id}.gguf`,
    sizeBytes: SIZE,
    sha256: shaOf(serverBytes(SIZE, 7)),
    sourceUrl: SOURCE_URL,
    revision: REV,
    license: "test",
    description: "test",
    required: false,
  };
}

/** Estado que deja una pausa seguida de una reanudación que la app no terminó. */
async function seedPaused(asset: CatalogModel, stagedBytes: number, tokenOffset: number) {
  files.set(stagingPathFor(asset), content.slice(0, stagedBytes));
  await recordInstall(asset.id, { status: "paused", sizeBytes: SIZE, sha256: asset.sha256, bytesWritten: tokenOffset });
  files.set(
    resumeTokenPathFor(asset),
    te.encode(
      JSON.stringify({
        url: PINNED_URL,
        fileUri: stagingPathFor(asset),
        options: {},
        resumeData: String(tokenOffset),
        nidoBinding: { assetId: asset.id, sha256: asset.sha256, sizeBytes: SIZE, fetchUrl: PINNED_URL },
      }),
    ),
  );
}

beforeEach(() => {
  files.clear();
  requests.length = 0;
  serverSize = SIZE;
  serverIgnoresRange = false;
  bytesServed = 0;
  content = serverBytes(SIZE, 7);
  resetInstallReconcileForTests();
});

describe("reanudación con el doble fiel de expo (frente B, 0.1.141)", () => {
  it("token viejo (1024) con un staging que ya tiene 4096: reanuda desde el fichero y no empalma bytes repetidos", async () => {
    const asset = makeAsset("fb-stale-token");
    await seedPaused(asset, 4096, 1024);
    const mgr = new ModelManager([asset], { inactivityTimeoutMs: 500 });
    await mgr.downloadCatalogModel(asset);
    expect(requests).toEqual([{ kind: "resume", range: 4096 }]);
    expect(bytesServed).toBe(SIZE - 4096);
    expect(shaOf(files.get(assetPath(asset))!)).toBe(asset.sha256);
  });

  it("staging ya completo: se verifica e instala sin pedir nada al servidor", async () => {
    const asset = makeAsset("fb-complete");
    await seedPaused(asset, SIZE, 4096);
    const mgr = new ModelManager([asset], { inactivityTimeoutMs: 500 });
    await mgr.downloadCatalogModel(asset);
    expect(requests).toEqual([]);
    expect(shaOf(files.get(assetPath(asset))!)).toBe(asset.sha256);
    expect((await getInstallRecord(asset.id))?.status).toBe("installed");
  });

  it("staging más largo que el modelo: se descarta y se baja de cero", async () => {
    const asset = makeAsset("fb-too-long");
    await seedPaused(asset, SIZE, 4096);
    files.set(stagingPathFor(asset), new Uint8Array(SIZE + 10));
    const mgr = new ModelManager([asset], { inactivityTimeoutMs: 500 });
    await mgr.downloadCatalogModel(asset);
    expect(requests).toEqual([{ kind: "download", range: null }]);
    expect(shaOf(files.get(assetPath(asset))!)).toBe(asset.sha256);
  });

  it("servidor que ignora el Range: se corta en el primer progreso, se descarta el parcial y el reintento baja de cero", async () => {
    const asset = makeAsset("fb-range-ignored");
    await seedPaused(asset, 4096, 4096);
    serverIgnoresRange = true;
    const mgr = new ModelManager([asset], { inactivityTimeoutMs: 500 });
    let failure: any = null;
    try {
      await mgr.downloadCatalogModel(asset);
    } catch (e) {
      failure = e;
    }
    expect(failure?.code).toBe("interrupted");
    expect(failure?.canResume).toBe(false);
    // Se cortó enseguida: nada parecido a otro modelo entero.
    expect(bytesServed).toBeLessThan(1024);
    expect(files.has(stagingPathFor(asset))).toBe(false);
    expect(files.has(resumeTokenPathFor(asset))).toBe(false);
    // El reintento empieza de cero y termina bien.
    bytesServed = 0;
    await mgr.downloadCatalogModel(asset);
    expect(requests.at(-1)).toEqual({ kind: "download", range: null });
    expect(shaOf(files.get(assetPath(asset))!)).toBe(asset.sha256);
  });
});
