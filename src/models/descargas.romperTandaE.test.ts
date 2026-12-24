/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ram-monitor is a native module: stub it so suites that reach the models
// layer transitively (via ModelManager -> defaultModel -> ramBudget) don't
// pull react-native's Flow sources into vitest. Same pattern as
// installReliability.test.ts.
vi.mock("ram-monitor", () => ({
  getDeviceTotalRamBytes: () => 8 * 1024 ** 3,
  getMemoryInfo: () => ({ rssBytes: 0 }),
}));
import { createHash } from "crypto";

/**
 * TANDA E · descargas (auditoría adversaria 2026-12-21), contra un falso
 * de expo-file-system con inyección de fallos (el mismo arnés que
 * installReliability.test.ts):
 *
 * - F5-4 (BAJO): un ENOSPC a mitad de descarga BORRABA todo el staging:
 *   el parcial válido se tiraba y la reanudación empezaba de cero, al
 *   contrario que en el resto de fallos (corte de red, estancamiento),
 *   que conservan el parcial con su token. La cura: el parcial se
 *   conserva con su token de reanudación y el fallo sigue clasificado
 *   como disco lleno (insufficientStorage/resource).
 * - F5-6 (BAJO, confirmado en V-MIXTA): la puerta de almacenamiento
 *   corre ANTES de la descarga y no cobraba la instantánea `.next` que
 *   la reanudación crea dentro del intento: durante la reanudación
 *   conviven el parcial (creciendo) y su copia entera, hasta +398 MB
 *   con San Diego que la puerta nunca cobró; un teléfono que pasaba la
 *   puerta con el margen justo se quedaba sin disco a mitad. La cura:
 *   la puerta cobra la instantánea (reserva 2× el parcial al reanudar)
 *   y rechaza ANTES de empezar, conservando el parcial.
 */

// ---------- deterministic "server" content (GGUF header, como en installReliability) ----------
function ggufHeaderPrefix(): number[] {
  const bytes: number[] = [];
  const push = (...bs: number[]) => {
    bytes.push(...bs);
  };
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
  u64(1);
  u64(1);
  str("general.name");
  u32(8);
  str("modelo de prueba");
  str("token_embd.weight");
  u32(2);
  u64(4);
  u64(8);
  u32(0);
  u64(0);
  return bytes;
}
function serverBytes(size: number, seed: number): Uint8Array {
  const b = new Uint8Array(size);
  const header = ggufHeaderPrefix();
  b.set(header.slice(0, size));
  for (let i = Math.min(header.length, size); i < size; i++) b[i] = (i * 31 + seed) % 251;
  return b;
}
const shaOf = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

// ---------- controllable server + fault injection ----------
let serverSize = 0;
let serverSeed = 7;
type Behavior =
  | { kind: "ok" }
  | { kind: "stallAfter"; bytes: number }
  | { kind: "throw"; afterBytes: number; message: string };
let behavior: Behavior = { kind: "ok" };
let resumablesCreated = 0;

// ---------- in-memory filesystem ----------
const files = new Map<string, Uint8Array>();
let freeDiskBytes: number | null = 8 * 1024 ** 3;
const te = new TextEncoder();
const td = new TextDecoder();

class FakeResumable {
  private paused = false;
  private stallGate: (() => void) | null = null;
  private resumeData?: string;
  constructor(
    private url: string,
    private fileUri: string,
    private options: any,
    private cb: ((d: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => void) | undefined,
    resumeData?: string
  ) {
    this.resumeData = resumeData;
    resumablesCreated++;
  }
  async pauseAsync() {
    this.paused = true;
    this.resumeData = `resume-token:${this.fileUri}`;
    this.stallGate?.();
  }
  savable() {
    return {
      url: this.url,
      fileUri: this.fileUri,
      options: this.options ?? {},
      resumeData: this.resumeData,
    };
  }
  async resumeAsync(): Promise<{ uri: string; status: number } | undefined> {
    return this.run(true);
  }
  async downloadAsync(): Promise<{ uri: string; status: number } | undefined> {
    return this.run(false);
  }
  private async run(isResume: boolean): Promise<{ uri: string; status: number } | undefined> {
    const b = behavior;
    this.paused = false;
    const totalSize = serverSize;
    const content = serverBytes(totalSize, serverSeed);
    let written = 0;
    if (isResume && this.resumeData) {
      written = files.get(this.fileUri)?.length ?? 0;
    } else {
      files.set(this.fileUri, new Uint8Array(0));
    }
    const CHUNK = 256;
    const stallAt = b.kind === "stallAfter" ? b.bytes : Infinity;
    while (written < totalSize) {
      if (this.paused) return undefined;
      if (written >= stallAt) {
        await new Promise<void>((resolve) => {
          this.stallGate = () => resolve();
        });
        return undefined;
      }
      const step = Math.min(CHUNK, totalSize - written);
      const cur = files.get(this.fileUri) ?? new Uint8Array(0);
      const next = new Uint8Array(written + step);
      next.set(cur.subarray(0, Math.min(cur.length, written + step)));
      next.set(content.subarray(written, written + step), written);
      files.set(this.fileUri, next);
      written += step;
      this.cb?.({ totalBytesWritten: written, totalBytesExpectedToWrite: totalSize });
      if (b.kind === "throw" && written >= b.afterBytes) throw new Error(b.message);
      await new Promise((r) => setTimeout(r, 0));
    }
    return { uri: this.fileUri, status: isResume && this.resumeData ? 206 : 200 };
  }
}

vi.mock("expo-file-system/legacy", () => ({
  default: undefined,
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: vi.fn(async (path: string) => {
    const b = files.get(path);
    return b
      ? { exists: true, isDirectory: false, size: b.length }
      : { exists: false, isDirectory: false, size: 0 };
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
  writeAsStringAsync: vi.fn(async (path: string, content: string) => {
    files.set(path, te.encode(content));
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
  copyAsync: vi.fn(async ({ from, to }: { from: string; to: string }) => {
    const b = files.get(from);
    if (!b) throw new Error(`copy: not found ${from}`);
    files.set(to, b);
  }),
  makeDirectoryAsync: vi.fn(async () => {}),
  getFreeDiskStorageAsync: vi.fn(async () => {
    if (freeDiskBytes === null) throw new Error("unknown");
    return freeDiskBytes;
  }),
  readDirectoryAsync: vi.fn(async (dir: string) => {
    const prefix = dir.endsWith("/") ? dir : `${dir}/`;
    const names: string[] = [];
    for (const k of files.keys()) {
      if (k.startsWith(prefix)) {
        const rest = k.slice(prefix.length);
        if (rest && !rest.includes("/")) names.push(rest);
      }
    }
    return names;
  }),
  createDownloadResumable: (
    url: string,
    fileUri: string,
    options: any,
    cb: ((d: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => void) | undefined,
    resumeData?: string
  ) => new FakeResumable(url, fileUri, options, cb, resumeData),
}));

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

import {
  ModelManager,
  resetDownloadOwnershipForTests,
  stagingPathFor,
  resumeTokenPathFor,
} from "./ModelManager";
import { getInstallRecord } from "./installState";
import { DownloadFailure, downloadFailureUserMessage } from "./downloadErrors";
import { checkStorageForDownload, FREE_SPACE_MARGIN_BYTES, type StorageCheckInput } from "./storageBudget";
import type { CatalogModel } from "./manifest";
import * as FileSystem from "expo-file-system/legacy";

const DOC = "file:///docs/";
const finalPath = (id: string) => `${DOC}models/${id}.gguf`;

function makeAsset(id: string, size: number, seed = 7): CatalogModel {
  return {
    id,
    kind: "llm",
    label: id,
    filename: `models/${id}.gguf`,
    sizeBytes: size,
    sha256: shaOf(serverBytes(size, seed)),
    sourceUrl: "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/test.gguf",
    revision: "0123456789abcdef0123456789abcdef01234567",
    license: "test",
    description: "test",
    required: false,
  } as CatalogModel;
}

function newManager(catalog: CatalogModel[]) {
  return new ModelManager(catalog, { inactivityTimeoutMs: 150 });
}

async function expectDownloadFailure(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(DownloadFailure);
    return e as DownloadFailure;
  }
  throw new Error("expected download to fail, but it succeeded");
}

beforeEach(() => {
  files.clear();
  resumablesCreated = 0;
  behavior = { kind: "ok" };
  serverSeed = 7;
  freeDiskBytes = 8 * 1024 ** 3;
  resetDownloadOwnershipForTests();
});
afterEach(() => {
  resetDownloadOwnershipForTests();
});

describe("F5-4: ENOSPC a mitad de descarga conserva el parcial reanudable", () => {
  it("el parcial válido se conserva con su token y el mensaje es de disco lleno", async () => {
    const asset = makeAsset("e-enospc", 4096);
    serverSize = 4096;
    behavior = { kind: "throw", afterBytes: 1024, message: "ENOSPC: no space left on device" };
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("insufficientStorage");
    expect(f.kind).toBe("resource");
    expect(f.canResume).toBe(true);
    expect(downloadFailureUserMessage(f)).toMatch(/free up space/i);
    // El parcial NO se borra: quedan sus 1024 bytes y su token.
    expect(files.get(stagingPathFor(asset))?.length).toBe(1024);
    expect(files.has(resumeTokenPathFor(asset))).toBe(true);
    expect((await getInstallRecord(asset.id))?.status).toBe("paused");

    // Y la promesa es verdad: liberado el espacio, el reintento
    // reanuda desde el parcial y termina la instalación.
    behavior = { kind: "ok" };
    await mgr.downloadCatalogModel(asset);
    expect(shaOf(files.get(finalPath(asset.id))!)).toBe(asset.sha256);
    expect((await mgr.statusOf(asset)).present).toBe(true);
  });
});

describe("F5-6: la puerta cobra la instantánea .next de la reanudación", () => {
  const baseInput: StorageCheckInput = {
    usedBytes: 0,
    reservedBytes: 0,
    downloadBytes: 4096,
    alreadyDownloadedBytes: 1024,
    freeDiskBytes: null,
    budgetBytes: 50 * 1024 ** 3,
  };

  it("storageBudget: espacio para 1× pero no para la copia → rechazo de disco", () => {
    const stillNeeded = 4096 - 1024;
    const snapshot = 1024;
    const fitsOnce = checkStorageForDownload({
      ...baseInput,
      freeDiskBytes: stillNeeded + FREE_SPACE_MARGIN_BYTES + snapshot - 1,
    });
    expect(fitsOnce.ok).toBe(true); // sin cobrar la instantánea, pasaría
    const charged = checkStorageForDownload({
      ...baseInput,
      freeDiskBytes: stillNeeded + FREE_SPACE_MARGIN_BYTES + snapshot - 1,
      snapshotBytes: snapshot,
    });
    expect(charged.ok).toBe(false);
    if (!charged.ok) expect(charged.reason).toBe("disk");
    const fitsTwice = checkStorageForDownload({
      ...baseInput,
      freeDiskBytes: stillNeeded + FREE_SPACE_MARGIN_BYTES + snapshot,
      snapshotBytes: snapshot,
    });
    expect(fitsTwice.ok).toBe(true);
  });

  it("storageBudget: la instantánea también cuenta en la pata de presupuesto", () => {
    const tight = checkStorageForDownload({
      ...baseInput,
      budgetBytes: 1024 ** 3 + 4096 + 1024 - 1, // APP_RESERVE + descarga + instantánea − 1
      snapshotBytes: 1024,
    });
    expect(tight.ok).toBe(false);
    if (!tight.ok) expect(tight.reason).toBe("budget");
  });

  // DN-1 (auditoría 2026-12-23): cobrar la copia a la puerta dejaba una
  // descarga grande sin poder reanudarse con el disco justo (pedía libre
  // todo lo ya bajado otra vez). Ahora la instantánea solo se hace si cabe
  // también ella; si no, la reanudación entra sin ella (y con el recorte
  // nativo no hace falta ninguna copia: installReliability.test.ts, DN-1).
  it("DN-1: reanudar con espacio para 1× pero no 2× entra sin instantánea y termina; con 2×, la hace", async () => {
    const asset = makeAsset("e-snapshot", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([asset]);
    const f1 = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f1.code).toBe("stalled");
    expect(files.get(stagingPathFor(asset))?.length).toBe(1024);

    // Espacio libre: lo que falta por bajar (3072) + margen, pero no
    // la copia de la instantánea (1024 más).
    freeDiskBytes = FREE_SPACE_MARGIN_BYTES + 3072 + 1024 - 1;
    behavior = { kind: "ok" };
    const copy = vi.mocked(FileSystem.copyAsync);
    copy.mockClear();
    await mgr.downloadCatalogModel(asset);
    expect(shaOf(files.get(finalPath(asset.id))!)).toBe(asset.sha256);
    expect(copy).not.toHaveBeenCalled();

    // Con espacio para las dos copias, la instantánea se hace (D-03).
    const other = makeAsset("e-snapshot-2", 4096);
    const mgr2 = newManager([other]);
    freeDiskBytes = 8 * 1024 ** 3;
    behavior = { kind: "stallAfter", bytes: 1024 };
    await expectDownloadFailure(mgr2.downloadCatalogModel(other));
    freeDiskBytes = FREE_SPACE_MARGIN_BYTES + 3072 + 1024 + 4096;
    behavior = { kind: "ok" };
    await mgr2.downloadCatalogModel(other);
    expect(copy).toHaveBeenCalledTimes(1);
    expect(shaOf(files.get(finalPath(other.id))!)).toBe(other.sha256);
  });
});
