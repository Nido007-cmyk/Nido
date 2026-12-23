/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ram-monitor is a native module: stub it so suites that reach the models
// layer transitively (via ModelManager -> defaultModel -> ramBudget) don't
// pull react-native's Flow sources into vitest. Same pattern as
// src/inference/LlamaEngine.test.ts.
vi.mock("ram-monitor", () => ({
  getDeviceTotalRamBytes: () => 8 * 1024 ** 3,
  getMemoryInfo: () => ({ rssBytes: 0 }),
}));
import { createHash } from "crypto";

/**
 * installReliability.test.ts — Priority 2 failure-mode coverage.
 *
 * Simulates the real-world failures behind the on-device "stuck at 96%"
 * incident: interrupted transfers, app kill mid-download, stalls, hash
 * mismatch, truncation, HTTP errors, and disk-full — against an in-memory
 * fake of expo-file-system/legacy with fault injection on the download
 * resumable.
 *
 * What each test proves is stated in its name; the suite's contract is:
 * a partial/unverified file is NEVER treated as installed, integrity
 * (size + SHA-256) is enforced before promotion, and every failure is
 * classified honestly (transient / permanent / resource) with a
 * recoverable next step.
 */

// ---------- deterministic "server" content ----------
// M-37 (0.1.99): el contenido servido lleva una cabecera GGUF válida —
// la puerta de confianza ahora valida la estructura además del SHA, y
// en el mundo real los bytes de un modelo SÍ son un GGUF. La semilla
// sigue cambiando la huella (rellena tras la cabecera).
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
  | { kind: "ok"; status?: number; chunkDelayMs?: number } // C/F1: resume scenarios model a real 206 (Partial Content); default 200. chunkDelayMs: pausa entre trozos (red lenta pero sana, D-01)
  | { kind: "stall" }
  | { kind: "stallAfter"; bytes: number } // writes `bytes`, then stalls (pause keeps partial staging)
  | { kind: "throw"; afterBytes: number; message: string }
  | { kind: "throwNow"; message: string } // throws before a single byte lands (D-02: the honest zero case)
  | { kind: "refuseConnect"; message: string } // DN-6: la conexión no llega a abrirse; el nativo no toca el fichero (call.execute() lanza antes del FileOutputStream)
  | { kind: "throwSilent"; afterBytes: number; message: string } // bytes land WITHOUT any progress callback, then throws (N-5: no live token, savable() still empty)
  | { kind: "wrongBytes" }
  | { kind: "truncate"; atBytes: number }
  | { kind: "http"; status: number; errorBytes?: number }; // errorBytes: el nativo añade el cuerpo de error al fichero antes de resolver (D-03)
let behavior: Behavior = { kind: "ok" };
let behaviorFor: (fileUri: string) => Behavior = () => behavior;
let sizeFor: (fileUri: string) => number = () => serverSize;const callLog: Array<"downloadAsync" | "resumeAsync" | "pauseAsync" | "createResumable"> = [];
let resumablesCreated = 0;
// URLs handed to createDownloadResumable — proves which endpoint (pinned or
// mutable) the downloader actually fetches (C/F2).
const createdResumableUrls: string[] = [];
// resumeData handed to each created resumable — D-01: a retry must REBUILD
// its resumable from the persisted token at the staging file's real size,
// never reuse the previous attempt's instance from memory.
const createdResumableResumeData: Array<string | undefined> = [];

// C/F1: track every staging/token delete the downloader performs, so tests
// can prove a successful 206 resume never discards valid staging.
const hoisted = vi.hoisted(() => ({ deletedPaths: [] as string[], failPromoteMove: false, nativeTruncate: false, copies: 0 }));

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
    callLog.push("createResumable");
    createdResumableUrls.push(url);
    createdResumableResumeData.push(resumeData);
  }
  async pauseAsync() {
    callLog.push("pauseAsync");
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
    callLog.push("resumeAsync");
    return this.run(true);
  }
  async downloadAsync(): Promise<{ uri: string; status: number } | undefined> {
    callLog.push("downloadAsync");
    return this.run(false);
  }
  private async run(isResume: boolean): Promise<{ uri: string; status: number } | undefined> {
    // Behavior is read fresh on every run: since D-01 a retry builds a NEW
    // resumable from the persisted token (never reuses the previous
    // attempt's instance), and the test's fault injection can change
    // between attempts.
    const b = behaviorFor(this.fileUri);
    // resumeAsync re-arms a paused resumable — like the native implementation.
    this.paused = false;
    if (b.kind === "http") {
      // D-03: on a resolved error status the native layer has
      // already appended the error body to the target file.
      if (b.errorBytes) {
        const cur = files.get(this.fileUri) ?? new Uint8Array(0);
        const err = serverBytes(b.errorBytes, serverSeed + 999);
        const merged = new Uint8Array(cur.length + err.length);
        merged.set(cur);
        merged.set(err, cur.length);
        files.set(this.fileUri, merged);
      }
      return { uri: this.fileUri, status: b.status };
    }
    if (b.kind === "refuseConnect") throw new Error(b.message);
    if (b.kind === "throwNow") {
      // The connection dies before the first byte: the destination file
      // exists (native creates it) but holds nothing resumable.
      files.set(this.fileUri, new Uint8Array(0));
      throw new Error(b.message);
    }
    if (b.kind === "throwSilent") {
      // The native layer flushes buffered bytes to the destination file
      // but no progress callback ever fires (expo delivers them in
      // batches), and then the transfer throws: at the catch, the
      // staging holds bytes, no live token was written and savable()
      // still has no resumeData — the exact N-5 window.
      const content = serverBytes(sizeFor(this.fileUri), serverSeed);
      files.set(this.fileUri, content.subarray(0, b.afterBytes));
      throw new Error(b.message);
    }
    if (b.kind === "stall") {
      // Native downloadAsync creates the destination file before stalling;
      // it just never progresses. The partial (possibly empty) file is kept.
      files.set(this.fileUri, new Uint8Array(0));
      // Never progresses; resolves undefined only when pauseAsync fires
      // (the inactivity timer), mirroring the native pause path.
      await new Promise<void>((resolve) => {
        this.stallGate = () => resolve();
      });
      return undefined;
    }
    const totalSize = sizeFor(this.fileUri);
    const seed = b.kind === "wrongBytes" ? serverSeed + 1 : serverSeed;
    const content = serverBytes(totalSize, seed);
    let written = 0;
    if (isResume && this.resumeData) {
      written = files.get(this.fileUri)?.length ?? 0;
    } else {
      files.set(this.fileUri, new Uint8Array(0));
    }
    const CHUNK = 256;
    const limit = b.kind === "truncate" ? Math.min(b.atBytes, totalSize) : totalSize;
    const stallAt = b.kind === "stallAfter" ? b.bytes : Infinity;
    while (written < limit) {
      if (this.paused) return undefined;
      if (written >= stallAt) {
        // Reached the stall point: stop progressing and wait for pauseAsync,
        // like a connection that goes quiet mid-transfer.
        await new Promise<void>((resolve) => {
          this.stallGate = () => resolve();
        });
        return undefined;
      }
      const step = Math.min(CHUNK, limit - written);
      const cur = files.get(this.fileUri) ?? new Uint8Array(0);
      const next = new Uint8Array(written + step);
      next.set(cur.subarray(0, Math.min(cur.length, written + step)));
      next.set(content.subarray(written, written + step), written);
      files.set(this.fileUri, next);
      written += step;
      this.cb?.({ totalBytesWritten: written, totalBytesExpectedToWrite: totalSize });
      if (b.kind === "throw" && written >= b.afterBytes) throw new Error(b.message);
      await new Promise((r) => setTimeout(r, b.kind === "ok" ? b.chunkDelayMs ?? 0 : 0));
    }
    // C/F1: the fake models a real server — a resumed transfer the server
    // honors resolves with 206 (Partial Content), not 200. The status is
    // explicit per scenario; nothing here forces 200.
    return { uri: this.fileUri, status: b.kind === "ok" ? b.status ?? 200 : 200 };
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
    hoisted.deletedPaths.push(path);
    files.delete(path);
  }),
  moveAsync: vi.fn(async ({ from, to }: { from: string; to: string }) => {
    // D-13: fail the staging→destination promotion move once.
    if (hoisted.failPromoteMove && from.endsWith(".partial")) {
      hoisted.failPromoteMove = false;
      throw new Error("mock: promotion move failed");
    }
    const b = files.get(from);
    if (!b) throw new Error(`move: not found ${from}`);
    files.delete(from);
    files.set(to, b);
  }),
  copyAsync: vi.fn(async ({ from, to }: { from: string; to: string }) => {
    hoisted.copies++;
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
// DN-1: el recorte nativo (FileHashCore.truncateTo), sobre el mismo disco en memoria.
vi.mock("./fileTruncate", () => ({
  canTruncateFiles: async () => hoisted.nativeTruncate,
  truncateFileTo: async (uri: string, size: number) => {
    if (!hoisted.nativeTruncate) return null;
    const b = files.get(uri);
    if (!b || b.length < size) throw new Error("truncate: missing or shorter");
    files.set(uri, b.slice(0, size));
    return size;
  },
}));
vi.mock("../privacy/networkAudit", () => ({
  networkAudit: { log: () => {} },
  sanitizeEndpoint: (u: string) => u,
}));

import {
  ModelManager,
  measureUsedBytes,
  isLocalWriteFailure,
  resetDownloadOwnershipForTests,
  stagingPathFor,
  resumeTokenPathFor,
  resumeSnapshotPathFor,
  nativeCopyPartFor,
  resetInstallReconcileForTests,
  DownloadProgress,
} from "./ModelManager";
import { getInstallRecord, recordInstall } from "./installState";
import { DownloadFailure, downloadFailureUserMessage } from "./downloadErrors";
import { FREE_SPACE_MARGIN_BYTES } from "./storageBudget";
import type { CatalogModel } from "./manifest";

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
    // T-09 (M-34): la puerta exige un origen fijado en PINNED_SOURCE_REPOS;
    // el fixture usa un repo real fijado (el resto sigue siendo sintético).
    sourceUrl: "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/test.gguf",
    // C/F2: test assets are pinned by default so the downloader gate passes;
    // the unpinned-source test builds its asset without this field.
    // R1 (2026-09-28): the default URL must be a recognized source contract
    // (here: an hf-branch URL with a revision pin), since the pre-network
    // gate is fail-closed for unknown contracts.
    revision: "0123456789abcdef0123456789abcdef01234567",
    license: "test",
    description: "test",
    required: false,
  };
}

function newManager(catalog: CatalogModel[]) {
  // Short inactivity timeout keeps the stall test fast; production uses 60s.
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
  callLog.length = 0;
  resumablesCreated = 0;
  createdResumableUrls.length = 0;
  createdResumableResumeData.length = 0;
  hoisted.deletedPaths.length = 0;
  hoisted.failPromoteMove = false;
  hoisted.nativeTruncate = false;
  hoisted.copies = 0;
  behavior = { kind: "ok" };
  behaviorFor = () => behavior;
  sizeFor = () => serverSize;
  freeDiskBytes = 8 * 1024 ** 3;
  serverSeed = 7;
  resetInstallReconcileForTests();
});

describe("interrupted download", () => {
  it("D-02: transfer throwing mid-write → connectionLost/transient, canResume=true, staging KEPT; retry resumes and installs", async () => {
    const asset = makeAsset("dl-interrupt", 4096);
    serverSize = 4096;
    behavior = { kind: "throw", afterBytes: 1024, message: "socket hang up" };
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    // Before D-02 this was "interrupted" with the staging file deleted:
    // a dropped connection threw away everything already downloaded.
    expect(f.code).toBe("connectionLost");
    expect(f.kind).toBe("transient");
    expect(f.canResume).toBe(true);
    expect(f.bytesReceived).toBe(1024); // the staging file's real size
    expect(files.get(stagingPathFor(asset))?.length).toBe(1024);
    expect(files.has(finalPath("dl-interrupt"))).toBe(false);
    expect((await getInstallRecord(asset.id))?.status).toBe("paused");

    // The retry genuinely resumes from the kept 1024 bytes and
    // converges to exactly one verified artifact.
    callLog.length = 0;
    behavior = { kind: "ok" };
    await mgr.downloadCatalogModel(asset);
    expect(callLog).toContain("resumeAsync");
    expect(callLog).not.toContain("downloadAsync");
    expect(files.has(finalPath("dl-interrupt"))).toBe(true);
    expect(shaOf(files.get(finalPath("dl-interrupt"))!)).toBe(asset.sha256);
    expect((await getInstallRecord(asset.id))?.status).toBe("installed");
    const st = await mgr.statusOf(asset);
    expect(st.present).toBe(true);
    expect(st.checksumOk).toBe(true);
  });

  it("D-02: the connectionLost user message honestly says the progress is kept and the retry resumes", async () => {
    const asset = makeAsset("dl-interrupt-msg", 2048);
    serverSize = 2048;
    behavior = { kind: "throw", afterBytes: 512, message: "connection reset" };
    const mgr = newManager([asset]);
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("connectionLost");
    const msg = downloadFailureUserMessage(f);
    expect(msg).toMatch(/progress is kept/i);
    expect(msg).toMatch(/resumes where it stopped/i);
    expect(msg).not.toMatch(/starts from the beginning/i);
    expect(msg).not.toMatch(/discarded/i);
  });

  it("N-5: bytes in staging but NO token anywhere (drop before the first progress callback) → the promise degrades: interrupted, canResume=false, staging deleted", async () => {
    const asset = makeAsset("dl-n5-notoken", 4096);
    serverSize = 4096;
    behavior = { kind: "throwSilent", afterBytes: 1024, message: "socket hang up" };
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    // Before N-5 this was connectionLost with canResume=true: the
    // message promised a resume that no token could back (no live
    // token — no callback ever fired — and persistResumeToken found
    // savable() empty), so the retry restarted from zero anyway and
    // reconcile() discarded the paused-without-token as a dead attempt.
    expect(f.code).toBe("interrupted");
    expect(f.canResume).toBe(false);
    expect(files.has(stagingPathFor(asset))).toBe(false);
    expect(files.has(resumeTokenPathFor(asset))).toBe(false);
    expect((await getInstallRecord(asset.id))?.status).toBe("failed");
    const msg = downloadFailureUserMessage(f);
    expect(msg).toMatch(/starts from the beginning/i);
    expect(msg).not.toMatch(/progress is kept/i);
  });

  it("SP2-D02-N1: a LOCAL failure with a usable partial (write/permission) is not labelled a connection drop: interrupted, canResume=false, staging deleted", async () => {
    const asset = makeAsset("dl-d02n1-local", 4096);
    serverSize = 4096;
    behavior = { kind: "throw", afterBytes: 1024, message: "Unable to write file: permission denied" };
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    // Before SP2-D02-N1 the D-02 branch labelled ANY throw with a
    // usable partial as connectionLost/canResume=true — including
    // local causes the retry would hit again unchanged, while the
    // message blamed the connection.
    expect(f.code).toBe("interrupted");
    expect(f.canResume).toBe(false);
    expect(f.detail).toMatch(/local failure/i);
    expect(files.has(stagingPathFor(asset))).toBe(false);
    expect((await getInstallRecord(asset.id))?.status).toBe("failed");
  });

  // DN-6 (auditoría 2026-12-23): un socket que Android no deja abrir falla
  // con EPERM o EACCES en el texto. Es la red, no el disco: lo bajado se
  // conserva y el reintento reanuda.
  for (const message of [
    "socket failed: EPERM (Operation not permitted)",
    "failed to connect to huggingface.co/18.239.50.80 (port 443) from /:: (port 0) after 60000ms: connect failed: EACCES (Permission denied)",
    "connect failed: EPERM (Operation not permitted)",
  ]) {
    it(`DN-6: «${message.slice(0, 32)}…» mid-transfer is a dropped connection: partial kept, canResume=true`, async () => {
      const asset = makeAsset("dl-dn6-mid", 4096);
      serverSize = 4096;
      behavior = { kind: "throw", afterBytes: 1024, message };
      const mgr = newManager([asset]);
      const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
      expect(f.code).toBe("connectionLost");
      expect(f.canResume).toBe(true);
      expect(files.get(stagingPathFor(asset))?.length).toBe(1024);
      expect((await getInstallRecord(asset.id))?.status).toBe("paused");
    });

    it(`DN-6: «${message.slice(0, 32)}…» when a resume cannot connect keeps every byte already downloaded`, async () => {
      const asset = makeAsset("dl-dn6-resume", 4096);
      serverSize = 4096;
      behavior = { kind: "stallAfter", bytes: 2048 };
      const mgr = newManager([asset]);
      expect((await expectDownloadFailure(mgr.downloadCatalogModel(asset))).code).toBe("stalled");
      expect(files.get(stagingPathFor(asset))?.length).toBe(2048);

      behavior = { kind: "refuseConnect", message };
      const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
      expect(f.canResume).toBe(true);
      expect(files.get(stagingPathFor(asset))?.length).toBe(2048);

      // Con la red de vuelta, reanuda y queda instalado.
      callLog.length = 0;
      behavior = { kind: "ok", status: 206 };
      await mgr.downloadCatalogModel(asset);
      expect(callLog).toContain("resumeAsync");
      expect(shaOf(files.get(finalPath("dl-dn6-resume"))!)).toBe(asset.sha256);
    });
  }

  it("DN-6: the local classification itself still catches disk causes and not socket ones", () => {
    expect(isLocalWriteFailure("Unable to write file: permission denied")).toBe(true);
    expect(isLocalWriteFailure("open failed: EACCES (Permission denied)")).toBe(true);
    expect(isLocalWriteFailure("write failed: EROFS (Read-only file system)")).toBe(true);
    expect(isLocalWriteFailure("socket failed: EPERM (Operation not permitted)")).toBe(false);
    expect(isLocalWriteFailure("connect failed: EACCES (Permission denied)")).toBe(false);
    expect(isLocalWriteFailure("sendto failed: EPERM (Operation not permitted)")).toBe(false);
  });

  it("D-02: a throw before any byte lands keeps the honest old path: interrupted, canResume=false, staging deleted", async () => {
    const asset = makeAsset("dl-interrupt-zero", 4096);
    serverSize = 4096;
    behavior = { kind: "throwNow", message: "network unreachable" };
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("interrupted");
    expect(f.kind).toBe("transient");
    expect(f.canResume).toBe(false);
    expect(files.has(stagingPathFor(asset))).toBe(false);
    expect(files.has(finalPath("dl-interrupt-zero"))).toBe(false);
    expect((await getInstallRecord(asset.id))?.status).toBe("failed");
    const msg = downloadFailureUserMessage(f);
    expect(msg).toMatch(/starts from the beginning/i);
    expect(msg).not.toMatch(/resume/i);
  });
});

describe("storage reservation of a paused download (SP2-D02-N2, reconciliada con D-04)", () => {
  it("a paused resumable download KEEPS its reservation: a second download that would overrun the disk is refused until the paused one is discarded", async () => {
    // Dirimación de la casa sobre la auditoría combinada: manda la
    // invariante de D-04. La primera redacción de SP2-D02-N2 soltaba
    // la reserva al pausar; eso dejaba que una descarga nueva
    // ocupara el disco que la pausada necesita para terminar.
    // Catalog sizes are what the reservation counts; the transfer
    // itself stays tiny (the fake server serves serverSize bytes), so
    // the fixture overrides sizeBytes on otherwise-real assets.
    const assetA = { ...makeAsset("dl-res-a", 4096), sizeBytes: 48 * 1024 ** 3 };
    const assetB = { ...makeAsset("dl-res-b", 4096), sizeBytes: 5 * 1024 ** 3 };
    serverSize = 4096;
    freeDiskBytes = 49 * 1024 ** 3;
    behaviorFor = (uri) =>
      uri.includes("dl-res-a")
        ? { kind: "throw", afterBytes: 1024, message: "socket hang up" }
        : { kind: "throwNow", message: "network unreachable" };
    const mgr = newManager([assetA, assetB]);

    const fA = await expectDownloadFailure(mgr.downloadCatalogModel(assetA));
    expect(fA.code).toBe("connectionLost");
    expect((await getInstallRecord(assetA.id))?.status).toBe("paused");

    // With the reservation held, B's pre-flight projects
    // 1 GiB (reserve) + 48 GiB (A's claim) + 5 GiB (B) > 50 GiB budget
    // and refuses B as insufficientStorage without any network: the
    // paused download's remaining claim is real, not a ghost.
    const fB = await expectDownloadFailure(mgr.downloadCatalogModel(assetB));
    expect(fB.code).toBe("insufficientStorage");

    // The reservation is released when the paused download is
    // discarded (or cancelled), not when it pauses: after discarding
    // A's partial, B is admitted and fails honestly at the transfer.
    await mgr.deletePartialDownload(assetA);
    const fB2 = await expectDownloadFailure(mgr.downloadCatalogModel(assetB));
    expect(fB2.code).toBe("interrupted");
    expect(fB2.code).not.toBe("insufficientStorage");
  });
});

describe("stalled download (inactivity timeout)", () => {
  it("stall after partial bytes → stalled/transient, canResume=true; staging kept; resume token persisted", async () => {
    const asset = makeAsset("dl-stall", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("stalled");
    expect(f.kind).toBe("transient");
    expect(f.canResume).toBe(true);
    expect(f.bytesReceived).toBe(1024); // honest byte accounting, not 0
    // Partial staging bytes are kept, nothing promoted, resume token on disk.
    const staged = files.get(stagingPathFor(asset));
    expect(staged?.length).toBe(1024);
    expect(files.has(finalPath("dl-stall"))).toBe(false);
    const tokenRaw = td.decode(files.get(resumeTokenPathFor(asset))!);
    const token = JSON.parse(tokenRaw);
    expect(typeof token.resumeData).toBe("string");
    expect(token.resumeData.length).toBeGreaterThan(0);
    expect((await getInstallRecord(asset.id))?.status).toBe("paused");

    // Same-process retry rebuilds the resumable from the persisted token
    // with its OWN progress callback (D-01: the in-memory resumable is
    // never reused across attempts) and genuinely continues from the
    // 1024 staged bytes (resumeAsync, no downloadAsync).
    callLog.length = 0;
    behavior = { kind: "ok" };
    await mgr.downloadCatalogModel(asset);
    expect(callLog).toContain("resumeAsync");
    expect(callLog).not.toContain("downloadAsync");
    expect(shaOf(files.get(finalPath("dl-stall"))!)).toBe(asset.sha256);
    expect((await getInstallRecord(asset.id))?.status).toBe("installed");
    expect(files.has(resumeTokenPathFor(asset))).toBe(false); // token cleaned up
  });

  it("D-01: a retry whose progress keeps flowing is NOT re-paused by the inactivity timer", async () => {
    const asset = makeAsset("dl-stall-retry-slow", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([asset]); // inactivity timeout: 150 ms
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("stalled");
    expect(files.get(stagingPathFor(asset))?.length).toBe(1024);

    // Retry over a slow but healthy network: the 12 remaining chunks
    // land ~40 ms apart — every gap is far below the 150 ms inactivity
    // timeout, yet the whole transfer takes ~480 ms, over three times
    // the timeout. With the D-01 defect, the retry reused the FIRST
    // attempt's resumable (and with it the first attempt's progress
    // callback), so this attempt's inactivity timer was never re-armed
    // by the flowing progress and the retry was re-paused at 150 ms no
    // matter how well the bytes were moving.
    callLog.length = 0;
    createdResumableResumeData.length = 0;
    behavior = { kind: "ok", chunkDelayMs: 40 };
    const progress: number[] = [];
    await mgr.downloadCatalogModel(asset, (p) => progress.push(p.totalBytesWritten));
    expect(callLog).toContain("resumeAsync");
    expect(callLog).not.toContain("downloadAsync");
    // The retry's resumable was rebuilt from the persisted token at the
    // staging file's real size (1024), not reused from memory.
    expect(createdResumableResumeData).toEqual(["1024"]);
    // Progress flowed to THIS attempt's callback, all the way to the end.
    expect(progress.length).toBeGreaterThan(0);
    expect(progress[progress.length - 1]).toBe(4096);
    expect(shaOf(files.get(finalPath("dl-stall-retry-slow"))!)).toBe(asset.sha256);
    expect((await getInstallRecord(asset.id))?.status).toBe("installed");
  });

  it("app killed while paused → restart restores the token and genuinely resumes", async () => {
    const asset = makeAsset("dl-stall-restart", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([asset]);
    await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect((await getInstallRecord(asset.id))?.status).toBe("paused");

    // "Process death": a brand-new ModelManager, empty in-memory state,
    // reconcile runs again — paused + staging + token must be KEPT.
    resetInstallReconcileForTests();
    const mgr2 = newManager([asset]);
    const st = await mgr2.statusOf(asset); // triggers reconcile
    expect(st.present).toBe(false);
    expect(files.get(stagingPathFor(asset))?.length).toBe(1024);
    expect(files.has(resumeTokenPathFor(asset))).toBe(true);

    // Next attempt rebuilds the resumable from the token and continues
    // the byte range (resumeAsync, not downloadAsync).
    callLog.length = 0;
    behavior = { kind: "ok" };
    await mgr2.downloadCatalogModel(asset);
    expect(callLog).toContain("resumeAsync");
    expect(callLog).not.toContain("downloadAsync");
    expect(shaOf(files.get(finalPath("dl-stall-restart"))!)).toBe(asset.sha256);
  });

  it("corrupt resume token → honest restart from zero, never a fake resume", async () => {
    const asset = makeAsset("dl-stall-badtoken", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([asset]);
    await expectDownloadFailure(mgr.downloadCatalogModel(asset));

    // Corrupt the token on disk, then "restart".
    files.set(resumeTokenPathFor(asset), te.encode("not-json{{{"));
    resetInstallReconcileForTests();
    const mgr2 = newManager([asset]);
    callLog.length = 0;
    behavior = { kind: "ok" };
    await mgr2.downloadCatalogModel(asset);
    expect(callLog).toContain("downloadAsync");
    expect(callLog).not.toContain("resumeAsync");
    expect(shaOf(files.get(finalPath("dl-stall-badtoken"))!)).toBe(asset.sha256);
  });
});

describe("HTTP 206 resume semantics (C/F1)", () => {
  it("resume + HTTP 206 → continues to completion: staging kept, size+SHA-256 verified, promoted", async () => {
    const asset = makeAsset("dl-resume-206", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("stalled");
    expect(f.canResume).toBe(true);

    // The server honors the byte-range resume: native resumeAsync resolves
    // with 206 (Partial Content) — modeled explicitly here, never forced
    // to 200. This is the C/F1 scenario: a 206 must be treated as success.
    callLog.length = 0;
    behavior = { kind: "ok", status: 206 };
    await mgr.downloadCatalogModel(asset);
    expect(callLog).toContain("resumeAsync");
    expect(callLog).not.toContain("downloadAsync");
    expect(shaOf(files.get(finalPath("dl-resume-206"))!)).toBe(asset.sha256);
    expect((await getInstallRecord(asset.id))?.status).toBe("installed");
  });

  it("valid staging is never deleted on a successful 206 resume", async () => {
    const asset = makeAsset("dl-206-nodiscard", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([asset]);
    await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(files.get(stagingPathFor(asset))?.length).toBe(1024);

    // Watch every delete from here on: a successful 206 must never discard
    // the staging file — only the atomic promote (moveAsync) takes it away.
    hoisted.deletedPaths.length = 0;
    const staged = stagingPathFor(asset);
    callLog.length = 0;
    behavior = { kind: "ok", status: 206 };
    await mgr.downloadCatalogModel(asset);
    expect(hoisted.deletedPaths).not.toContain(staged);
    // D-01: the retry DOES create a resumable — the rebuild from the
    // persisted token — but it resumes (resumeAsync) and never restarts
    // the transfer from zero (no downloadAsync).
    expect(callLog).toContain("createResumable");
    expect(callLog).toContain("resumeAsync");
    expect(callLog).not.toContain("downloadAsync");
    expect(shaOf(files.get(finalPath("dl-206-nodiscard"))!)).toBe(asset.sha256);
  });

  it("resume + genuine 4xx/5xx → honest failure: correct code and kind; the good partial survives (D-03)", async () => {
    const asset = makeAsset("dl-resume-503", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([asset]);
    await expectDownloadFailure(mgr.downloadCatalogModel(asset));

    // The server refuses the resume: 503 is a genuine transient
    // failure, not a successful partial response — the failure
    // keeps its honest code and kind. What D-03 changed is the
    // staging's fate: this test used to assert the staging was
    // DELETED here (defecto asentado en prueba — that deletion
    // was the D-03 defect: a resolved error status had already
    // appended its error body to the staging, and the branch
    // threw the good 1024 bytes away with it). Now the partial
    // is restored from its pre-resume snapshot and kept as a
    // resumable pause.
    callLog.length = 0;
    behavior = { kind: "http", status: 503 };
    const f503 = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(callLog).toContain("resumeAsync");
    expect(f503.code).toBe("httpError");
    expect(f503.kind).toBe("transient");
    expect(f503.httpStatus).toBe(503);
    expect(f503.canResume).toBe(true);
    expect(files.get(stagingPathFor(asset))?.length).toBe(1024);
    expect(files.has(finalPath("dl-resume-503"))).toBe(false);
    expect((await getInstallRecord(asset.id))?.status).toBe("paused");

    // 404 on resume → permanent, never mislabeled transient.
    const asset404 = makeAsset("dl-resume-404", 1024);
    serverSize = 1024;
    behavior = { kind: "http", status: 404 };
    const mgr2 = newManager([asset404]);
    const f404 = await expectDownloadFailure(mgr2.downloadCatalogModel(asset404));
    expect(f404.code).toBe("notFound");
    expect(f404.kind).toBe("permanent");
    expect(f404.canResume).toBe(false);
  });
});

describe("revision pinning (C/F2)", () => {
  it("asset without a pinned revision → unpinnedSource/permanent; no network attempted", async () => {
    const asset = makeAsset("dl-unpinned", 1024);
    asset.revision = undefined; // the C/F2 violation: mutable URL must not be fetched
    // R1 (2026-09-28): the unpinnedSource code is reserved for mutable
    // BRANCH-POINTER contracts. The test asset must therefore use a
    // branch-pointer URL (not example.com, which is an unknown contract).
    asset.sourceUrl =
      "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf";
    serverSize = 1024;
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("unpinnedSource");
    expect(f.kind).toBe("permanent");
    expect(f.canResume).toBe(false);
    expect(resumablesCreated).toBe(0); // refused BEFORE any network I/O
    expect(callLog).not.toContain("createResumable");
    const rec = await getInstallRecord(asset.id);
    expect(rec?.status).toBe("failed");
    expect(rec?.failureCode).toBe("unpinnedSource");
    const msg = downloadFailureUserMessage(f);
    expect(msg).toMatch(/pinned/);
    expect(msg).toMatch(/no network request was made/i);
  });

  it("unrecognized source contract → unknownSourceContract/permanent; no network attempted (fail closed)", async () => {
    const asset = makeAsset("dl-unknown-contract", 1024);
    asset.revision = undefined;
    asset.sourceUrl = "https://example.com/models/x.gguf"; // not a known immutable-source contract
    serverSize = 1024;
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("unknownSourceContract");
    expect(f.kind).toBe("permanent");
    expect(f.canResume).toBe(false);
    expect(resumablesCreated).toBe(0); // refused BEFORE any network I/O
    expect(callLog).not.toContain("createResumable");
    const rec = await getInstallRecord(asset.id);
    expect(rec?.status).toBe("failed");
    expect(rec?.failureCode).toBe("unknownSourceContract");
    const msg = downloadFailureUserMessage(f);
    expect(msg).toMatch(/recognized safe source/);
    expect(msg).toMatch(/no network request was made/i);
  });

  it("GitHub release-asset URL without revision passes the pre-network gate (R1): download reaches the network", async () => {
    // R1: wiki-vital5's contract — a published release asset needs no
    // revision: its integrity rests on the catalog's signed sha256,
    // verified after download (a release asset is replaceable by whoever
    // controls the account; the hash pin is the control — T-09/F-09).
    // T-09 (M-34): the fixture uses NIDO's own repo, the pinned origin
    // for release assets. The gate must NOT throw pre-network; the
    // failure below is the mocked HTTP 404, proving the downloader was
    // genuinely reached.
    const asset = makeAsset("dl-release-asset", 1024);
    asset.revision = undefined;
    asset.sourceUrl =
      "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-pack-v1/wiki-vital5.sqlite";
    serverSize = 1024;
    behavior = { kind: "http", status: 404 };
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("notFound"); // gate passed — the mocked server answered
    expect(f.kind).toBe("permanent");
    expect(callLog).toContain("createResumable"); // network WAS attempted
    expect(createdResumableUrls).toHaveLength(1);
    expect(createdResumableUrls[0]).toBe(asset.sourceUrl); // fetched as-is: no mutable pointer to pin
  });

  it("pinned asset reaches the downloader with the immutable revision URL, never /resolve/main/", async () => {
    const asset = makeAsset("dl-pinned-url", 1024);
    asset.revision = "feedface".repeat(5); // 40-hex commit SHA
    asset.sourceUrl =
      "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf";
    serverSize = 1024;
    const mgr = newManager([asset]);
    await mgr.downloadCatalogModel(asset);
    expect(createdResumableUrls).toHaveLength(1);
    expect(createdResumableUrls[0]).toBe(
      "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/feedfacefeedfacefeedfacefeedfacefeedface/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf"
    );
    expect(createdResumableUrls[0]).not.toContain("/resolve/main/");
  });
});

describe("app terminated mid-download (restart honesty)", () => {
  it("crash during transfer → reconcile discards staging, marks failed; next attempt restarts from zero", async () => {
    const asset = makeAsset("dl-crash", 4096);
    serverSize = 4096;
    const staging = stagingPathFor(asset);
    // Simulate the crash: journal left "downloading", staging bytes on disk.
    files.set(staging, serverBytes(1024, serverSeed));
    await recordInstall(asset.id, {
      status: "downloading",
      sizeBytes: asset.sizeBytes,
      sha256: asset.sha256,
      bytesWritten: 1024,
    });

    const mgr = newManager([asset]);
    const st = await mgr.statusOf(asset); // triggers reconcile
    expect(st.present).toBe(false);
    expect(files.has(staging)).toBe(false);
    const rec = await getInstallRecord(asset.id);
    expect(rec?.status).toBe("failed");
    expect(rec?.failureCode).toBe("interrupted");

    // Next attempt honestly restarts from zero (downloadAsync, fresh file).
    callLog.length = 0;
    behavior = { kind: "ok" };
    await mgr.downloadCatalogModel(asset);
    expect(callLog).toContain("downloadAsync");
    expect(callLog).not.toContain("resumeAsync");
    expect(shaOf(files.get(finalPath("dl-crash"))!)).toBe(asset.sha256);
  });

  it("auditoría 0.1.146 (C-03): el token se escribe DURANTE la transferencia, no solo al pausar", async () => {
    const asset = makeAsset("dl-live-token", 4096);
    serverSize = 4096;
    behavior = { kind: "ok" };
    const fs = await import("expo-file-system/legacy");
    const write = fs.writeAsStringAsync as unknown as { mock: { calls: unknown[][] } };
    const before = write.mock.calls.length;
    await newManager([asset]).downloadCatalogModel(asset);
    const tokenWrites = write.mock.calls.slice(before).filter((c) => c[0] === resumeTokenPathFor(asset));
    expect(tokenWrites.length).toBeGreaterThanOrEqual(1);
    const token = JSON.parse(String(tokenWrites[0][1]));
    expect(token.fileUri).toBe(stagingPathFor(asset));
    expect(token.nidoBinding).toMatchObject({ assetId: asset.id, sha256: asset.sha256, sizeBytes: asset.sizeBytes });
    expect(Number(token.resumeData)).toBeGreaterThan(0);
  });

  it("auditoría 0.1.146 (C-03): matada a mitad con token vivo → se conserva como pausada y reanuda", async () => {
    const asset = makeAsset("dl-crash-live", 4096);
    serverSize = 4096;
    const staging = stagingPathFor(asset);
    files.set(staging, serverBytes(1024, serverSeed));
    files.set(
      resumeTokenPathFor(asset),
      te.encode(JSON.stringify({ fileUri: staging, resumeData: "768" })),
    );
    await recordInstall(asset.id, { status: "downloading", sizeBytes: asset.sizeBytes, sha256: asset.sha256, bytesWritten: 768 });

    resetInstallReconcileForTests();
    const mgr = newManager([asset]);
    const st = await mgr.statusOf(asset); // reconcile
    expect(st.present).toBe(false);
    expect(files.get(staging)?.length).toBe(1024);
    const rec = await getInstallRecord(asset.id);
    expect(rec?.status).toBe("paused");
    expect(rec?.bytesWritten).toBe(1024);

    callLog.length = 0;
    behavior = { kind: "ok" };
    await mgr.downloadCatalogModel(asset);
    expect(callLog).toContain("resumeAsync");
    expect(callLog).not.toContain("downloadAsync");
    expect(shaOf(files.get(finalPath("dl-crash-live"))!)).toBe(asset.sha256);
  });

  it("auditoría 0.1.146 (C-03): el token vivo que escribe la descarga real sirve para reanudar tras matarla", async () => {
    const asset = makeAsset("dl-crash-real", 4096);
    serverSize = 4096;
    behavior = { kind: "throw", afterBytes: 1024, message: "proceso muerto" };
    await expectDownloadFailure(newManager([asset]).downloadCatalogModel(asset));
    const token = files.get(resumeTokenPathFor(asset));
    expect(token, "el token vivo quedó en disco").toBeDefined();
    expect(JSON.parse(td.decode(token!)).nidoBinding?.assetId).toBe(asset.id);
    // Lo que deja un proceso muerto: diario en «downloading», staging y token.
    files.set(stagingPathFor(asset), serverBytes(1024, serverSeed));
    await recordInstall(asset.id, { status: "downloading", sizeBytes: asset.sizeBytes, sha256: asset.sha256 });
    resetInstallReconcileForTests();
    const mgr = newManager([asset]);
    await mgr.statusOf(asset);
    expect((await getInstallRecord(asset.id))?.status).toBe("paused");
    callLog.length = 0;
    behavior = { kind: "ok" };
    await mgr.downloadCatalogModel(asset);
    expect(callLog).toContain("resumeAsync");
    expect(shaOf(files.get(finalPath("dl-crash-real"))!)).toBe(asset.sha256);
  });

  it("auditoría 0.1.146 (C-03): staging más grande que el modelo con token → no se conserva", async () => {
    const asset = makeAsset("dl-crash-big", 1024);
    serverSize = 1024;
    const staging = stagingPathFor(asset);
    files.set(staging, serverBytes(2048, serverSeed));
    files.set(resumeTokenPathFor(asset), te.encode(JSON.stringify({ fileUri: staging, resumeData: "2048" })));
    await recordInstall(asset.id, { status: "downloading", sizeBytes: asset.sizeBytes, sha256: asset.sha256 });
    resetInstallReconcileForTests();
    await newManager([asset]).statusOf(asset);
    expect(files.has(staging)).toBe(false);
    expect((await getInstallRecord(asset.id))?.status).toBe("failed");
  });

  it("crash after atomic promote but before journal write → final re-verified, never blindly trusted", async () => {
    const asset = makeAsset("dl-crash-promote", 2048);
    serverSize = 2048;
    // Move succeeded, journal write didn't: final has the right bytes.
    files.set(finalPath("dl-crash-promote"), serverBytes(2048, serverSeed));
    await recordInstall(asset.id, { status: "verifying", sizeBytes: asset.sizeBytes, sha256: asset.sha256 });

    const mgr = newManager([asset]);
    const st = await mgr.statusOf(asset);
    expect(st.present).toBe(true);
    expect(st.checksumOk).toBe(true);
    expect((await getInstallRecord(asset.id))?.status).toBe("installed");
  });

  it("crash leaving a corrupt same-size file at final path → detected, not trusted; statusOf deletes it and a fresh download installs clean", async () => {
    const asset = makeAsset("dl-crash-corrupt", 2048);
    serverSize = 2048;
    // Torn/corrupt file with the "right" size at the final path.
    files.set(finalPath("dl-crash-corrupt"), serverBytes(2048, serverSeed + 1));
    await recordInstall(asset.id, { status: "verifying", sizeBytes: asset.sizeBytes, sha256: asset.sha256 });

    const mgr = newManager([asset]);
    const st = await mgr.statusOf(asset);
    expect(st.present).toBe(false);
    expect(st.checksumOk).toBe(false);
    // Forma 0.1.98 (restaurada en la reversa de la carga de la
    // 0.1.102): el veredicto deleteFile se ejecuta en la propia
    // consulta — los bytes corruptos no quedan en la ruta final.
    // (La forma intermedia de T-09/F-10 los dejaba en disco.)
    expect(files.has(finalPath("dl-crash-corrupt"))).toBe(false);
    // Una descarga nueva instala limpio sobre la ruta ya libre.
    await mgr.downloadCatalogModel(asset);
    expect(shaOf(files.get(finalPath("dl-crash-corrupt"))!)).toBe(asset.sha256);
    expect((await mgr.statusOf(asset)).present).toBe(true);
  });
});

describe("integrity enforcement", () => {
  it("SHA-256 mismatch (right size, wrong bytes) → checksumMismatch/permanent; never promoted", async () => {
    const asset = makeAsset("dl-badhash", 4096);
    serverSize = 4096;
    behavior = { kind: "wrongBytes" };
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("checksumMismatch");
    expect(f.kind).toBe("permanent");
    expect(f.canResume).toBe(false);
    expect(files.has(stagingPathFor(asset))).toBe(false);
    expect(files.has(finalPath("dl-badhash"))).toBe(false);
  });

  it("truncated file (HTTP 200, fewer bytes) → sizeMismatch/permanent; deleted", async () => {
    const asset = makeAsset("dl-trunc", 4096);
    serverSize = 4096;
    behavior = { kind: "truncate", atBytes: 1000 };
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("sizeMismatch");
    expect(f.kind).toBe("permanent");
    expect(files.has(stagingPathFor(asset))).toBe(false);
    expect(files.has(finalPath("dl-trunc"))).toBe(false);
  });

  it("HTTP 404 → notFound/permanent; HTTP 503 → httpError/transient", async () => {
    const a404 = makeAsset("dl-404", 1024);
    serverSize = 1024;
    behavior = { kind: "http", status: 404 };
    const mgr = newManager([a404]);
    const f404 = await expectDownloadFailure(mgr.downloadCatalogModel(a404));
    expect(f404.code).toBe("notFound");
    expect(f404.kind).toBe("permanent");

    const a503 = makeAsset("dl-503", 1024);
    behavior = { kind: "http", status: 503 };
    const mgr2 = newManager([a503]);
    const f503 = await expectDownloadFailure(mgr2.downloadCatalogModel(a503));
    expect(f503.code).toBe("httpError");
    expect(f503.kind).toBe("transient");
  });

  it("legacy install (size matches, no journal record) is hash-verified once before being trusted", async () => {
    const asset = makeAsset("dl-legacy", 2048);
    serverSize = 2048;
    files.set(finalPath("dl-legacy"), serverBytes(2048, serverSeed));
    const mgr = newManager([asset]);
    const st = await mgr.statusOf(asset);
    expect(st.present).toBe(true);
    expect(st.checksumOk).toBe(true);
    // …and the record prevents re-verification: second statusOf is a journal hit.
    const st2 = await mgr.statusOf(asset);
    expect(st2.present).toBe(true);
  });

  it("legacy file with wrong bytes is not trusted (and statusOf deletes it, as in 0.1.98)", async () => {
    const asset = makeAsset("dl-legacy-bad", 2048);
    files.set(finalPath("dl-legacy-bad"), serverBytes(2048, serverSeed + 1));
    const mgr = newManager([asset]);
    const st = await mgr.statusOf(asset);
    expect(st.present).toBe(false);
    expect(st.checksumOk).toBe(false);
    // Forma 0.1.98 (restaurada en la reversa de la carga de la
    // 0.1.102): no fiable y borrado en la misma consulta.
    expect(files.has(finalPath("dl-legacy-bad"))).toBe(false);
  });
});

describe("insufficient storage", () => {
  it("pre-flight refusal → insufficientStorage/resource; no network attempted; honest message", async () => {
    const asset = makeAsset("dl-nospace", 4096);
    serverSize = 4096;
    freeDiskBytes = 100; // far below the 4KB + margin
    const mgr = newManager([asset]);

    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("insufficientStorage");
    expect(f.kind).toBe("resource");
    expect(resumablesCreated).toBe(0); // refused BEFORE any network I/O
    const msg = downloadFailureUserMessage(f);
    expect(msg).toMatch(/free up space/i);
    expect(msg).not.toMatch(/network/i);
  });

  it("disk filling mid-install → insufficientStorage/resource; previously valid installs untouched", async () => {
    const good = makeAsset("dl-keepme", 2048);
    const bad = makeAsset("dl-enospc", 4096);
    serverSize = 4096;
    // A previously valid install must survive.
    files.set(finalPath("dl-keepme"), serverBytes(2048, serverSeed));
    await recordInstall(good.id, { status: "installed", sizeBytes: good.sizeBytes, sha256: good.sha256 });

    behavior = { kind: "throw", afterBytes: 1024, message: "ENOSPC: no space left on device" };
    const mgr = newManager([good, bad]);
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(bad));
    expect(f.code).toBe("insufficientStorage");
    expect(f.kind).toBe("resource");
    // The good install is byte-identical and still trusted…
    expect(shaOf(files.get(finalPath("dl-keepme"))!)).toBe(good.sha256);
    expect((await mgr.statusOf(good)).present).toBe(true);
    // …and the failed asset keeps its valid partial for a resume once
    // space is freed (F5-4: ENOSPC used to discard the whole staging;
    // the shield is descargas.romperTandaE.test.ts).
    expect(f.canResume).toBe(true);
    expect(files.get(stagingPathFor(bad))?.length).toBe(1024);
  });
});

describe("storage reservation between downloads (D-04)", () => {
  // The ownership map is module-level and a paused download from an
  // earlier describe in this file legitimately keeps its
  // reservation; these tests do exact disk arithmetic, so they
  // start (and end) from an empty registry.
  beforeEach(() => {
    resetDownloadOwnershipForTests();
  });
  afterEach(() => {
    resetDownloadOwnershipForTests();
  });


  it("a second download is charged the first one's REMAINING bytes (size minus staging) in the disk leg", async () => {
    const a = makeAsset("dl-res-a", 4096);
    const b = makeAsset("dl-res-b", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([a, b]);
    // A stalls with 1024 of its 4096 bytes staged and stays
    // registered as paused-for-resume: its remaining claim on the
    // disk is 3072 bytes, not its full size and not zero.
    const fa = await expectDownloadFailure(mgr.downloadCatalogModel(a));
    expect(fa.code).toBe("stalled");
    expect(files.get(stagingPathFor(a))?.length).toBe(1024);

    behavior = { kind: "ok" };
    // Free space fits B's own 4096 plus A's remaining 3072 plus the
    // safety margin, minus one byte: B must be refused before any
    // network I/O. Before D-04 the disk leg ignored other downloads
    // entirely and B sailed through.
    freeDiskBytes = FREE_SPACE_MARGIN_BYTES + 4096 + 3072 - 1;
    const createdBefore = resumablesCreated;
    const fb = await expectDownloadFailure(mgr.downloadCatalogModel(b));
    expect(fb.code).toBe("insufficientStorage");
    expect(fb.kind).toBe("resource");
    expect(resumablesCreated).toBe(createdBefore);

    // One byte more admits B. If the reservation were A's FULL size
    // (the pre-D-04 budget-leg figure) instead of its remaining
    // 3072, this would refuse too: the boundary pins "remaining".
    freeDiskBytes = FREE_SPACE_MARGIN_BYTES + 4096 + 3072;
    await mgr.downloadCatalogModel(b);
    expect((await mgr.statusOf(b)).present).toBe(true);
  });

  it("D-04 × D-08: deleting a model whose download is paused releases its reservation", async () => {
    const a = makeAsset("dl-del-a", 4096);
    const b = makeAsset("dl-del-b", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([a, b]);
    const fa = await expectDownloadFailure(mgr.downloadCatalogModel(a));
    expect(fa.code).toBe("stalled");
    // A is paused and resumable: it keeps its reservation. Now the
    // person deletes A (Delete, D-08: cancel, then deleteModel).
    await mgr.signalCancelDownload(a);
    await mgr.deleteModel(a);
    expect(files.has(stagingPathFor(a))).toBe(false);

    // The disk fits B alone plus the margin. With A's reservation
    // still alive (charged whole, its staging gone) B was refused.
    behavior = { kind: "ok" };
    freeDiskBytes = FREE_SPACE_MARGIN_BYTES + 4096;
    await mgr.downloadCatalogModel(b);
    expect((await mgr.statusOf(b)).present).toBe(true);
  });

  it("two downloads started in the same tick (the setup wizard's loop): the second sees the first's reservation", async () => {
    const a = makeAsset("dl-race-a", 4096);
    const b = makeAsset("dl-race-b", 4096);
    serverSize = 4096;
    // A never progresses, so at B's check A has staged nothing and
    // its remaining claim is its full 4096. The disk has room for
    // ONE 4096 download plus the margin, not for two.
    behavior = { kind: "stall" };
    freeDiskBytes = FREE_SPACE_MARGIN_BYTES + 4096 + 4096 - 1;
    const mgr = newManager([a, b]);
    const pa = mgr.downloadCatalogModel(a);
    const pb = mgr.downloadCatalogModel(b);
    const [ra, rb] = await Promise.allSettled([pa, pb]);
    // B is refused at its pre-flight check, before any network I/O.
    expect(rb.status).toBe("rejected");
    if (rb.status === "rejected") {
      expect(rb.reason).toBeInstanceOf(DownloadFailure);
      expect((rb.reason as DownloadFailure).code).toBe("insufficientStorage");
    }
    // A was admitted and later paused by its inactivity timer.
    expect(ra.status).toBe("rejected");
    if (ra.status === "rejected") {
      expect((ra.reason as DownloadFailure).code).toBe("stalled");
    }
  });
});

describe("storage accounting (D-10)", () => {
  it("measureUsedBytes counts map packs and other downloads' staging, and honors the exclusions", async () => {
    const mine = makeAsset("dl-used-mine", 4096);
    const other = makeAsset("dl-used-other", 4096);
    files.set(finalPath("dl-used-mine"), new Uint8Array(700));
    files.set(stagingPathFor(mine), new Uint8Array(800));
    files.set(stagingPathFor(other), new Uint8Array(500));
    files.set(`${DOC}corpus/pack.sqlite`, new Uint8Array(200));
    files.set(`${DOC}SQLite/nido.db`, new Uint8Array(300));
    files.set(`${DOC}maps/map-test.mbtiles`, new Uint8Array(400));
    const used = await measureUsedBytes(new Set([finalPath("dl-used-mine"), stagingPathFor(mine)]));
    // 200 (corpus) + 300 (SQLite) + 400 (maps: D-10 — a downloaded
    // map pack is real usage toward the same budget) + 500 (the
    // OTHER download's staging is real bytes on disk: it counts
    // once here, and only its remainder enters via reservedBytes).
    // This download's own final file (700) and staging (800) are
    // excluded by the caller's set.
    expect(used).toBe(1400);
  });
});

describe("resume answered with an error status (D-03)", () => {
  it("a 404 on resume restores the good partial from its snapshot; the failure keeps its honest code", async () => {
    const asset = makeAsset("dl-d03", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([asset]);
    const f1 = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f1.code).toBe("stalled");
    const goodPrefix = files.get(stagingPathFor(asset))!;
    expect(goodPrefix.length).toBe(1024);

    // The retry resumes; the server answers 404 and the native
    // layer appends the 512-byte error body to the staging file
    // before resolving — the contamination D-03 is about. The old
    // branch deleted the whole staging, good bytes included.
    behaviorFor = () => ({ kind: "http", status: 404, errorBytes: 512 });
    const f2 = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f2.code).toBe("notFound");
    expect(f2.httpStatus).toBe(404);
    expect(f2.canResume).toBe(true);
    // The good 1024 bytes are back, byte for byte; the error body
    // is gone and no snapshot file is left behind.
    const restored = files.get(stagingPathFor(asset))!;
    expect(restored.length).toBe(1024);
    expect(shaOf(restored)).toBe(shaOf(goodPrefix));
    expect(files.has(`${stagingPathFor(asset)}.next`)).toBe(false);
    expect((await getInstallRecord(asset.id))?.status).toBe("paused");

    // And the kept partial genuinely resumes to a full install.
    behaviorFor = () => ({ kind: "ok" });
    await mgr.downloadCatalogModel(asset);
    expect(shaOf(files.get(finalPath("dl-d03"))!)).toBe(asset.sha256);
    expect(files.has(`${stagingPathFor(asset)}.next`)).toBe(false);
  });

  it("a fresh download answered with an error status keeps the old behavior (no snapshot, staging deleted)", async () => {
    const asset = makeAsset("dl-d03-fresh", 4096);
    serverSize = 4096;
    behavior = { kind: "http", status: 404, errorBytes: 512 };
    const mgr = newManager([asset]);
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("notFound");
    expect(f.canResume).toBe(false);
    expect(files.has(stagingPathFor(asset))).toBe(false);
    expect((await getInstallRecord(asset.id))?.status).toBe("failed");
  });
});

describe("DN-1: reanudar con el disco justo, sin copiar lo bajado", () => {
  it("con el recorte nativo, un 404 al reanudar deja el parcial de antes sin haber copiado nada", async () => {
    hoisted.nativeTruncate = true;
    const asset = makeAsset("dl-dn1-trunc", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([asset]);
    expect((await expectDownloadFailure(mgr.downloadCatalogModel(asset))).code).toBe("stalled");
    const goodPrefix = files.get(stagingPathFor(asset))!;

    behaviorFor = () => ({ kind: "http", status: 404, errorBytes: 512 });
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("notFound");
    expect(f.canResume).toBe(true);
    expect(shaOf(files.get(stagingPathFor(asset))!)).toBe(shaOf(goodPrefix));
    expect(hoisted.copies).toBe(0);
    expect(files.has(resumeSnapshotPathFor(asset))).toBe(false);

    behaviorFor = () => ({ kind: "ok", status: 206 });
    await mgr.downloadCatalogModel(asset);
    expect(shaOf(files.get(finalPath("dl-dn1-trunc"))!)).toBe(asset.sha256);
    expect(hoisted.copies).toBe(0);
  });

  it("con el recorte nativo, reanudar pide sitio solo para lo que falta: entra con espacio para 1×", async () => {
    hoisted.nativeTruncate = true;
    const asset = makeAsset("dl-dn1-tight", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 3072 };
    const mgr = newManager([asset]);
    expect((await expectDownloadFailure(mgr.downloadCatalogModel(asset))).code).toBe("stalled");
    // Libre: lo que falta (1024) + el margen. Antes pedía además los 3072 ya bajados.
    freeDiskBytes = 1024 + FREE_SPACE_MARGIN_BYTES;
    behavior = { kind: "ok", status: 206 };
    await mgr.downloadCatalogModel(asset);
    expect(shaOf(files.get(finalPath("dl-dn1-tight"))!)).toBe(asset.sha256);
  });

  it("sin recorte nativo y sin sitio para la copia, reanuda sin ella en vez de negarse", async () => {
    const asset = makeAsset("dl-dn1-nocopy", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 3072 };
    const mgr = newManager([asset]);
    expect((await expectDownloadFailure(mgr.downloadCatalogModel(asset))).code).toBe("stalled");
    freeDiskBytes = 1024 + FREE_SPACE_MARGIN_BYTES;
    behavior = { kind: "ok", status: 206 };
    await mgr.downloadCatalogModel(asset);
    expect(shaOf(files.get(finalPath("dl-dn1-nocopy"))!)).toBe(asset.sha256);
    expect(hoisted.copies).toBe(0);
  });

  it("el mensaje de espacio dice lo que de verdad hace falta libre, y es más de lo que hay", async () => {
    const asset = makeAsset("dl-dn1-msg", 4096);
    serverSize = 4096;
    behavior = { kind: "stallAfter", bytes: 1024 };
    const mgr = newManager([asset]);
    await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    freeDiskBytes = 3072 + FREE_SPACE_MARGIN_BYTES - 1;
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("insufficientStorage");
    expect(f.extraVars.neededBytes).toBe(3072 + FREE_SPACE_MARGIN_BYTES);
    expect(f.extraVars.neededBytes as number).toBeGreaterThan(f.extraVars.freeBytes as number);
    expect(downloadFailureUserMessage(f)).toMatch(/needs 512 MiB free \(including a margin.*\) and only 512 MiB is available/);
  });

  it("si lo que no cabe es el tope de 50 GB, lo dice así (no «necesita X y hay Y»)", async () => {
    const asset = { ...makeAsset("dl-dn1-budget", 4096), sizeBytes: 60 * 1024 ** 3 };
    const mgr = newManager([asset]);
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("insufficientStorage");
    expect(f.messageKey()).toBe("downloadErrors.insufficientBudget");
    expect(downloadFailureUserMessage(f)).toMatch(/within 50 GiB, and this download would bring it to 61 GiB/);
  });
});

describe("DN-7: la instantánea .next de una reanudación cortada no se queda", () => {
  function seedOrphan(asset: CatalogModel, withStaging: boolean, withToken: boolean) {
    const bytes = serverBytes(asset.sizeBytes, serverSeed).subarray(0, 1024);
    files.set(resumeSnapshotPathFor(asset), bytes);
    if (withStaging) files.set(stagingPathFor(asset), bytes);
    if (withToken) files.set(resumeTokenPathFor(asset), te.encode(JSON.stringify({ resumeData: "1024" })));
  }

  it("descartar lo bajado la borra", async () => {
    const asset = makeAsset("dl-dn7-discard", 4096);
    seedOrphan(asset, true, true);
    await newManager([asset]).deletePartialDownload(asset);
    expect(files.has(resumeSnapshotPathFor(asset))).toBe(false);
  });

  it("borrar el modelo la borra", async () => {
    const asset = makeAsset("dl-dn7-delete", 4096);
    seedOrphan(asset, true, true);
    await newManager([asset]).deleteModel(asset);
    expect(files.has(resumeSnapshotPathFor(asset))).toBe(false);
  });

  it("al arrancar, con su staging al lado, sobra y se borra", async () => {
    const asset = makeAsset("dl-dn7-reconcile", 4096);
    seedOrphan(asset, true, false);
    await newManager([asset]).statusOf(asset);
    expect(files.has(resumeSnapshotPathFor(asset))).toBe(false);
  });

  it("al arrancar, si la app murió al restaurarla (sin staging, con token), vuelve a ser el staging", async () => {
    const asset = makeAsset("dl-dn7-restore", 4096);
    seedOrphan(asset, false, true);
    await recordInstall(asset.id, { status: "downloading", sizeBytes: asset.sizeBytes, sha256: asset.sha256 });
    await newManager([asset]).statusOf(asset);
    expect(files.has(resumeSnapshotPathFor(asset))).toBe(false);
    expect(files.get(stagingPathFor(asset))?.length).toBe(1024);
    expect((await getInstallRecord(asset.id))?.status).toBe("paused");
  });

  it("no cuenta en el espacio de NIDO una vez limpia", async () => {
    const asset = makeAsset("dl-dn7-measure", 4096);
    seedOrphan(asset, false, false);
    await newManager([asset]).statusOf(asset);
    expect(await measureUsedBytes(new Set())).toBe(0);
  });
});

describe("DN-5: una copia USB cortada no deja .part en models/", () => {
  it("al arrancar, el .part de una copia que murió a mitad se borra", async () => {
    const asset = makeAsset("dl-dn5-start", 4096);
    files.set(nativeCopyPartFor(asset), new Uint8Array(3000));
    expect(nativeCopyPartFor(asset)).toBe(`${finalPath("dl-dn5-start")}.part`);
    await newManager([asset]).statusOf(asset);
    expect(files.has(nativeCopyPartFor(asset))).toBe(false);
    expect(await measureUsedBytes(new Set())).toBe(0);
  });

  it("al reintentar, la copia empieza sin el .part anterior y, si falla, no deja el suyo", async () => {
    const asset = makeAsset("dl-dn5-retry", 4096);
    const mgr = newManager([asset]);
    await mgr.statusOf(asset); // la reconciliación de este proceso ya corrió
    files.set(nativeCopyPartFor(asset), new Uint8Array(3000)); // el de un intento anterior en esta sesión
    let sawStale = true;
    const failed = await mgr
      .installFromUsb(asset, async (dest) => {
        sawStale = files.has(`${dest}.part`);
        files.set(`${dest}.part`, new Uint8Array(100)); // la copia nativa empieza a escribir y se corta
        throw new Error("cable desconectado");
      })
      .then(() => false, () => true);
    expect(failed).toBe(true);
    expect(sawStale).toBe(false);
    expect(files.has(nativeCopyPartFor(asset))).toBe(false);
    expect(files.has(finalPath("dl-dn5-retry"))).toBe(false);
  });

  it("una copia buena queda instalada y sin .part", async () => {
    const asset = makeAsset("dl-dn5-ok", 4096);
    serverSize = 4096;
    const mgr = newManager([asset]);
    await mgr.installFromUsb(asset, async (dest) => {
      files.set(dest, serverBytes(4096, serverSeed));
      return 4096;
    });
    expect(files.has(nativeCopyPartFor(asset))).toBe(false);
    expect((await getInstallRecord(asset.id))?.status).toBe("installed");
  });
});

describe("promotion failure (D-13)", () => {
  it("a promotion failure is recorded with rollback and the verified staging survives for a no-network retry", async () => {
    const asset = makeAsset("dl-d13", 4096);
    serverSize = 4096;
    behavior = { kind: "ok" };
    const mgr = newManager([asset]);
    hoisted.failPromoteMove = true;
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f).toBeInstanceOf(DownloadFailure);
    expect(f.code).toBe("interrupted");
    expect(f.canResume).toBe(true);
    // The journal does not sit in "verifying": the failure is
    // recorded (no previous install to roll back to → "failed").
    expect((await getInstallRecord(asset.id))?.status).toBe("failed");
    // The fully verified staging is kept, byte-complete, and
    // nothing was promoted.
    expect(files.get(stagingPathFor(asset))?.length).toBe(4096);
    expect(files.has(finalPath("dl-d13"))).toBe(false);

    // The retry needs no network transfer: the staging already
    // holds every verified byte, so it goes straight to
    // verification + promotion and installs.
    callLog.length = 0;
    await mgr.downloadCatalogModel(asset);
    expect(callLog).not.toContain("downloadAsync");
    expect(callLog).not.toContain("resumeAsync");
    expect(shaOf(files.get(finalPath("dl-d13"))!)).toBe(asset.sha256);
    expect((await getInstallRecord(asset.id))?.status).toBe("installed");
  });
});

describe("multi-asset installation", () => {
  it("middle asset fails → others intact; retry only the failed one; verified assets not redownloaded", async () => {
    const a1 = makeAsset("multi-a1", 1024);
    const a2 = makeAsset("multi-a2", 2048);
    behaviorFor = (fileUri) => (fileUri.includes("multi-a2") ? { kind: "wrongBytes" } : { kind: "ok" });
    sizeFor = (fileUri) => (fileUri.includes("multi-a1") ? 1024 : 2048);
    const mgr = newManager([a1, a2]);

    await mgr.downloadCatalogModel(a1);
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(a2));
    expect(f.code).toBe("checksumMismatch");
    // a1 is installed and verified; a2 left nothing behind.
    expect(shaOf(files.get(finalPath("multi-a1"))!)).toBe(a1.sha256);
    expect(files.has(finalPath("multi-a2"))).toBe(false);

    // Retry only a2: a1 must NOT be redownloaded.
    behaviorFor = () => ({ kind: "ok" });
    resumablesCreated = 0;
    expect((await mgr.statusOf(a1)).present).toBe(true); // journal hit, no I/O
    await mgr.downloadCatalogModel(a2);
    expect(resumablesCreated).toBe(1); // only a2 fetched
    expect(shaOf(files.get(finalPath("multi-a2"))!)).toBe(a2.sha256);
  });
});

describe("progress accuracy", () => {
  it("verification phase is reported; completion is signaled by promise resolution, not progress callbacks", async () => {
    const asset = makeAsset("dl-progress", 4096);
    serverSize = 4096;
    const seen: DownloadProgress[] = [];
    const mgr = newManager([asset]);
    await mgr.downloadCatalogModel(asset, (p) => seen.push(p));
    const phases = new Set(seen.map((p) => p.phase));
    expect(phases.has("downloading")).toBe(true);
    expect(phases.has("verifying")).toBe(true);
    // No callback may claim the transfer is done while verification runs:
    // every "verifying" report belongs to hashing, and the install is only
    // complete when the promise resolves (journal "installed").
    expect(seen.filter((p) => p.phase === "verifying").length).toBeGreaterThan(0);
    expect((await getInstallRecord(asset.id))?.status).toBe("installed");
  });
});

describe("journal transitions", () => {
  it("successful install records installed with matching size+sha", async () => {
    const asset = makeAsset("dl-journal", 2048);
    serverSize = 2048;
    const mgr = newManager([asset]);
    await mgr.downloadCatalogModel(asset);
    const rec = await getInstallRecord(asset.id);
    expect(rec?.status).toBe("installed");
    expect(rec?.sizeBytes).toBe(asset.sizeBytes);
    expect(rec?.sha256).toBe(asset.sha256);
  });

  it("resume token path helper is stable and distinct from staging", () => {
    const asset = makeAsset("dl-paths", 8);
    expect(stagingPathFor(asset)).toBe(`${DOC}models/dl-paths.gguf.partial`);
    expect(resumeTokenPathFor(asset)).toBe(`${DOC}models/dl-paths.gguf.resume.json`);
  });
});

describe("rollback: failed re-download never destroys a valid install (Meta #1)", () => {
  it("re-download fails checksum → previous install intact, still trusted, journal untouched", async () => {
    const asset = makeAsset("rb-a", 2048);
    serverSize = 2048;
    const mgr = newManager([asset]);
    // First install succeeds.
    await mgr.downloadCatalogModel(asset);
    expect(shaOf(files.get(finalPath("rb-a"))!)).toBe(asset.sha256);
    expect((await getInstallRecord(asset.id))?.status).toBe("installed");

    // Re-download serves corrupt bytes (right size, wrong content).
    behavior = { kind: "wrongBytes" };
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("checksumMismatch");
    // Rollback: the previous valid install is byte-identical and trusted.
    expect(shaOf(files.get(finalPath("rb-a"))!)).toBe(asset.sha256);
    expect((await getInstallRecord(asset.id))?.status).toBe("installed");
    expect((await mgr.statusOf(asset)).present).toBe(true);
    // No staging left behind.
    expect(files.has(stagingPathFor(asset))).toBe(false);
  });

  it("re-download truncated → previous install intact, never replaced by partial bytes", async () => {
    const asset = makeAsset("rb-b", 2048);
    serverSize = 2048;
    const mgr = newManager([asset]);
    await mgr.downloadCatalogModel(asset);
    const originalBytes = files.get(finalPath("rb-b"))!;

    behavior = { kind: "truncate", atBytes: 512 };
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(asset));
    expect(f.code).toBe("sizeMismatch");
    // The final path still holds the ORIGINAL verified bytes, not 512.
    const after = files.get(finalPath("rb-b"))!;
    expect(after.length).toBe(2048);
    expect(shaOf(after)).toBe(shaOf(originalBytes));
    expect((await mgr.statusOf(asset)).present).toBe(true);
  });

  it("failed pack download never affects an installed model's trust (failure-domain isolation)", async () => {
    const model = makeAsset("iso-model", 1024);
    const pack: CatalogModel = {
      ...makeAsset("iso-pack", 2048),
      kind: "corpus",
      filename: "corpus/iso-pack.sqlite",
      sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v1/iso-pack.sqlite",
      revision: undefined,
    };
    // Corpus needs its own final path helper: reuse makeAsset shape.
    const packFinal = `${DOC}corpus/iso-pack.sqlite`;
    serverSize = 1024;
    const mgr = newManager([model, pack]);

    await mgr.downloadCatalogModel(model);
    expect((await mgr.statusOf(model)).present).toBe(true);

    // The pack download fails hard (corrupt bytes).
    behaviorFor = (fileUri) => (fileUri.includes("iso-pack") ? { kind: "wrongBytes" } : { kind: "ok" });
    sizeFor = (fileUri) => (fileUri.includes("iso-pack") ? 2048 : 1024);
    const f = await expectDownloadFailure(mgr.downloadCatalogModel(pack));
    expect(f.code).toBe("checksumMismatch");
    // The model is untouched and still trusted; the pack left nothing.
    expect(shaOf(files.get(finalPath("iso-model"))!)).toBe(model.sha256);
    expect((await mgr.statusOf(model)).present).toBe(true);
    expect(files.has(packFinal)).toBe(false);
    expect(files.has(stagingPathFor(pack))).toBe(false);
  });
});
