/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import * as FileSystem from "expo-file-system/legacy";
import { promoteVerified } from "./promoteVerified";
import { copyBundledAssetToFile } from "bundled-assets";
import { checkStorageForDownload, FREE_SPACE_MARGIN_BYTES } from "./storageBudget";
import { canTruncateFiles, truncateFileTo } from "./fileTruncate";
import { networkAudit, sanitizeEndpoint } from "../privacy/networkAudit";
import { DownloadFailure, classifyHttpStatus, isSuccessfulDownloadStatus } from "./downloadErrors";
import {
  loadInstallState,
  getInstallRecord,
  recordInstall,
  clearInstallRecord,
} from "./installState";
import {
  assertImmutableSourcePreDownload,
  CatalogModel,
  ImmutableSourceGate,
  MODEL_CATALOG,
  REQUIRED_MODELS,
  STORAGE_BUDGET_BYTES,
} from "./manifest";
import { defaultLlmForDevice } from "./defaultModel";
// The integrity trust decision lives in modelTrust.ts (single choke point
// shared by the install UI, the download pipeline, and the inference load
// path). ModelManager keeps thin wrappers + compat re-exports here.
import {
  VERIFY_CHUNK_BYTES,
  assetPath,
  assertTrustedModelFile,
  checkModelTrust,
  currentMtimeMs,
  ensureInstallReconciled,
  sameSha,
  sha256OfFile,
  stagingPathFor,
  resumeTokenPathFor,
  resumeSnapshotPathFor,
  nativeCopyPartFor,
} from "./modelTrust";
export {
  VERIFY_CHUNK_BYTES,
  assetPath,
  stagingPathFor,
  resumeTokenPathFor,
  resumeSnapshotPathFor,
  nativeCopyPartFor,
  resetInstallReconcileForTests,
} from "./modelTrust";

export interface AssetStatus {
  asset: CatalogModel;
  present: boolean;
  sizeOnDiskBytes: number;
  checksumOk: boolean | null; // null = not verified yet (expensive on large files)
  /**
   * 0.1.57: a knowledge pack from an older catalog, still exactly its verified
   * bytes. Kept and used; the UI offers the update. `present` stays false so
   * every "is the current version installed?" check keeps its meaning.
   */
  outdated?: boolean;
}

export interface DownloadProgress {
  totalBytesWritten: number;
  totalBytesExpectedToWrite: number;
  /**
   * Which stage the reported bytes belong to. Consumers must NOT render
   * 100% / "complete" while phase is "verifying" — the promise resolving
   * is the completion signal, not the progress callbacks.
   */
  phase?: "downloading" | "verifying";
}

// NIDO: SHA-256 is verified for EVERY asset after download, before the
// file is promoted to its installed path — no size cap. Verification
// streams the file (see verifyChecksum) so this is about UX time, not
// memory. A file is never treated as installed until its bytes are proven
// to be the expected bytes.
//
// VERIFY_CHUNK_BYTES lives in modelTrust.ts (imported + re-exported at the
// top of this file) so the inference load path shares the exact same
// streaming-hash parameters.

export interface VerifyOptions {
  /** Called after each chunk: (bytesHashed, totalBytes). */
  onProgress?: (bytesHashed: number, totalBytes: number) => void;
  /** Cancelling throws DownloadFailure(code "cancelled"); nothing is deleted. */
  signal?: AbortSignal;
  /**
   * File to hash. Defaults to the asset's installed path; set to the
   * staging path to verify a download BEFORE atomic promotion.
   */
  filePath?: string;
}

// How long a download can go with zero progress callbacks before it's
// treated as stalled and cancelled — see downloadCatalogModel's doc comment.
const DOWNLOAD_INACTIVITY_TIMEOUT_MS = 60_000;

/**
 * T-09 (audit 2026-11-14, P-03): downloads in flight, by asset id —
 * module-level on purpose. The app constructs many ModelManager
 * instances (screens, services, the eval harness); an instance-level
 * guard would not stop two of them downloading the same asset onto the
 * same staging path at once. downloadManager already dedupes its own
 * calls, but ModelManager is the layer that owns the staging file, so
 * the guard lives here: a second call for an asset already downloading
 * joins the in-flight promise instead of starting a rival transfer
 * (its progress callback is not wired — the first caller's is).
 */
const catalogDownloadsInFlight = new Map<string, Promise<void>>();

// console.log shows up in the Metro/dev-client terminal (not just on-device
// LogBox) — this is the debug trail for diagnosing the "0 bytes despite a
// clean-looking completion" reports without needing device log access.
// Progress is throttled (not one line per native callback, which would be
// thousands of lines for a multi-GB file) but every state TRANSITION
// (start, resume, timeout/pause, completion, verification result) is
// always logged, since those are the rare, high-signal moments.
const DOWNLOAD_PROGRESS_LOG_INTERVAL_MS = 5_000;
/** Auditoría 0.1.146 (C-03): cada cuánto se reescribe el token durante la transferencia. */
export const LIVE_TOKEN_INTERVAL_MS = 5_000;
function dlog(assetId: string, message: string): void {
  // T5-11-2026-10-06: console.debug en vez de console.log — en release
  // los logs de progreso de descarga no deben ensuciar logcat.
  console.debug(`[ModelManager:download:${assetId}] ${message}`);
}

// Module-level, not per-instance: many screens each construct their own
// ModelManager, and any of them calling statusOf() mid-download must see
// this. Holds ids of downloads that are running OR paused-for-resume —
// their on-disk file is legitimately partial and must not be deleted as
// "truncated". (Deleting it doesn't stop the native writer on Android —
// it keeps writing to the unlinked inode, resolves 200, and the path is
// simply gone at verification time.)
const downloadsOwningFile = new Map<string, CatalogModel>();

// D-04: storage admission — registering in downloadsOwningFile and
// running the pre-flight storage check against the other
// registrations — is serialized through this tail chain, in the
// order downloads reach it. Registering at call time instead made
// two downloads started in the same tick (the setup wizard's tier
// loop starts them without awaiting) visible to EACH OTHER's
// checks while neither had been admitted, and before D-04
// registration happened only after a download's own check, so
// neither saw the other at all. Inside the serialized section a
// download registers and is checked against exactly the downloads
// admitted before it: "the second sees the space the first
// already committed" is the section's invariant, in start order.
let storageGateTail: Promise<void> = Promise.resolve();
function withStorageGate<T>(fn: () => Promise<T>): Promise<T> {
  const run = storageGateTail.then(fn);
  storageGateTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/** Test-only: drop every ownership/in-flight registration. */
export function resetDownloadOwnershipForTests(): void {
  downloadsOwningFile.clear();
  catalogDownloadsInFlight.clear();
}

// Everything NIDO stores that counts toward the 50GB budget.
// D-10: "maps/" was missing — a downloaded map pack (the Tucson
// pack is ~266 MB) counted zero toward the budget it shares with
// the models.
const STORAGE_DIRS = ["models/", "corpus/", "SQLite/", "maps/"];

/**
 * Bytes used by NIDO's offline assets, not counting the files at
 * the given paths. The staging files of OTHER downloads are NOT
 * excluded by the caller: they are real bytes on disk and count
 * here exactly once — the storage check charges each of those
 * downloads only its remaining bytes on top (D-04), never the
 * same byte twice. Exported for the storage-accounting tests.
 */
export async function measureUsedBytes(excludePaths: Set<string>): Promise<number> {
  let total = 0;
  for (const dir of STORAGE_DIRS) {
    const dirPath = `${FileSystem.documentDirectory}${dir}`;
    const names = await FileSystem.readDirectoryAsync(dirPath).catch(() => [] as string[]);
    for (const name of names) {
      // D-17: el nombre codificado, como assetPath (un pack «pack #1.sqlite»).
      const path = `${dirPath}${encodeURIComponent(name)}`;
      if (excludePaths.has(path)) continue;
      const info = await FileSystem.getInfoAsync(path).catch(() => null);
      if (info?.exists && !info.isDirectory) total += info.size ?? 0;
    }
  }
  return total;
}

/**
 * SP2-D02-N1: ¿el texto del error dice que falló el disco (escribir el
 * staging, permisos de la carpeta), no la red? DN-6 (auditoría
 * 2026-12-23): en Android, un socket que el sistema no deja abrir (red de
 * la app bloqueada en segundo plano, ahorro de datos, un cortafuegos) falla
 * con «socket failed: EPERM (Operation not permitted)» o «connect failed:
 * EACCES (Permission denied)». Eso es la red: va por la rama del corte de
 * conexión, que conserva lo bajado, y no por la local, que lo borra.
 */
const LOCAL_WRITE_FAILURE =
  /(?:permission denied|eacces|eperm|read-only file system|erofs|unable to (?:write|create)|failed to write|could not write|no such file or directory|invalid path)/i;
const NETWORK_SYSCALL_FAILURE =
  /\b(?:socket|connect|sendto|recvfrom|sendmsg|recvmsg|poll|bind|setsockopt|getsockopt|getaddrinfo|android_getaddrinfo) failed\b|\bfailed to connect\b|\bunable to resolve host\b/i;
export function isLocalWriteFailure(message: string): boolean {
  return LOCAL_WRITE_FAILURE.test(message) && !NETWORK_SYSCALL_FAILURE.test(message);
}

// NOTE: assetPath / stagingPathFor / resumeTokenPathFor now live in
// modelTrust.ts (single choke point shared with the inference load path)
// and are imported + re-exported at the top of this file.

/**
 * Local file manager for model weights. Two ways an asset ends up on disk:
 *
 * 1. **Downloaded** (`downloadCatalogModel`): fetches a catalog entry over
 *    the network — used for both the required default models (via the
 *    mandatory first-run ModelSetupScreen) and optional extras (via the
 *    same screen's normal mode). Always an explicit user action; never
 *    automatic, never during chat/inference.
 * 2. **Bundled** (`installBundled`): copies a model baked into the APK's
 *    compiled assets (via the `bundled-assets` native module) into the
 *    document directory, purely locally. The config plugin that used to
 *    bake the GGUF weights in (plugins/withBundledModels.js) was retired
 *    in 0.1.99 — it copied the files without verifying them at copy
 *    time — so today only the corpus packs travel this way; see
 *    manifest.ts.
 */
export class ModelManager {
  /**
   * @param opts.inactivityTimeoutMs — override for tests; production uses
   *   DOWNLOAD_INACTIVITY_TIMEOUT_MS (60s).
   */
  constructor(
    private catalog: CatalogModel[] = MODEL_CATALOG,
    opts?: { inactivityTimeoutMs?: number }
  ) {
    this.inactivityTimeoutMs = opts?.inactivityTimeoutMs ?? DOWNLOAD_INACTIVITY_TIMEOUT_MS;
  }

  private readonly inactivityTimeoutMs: number;

  /**
   * Runs install reconciliation once per process, before any status or
   * download work. Never throws: reconciliation must not break startup.
   * The implementation lives in modelTrust.ts (shared with the inference
   * load path's trust gate).
   */
  private async ensureReconciled(): Promise<void> {
    await ensureInstallReconciled(this.catalog);
  }

  /**
   * Reconstructs honest install state after a crash. For every journal
   * record left in "downloading"/"verifying": the previous process died
   * mid-install, so the staging file is discarded and the record is marked
   * failed/interrupted — the next attempt restarts from zero and says so.
   * Staging files with no journal record at all are likewise discarded
   * (never trusted). "paused" records keep their staging file: the pause
   * was intentional and a resume token was persisted for genuine resume.
   */
  /**
   * Reconstructs honest install state after a crash, once per process.
   *
   * Rules:
   * - "paused" + staging file + resume token on disk → keep everything:
   *   the pause was intentional and a later attempt can genuinely resume.
   * - "downloading"/"verifying"/"paused"-without-token, or any staging
   *   file with no journal record → the previous process died mid-install:
   *   discard staging, mark the install failed/interrupted. The next
   *   attempt restarts from zero and says so honestly.
   * - The final installed path is never touched here.
   */
  /**
   * Restores a paused download after the in-memory resumable is gone
   * (app killed/restarted): a resume token on disk + the staging file →
   * rebuild the DownloadResumable with the persisted resumeData so the
   * next attempt genuinely continues the byte range. Returns undefined
   * when there is nothing honest to resume (then the caller starts from
   * zero and says so).
   *
   * The token file is the durable signal — reconcile() (which always runs
   * first) keeps it on disk ONLY for a legitimate paused attempt
   * (journal "paused" + staging + token together); any other combination
   * has the token deleted. The journal is deliberately NOT consulted here:
   * the caller journals the new attempt as "downloading" before this runs,
   * which would destroy the very signal we'd be looking for.
   *
   * Safety checks before trusting the token:
   * - the staging file must still exist (reconcile deletes the token when
   *   it doesn't, so this is belt-and-suspenders);
   * - the token must parse and carry non-empty resumeData;
   * - the token's fileUri must be THIS asset's staging path (never resume
   *   one asset's bytes into another asset's file).
   * If the resumed transfer later fails integrity, the SHA-256 check
   * fails closed anyway — garbage in can never be promoted.
   *
   * T-09 (audit 2026-11-14, F-01/F-06): the token does NOT get to choose
   * the download's origin or options. Its stored `url`/`options` are
   * ignored entirely — the resumable is rebuilt with the gate-validated
   * `sourceUrl` (the pinned fetchUrl for THIS catalog entry) and empty
   * options, so a tampered or stale token can never steer a resume to
   * an origin the app did not approve. Tokens written by this version
   * also carry a `nidoBinding` ({assetId, sha256, sizeBytes, fetchUrl})
   * recorded when the token was persisted; when a binding is present it
   * must match the current catalog entry exactly, or the token is
   * refused (its staged prefix may belong to different bytes — splicing
   * it onto this download would waste the transfer and fail integrity).
   * Legacy tokens without a binding (written by 0.1.98 or earlier) are
   * adopted ONLY under the gate-URL rule above: that keeps a real
   * mid-download upgrade resumable, at the declared cost that a legacy
   * token cannot prove its staged bytes belong to this asset — the
   * worst case is a wasted download caught by the final size + SHA-256
   * checks, never a bad install.
   */
  private async restorePausedResumable(
    asset: CatalogModel,
    sourceUrl: string,
    onDownloadProgress: (data: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => void
  ): Promise<FileSystem.DownloadResumable | undefined> {
    const staging = stagingPathFor(asset);
    const stagingInfo = await FileSystem.getInfoAsync(staging).catch(() => null);
    if (!stagingInfo?.exists || stagingInfo.isDirectory) {
      dlog(asset.id, "no staging file — cannot resume, starting from zero");
      return undefined;
    }
    const raw = await FileSystem.readAsStringAsync(resumeTokenPathFor(asset), {
      encoding: FileSystem.EncodingType.UTF8,
    }).catch(() => null);
    if (!raw) {
      dlog(asset.id, "no resume token on disk — starting from zero");
      return undefined;
    }
    try {
      const parsed = JSON.parse(raw) as {
        fileUri?: unknown;
        resumeData?: unknown;
        nidoBinding?: unknown;
      };
      if (typeof parsed.resumeData !== "string" || parsed.resumeData.length === 0) {
        dlog(asset.id, "resume token has no resumeData — starting from zero");
        return undefined;
      }
      if (typeof parsed.fileUri === "string" && parsed.fileUri !== staging) {
        dlog(asset.id, `resume token fileUri mismatch (${parsed.fileUri}) — refusing to resume`);
        return undefined;
      }
      // F-06: a token that carries an identity binding must match the
      // catalog entry asking to resume. No binding (legacy token) is
      // adopted under the gate-URL rule only — see the doc comment.
      if (parsed.nidoBinding !== undefined) {
        const b = parsed.nidoBinding as {
          assetId?: unknown;
          sha256?: unknown;
          sizeBytes?: unknown;
          fetchUrl?: unknown;
        };
        if (
          b?.assetId !== asset.id ||
          b?.sha256 !== asset.sha256 ||
          b?.sizeBytes !== asset.sizeBytes ||
          b?.fetchUrl !== sourceUrl
        ) {
          dlog(
            asset.id,
            "resume token binding does not match this catalog entry — refusing to resume, starting from zero"
          );
          return undefined;
        }
      }
      // Frente B (0.1.141): the offset to resume from is what the staging
      // file REALLY holds, not the token's number. expo-file-system resumes
      // by appending to the end of the file while asking the server for
      // `Range: bytes=<resumeData>-`; the token is written only at a pause,
      // so after pause → resume → the app being killed, the file is longer
      // than the token says and the old offset spliced the same bytes in
      // twice (caught only after the whole model arrived, as a size
      // mismatch, and the download restarted from zero).
      const stagedSize = stagingInfo.size ?? 0;
      if (stagedSize <= 0) {
        dlog(asset.id, "staging file is empty — starting from zero");
        return undefined;
      }
      if (stagedSize > asset.sizeBytes) {
        dlog(asset.id, `staging holds ${stagedSize} bytes, more than the ${asset.sizeBytes} expected — discarding it, starting from zero`);
        await FileSystem.deleteAsync(staging, { idempotent: true }).catch(() => {});
        await FileSystem.deleteAsync(resumeTokenPathFor(asset), { idempotent: true }).catch(() => {});
        return undefined;
      }
      if (String(stagedSize) !== parsed.resumeData) {
        dlog(asset.id, `resume token said ${parsed.resumeData} bytes but staging holds ${stagedSize} — resuming from the file`);
      }
      dlog(
        asset.id,
        `restoring paused resumable from token (staging has ${stagedSize} bytes)`
      );
      // F-01: the token's stored url/options are NEVER used — the
      // resumable is rebuilt with the gate-validated sourceUrl and
      // empty options.
      return FileSystem.createDownloadResumable(
        sourceUrl,
        staging,
        {},
        onDownloadProgress,
        String(stagedSize)
      );
    } catch (e: any) {
      dlog(asset.id, `corrupt resume token (${e?.message ?? String(e)}) — starting from zero`);
      return undefined;
    }
  }

  /**
   * Paused-but-resumable downloads, keyed by asset id. expo-file-system's
   * own docs: "When the app has been moved to the background, this
   * [progress] callback won't be fired until it's moved to the foreground"
   * — so backgrounding looks identical to a truly stalled connection from
   * downloadCatalogModel's inactivity timer's point of view, and the timer
   * correctly fires. The fix isn't to stop detecting that (a genuinely dead
   * connection should still surface an error) — it's to make what happens
   * next cheap: pause (keep the partial bytes + resume token) instead of
   * cancel-and-delete, so a retry continues from here instead of
   * restarting a multi-GB download from 0%.
   *
   * D-01 (auditoría 2026-12-19): this map holds only the CURRENT
   * attempt's resumable, as the handle signalCancelDownload cancels by.
   * A later attempt never resumes through this map: it rebuilds its
   * resumable from the persisted token with its own progress callback
   * (restorePausedResumable). Reusing the previous attempt's resumable
   * also reused its callback closure, whose inactivity timer belonged
   * to the dead attempt, so every retry was re-paused after 60 s.
   */
  private pausedDownloads = new Map<string, FileSystem.DownloadResumable>();

  /**
   * A file that exists but doesn't match the catalog's expected size is
   * treated as NOT present rather than a false "present" — this is what
   * an interrupted/truncated download looks like (e.g. the app
   * backgrounded or network dropped mid-transfer), and llama.cpp fails
   * to load such a file with a generic, unhelpful error. Catching this
   * here means the UI correctly offers "Download"/"Retry" instead of
   * showing a green "Downloaded" badge for a file that will fail the
   * moment it's used.
   */
  /**
   * Whether an asset is honestly installed. "Installed" means: the file is
   * at its final path AND it passes the integrity trust gate
   * (modelTrust.checkModelTrust): size matches the catalog, the catalog
   * declares a SHA-256, and either the journal records a verified install
   * of exactly these bytes with an unchanged mtime, or the bytes verify
   * right now. Anything else — missing file, size mismatch, no/invalid
   * journal, rewritten file, checksum mismatch — is NOT present.
   *
   * Never throws for untrusted files: it returns present=false.
   *
   * Reversa 0.1.102 (orden del dueño, 2026-11-15): la puerta vuelve a
   * su forma de la 0.1.98 — cuando el veredicto manda borrar
   * (deleteFile), statusOf borra el archivo y limpia el registro,
   * como hizo siempre hasta la 0.1.98. La forma intermedia de T-09
   * (F-10: «una consulta no destruye», el archivo corrupto quedaba en
   * disco hasta que una descarga lo reemplazara) se retiró con el
   * resto de la maquinaria de esa era en la reversa de la carga; la
   * promoción de la descarga conserva además su borrado del destino
   * tras verificar el staging, así que ninguna vía deja bytes no
   * fiables en la ruta final.
   */
  async statusOf(asset: CatalogModel): Promise<AssetStatus> {
    await this.ensureReconciled();
    const verdict = await checkModelTrust(asset);
    if (verdict.trusted) {
      return { asset, present: true, sizeOnDiskBytes: verdict.sizeOnDiskBytes, checksumOk: true };
    }
    if (verdict.outdated) {
      // Never deleted here: offline it may be the only copy of the emergency
      // numbers. A new download replaces it only after verification.
      return { asset, present: false, sizeOnDiskBytes: verdict.sizeOnDiskBytes, checksumOk: null, outdated: true };
    }
    if (verdict.deleteFile) {
      dlog(asset.id, `statusOf(): deleting untrusted file (${verdict.reason})`);
      await FileSystem.deleteAsync(assetPath(asset), { idempotent: true }).catch(() => {});
      await clearInstallRecord(asset.id);
      return { asset, present: false, sizeOnDiskBytes: 0, checksumOk: false };
    }
    return { asset, present: false, sizeOnDiskBytes: 0, checksumOk: null };
  }

  /**
   * Inference-path gate: resolves only when the asset's file is proven to
   * be the verified bytes (see modelTrust). Throws ModelNotTrustedError
   * otherwise — a file merely existing at the expected path is NEVER
   * enough to reach inference.
   */
  async assertTrustedForLoad(asset: CatalogModel): Promise<void> {
    await assertTrustedModelFile(asset);
  }

  /**
   * 0.1.92 (auditoría del paquete 0.1.91, anexo B «observado y no
   * curado»): era un Promise.all sobre statusOf, así que UNA
   * comprobación que lanzara (un archivo que no se deja leer, el
   * diario ilegible) dejaba a la pantalla sin el estado de TODOS los
   * modelos: ninguna tarjeta se actualizaba. Ahora cada modelo responde
   * por sí mismo: el que no se pudo comprobar cuenta como «no presente,
   * sin veredicto» (checksumOk null: nunca presente por error, nunca
   * borrado) y los demás conservan el suyo.
   */
  async statusAll(): Promise<AssetStatus[]> {
    return Promise.all(
      this.catalog.map((a) =>
        this.statusOf(a).catch((e): AssetStatus => {
          dlog(a.id, `statusAll(): status check threw — reported as not present, no verdict (${e})`);
          return { asset: a, present: false, sizeOnDiskBytes: 0, checksumOk: null };
        })
      )
    );
  }

  /**
   * Verifies a file's SHA-256 against the asset's expected hash. Streams
   * the file's RAW BYTES in ~1 MiB chunks (position/length reads) with
   * O(chunk) peak memory — never the whole file in the JS heap. Reports
   * progress per chunk and honors an AbortSignal (throws DownloadFailure
   * "cancelled"; the file is left untouched).
   *
   * Fail-closed: an asset WITHOUT an expected SHA-256 THROWS instead of
   * returning true. "No hash declared" must never read as "verified" —
   * that was the weaker second path (since removed). Callers that want a
   * non-throwing verdict use checkModelTrust() instead.
   *
   * T-005: the file must be hashed as bytes, not as the base64 string
   * itself — hashing the base64 text produces a different digest for every
   * file, so verification used to fail deterministically.
   */
  async verifyChecksum(
    asset: Pick<CatalogModel, "filename" | "sha256"> & { id?: string },
    opts?: VerifyOptions
  ): Promise<boolean> {
    if (!asset.sha256) {
      throw new Error(
        `verifyChecksum(${asset.id ?? asset.filename}): asset declares no expected SHA-256 — refusing to "verify" without integrity metadata`
      );
    }
    const path = opts?.filePath ?? assetPath(asset);
    const digest = await sha256OfFile(path, {
      signal: opts?.signal,
      onProgress: opts?.onProgress,
      assetId: asset.id,
      filename: asset.filename,
    }).catch((e) => {
      // A missing/empty/unreadable file can never match a declared checksum.
      if (e instanceof DownloadFailure) throw e;
      return null;
    });
    if (digest === null) return false;
    return sameSha(digest, asset.sha256);
  }

  /**
   * Installs a bundled model from the APK's compiled assets into the
   * document directory, if not already trusted. No network access.
   * Idempotent — safe to call on every launch.
   *
   * Integrity: the copied bytes get the SAME SHA-256 guarantee as a
   * download. Size is checked first (a short copy is deleted, never
   * trusted); then the destination file is hash-verified BEFORE the
   * install is journaled. A corrupt bundled artifact is deleted and the
   * install fails closed — it is never marked installed, never preserved.
   * There is no weaker second integrity path for bundled assets.
   */
  async installBundled(asset: CatalogModel, assetSubdir = "models"): Promise<void> {
    const status = await this.statusOf(asset);
    if (status.present && status.sizeOnDiskBytes === asset.sizeBytes) return;

    if (!asset.sha256) {
      throw new Error(
        `Bundled asset ${asset.id} declares no expected SHA-256 — refusing to install without integrity metadata`
      );
    }
    // 0.1.95: los packs de primer arranque viajan en assets/packs/ del APK
    // (plugins/withBundledPacks.js); los modelos, en assets/models/.
    const assetSubPath = `${assetSubdir}/${asset.filename.split("/").pop()}`;
    const destPath = assetPath(asset);
    const writtenBytes = await copyBundledAssetToFile(assetSubPath, destPath);

    if (writtenBytes !== asset.sizeBytes) {
      await FileSystem.deleteAsync(destPath, { idempotent: true }).catch(() => {});
      await recordInstall(asset.id, {
        status: "failed",
        sizeBytes: asset.sizeBytes,
        sha256: asset.sha256,
        failureCode: "bundled-size-mismatch",
        failureKind: "permanent",
        bytesWritten: writtenBytes,
      });
      throw new Error(
        `Bundled asset ${asset.id} size mismatch after copy: expected ${asset.sizeBytes}, got ${writtenBytes} (partial copy deleted, never trusted)`
      );
    }
    await recordInstall(asset.id, {
      status: "verifying",
      sizeBytes: asset.sizeBytes,
      sha256: asset.sha256,
      bytesWritten: writtenBytes,
    });
    const digest = await sha256OfFile(destPath, { assetId: asset.id }).catch(() => null);
    if (!sameSha(digest, asset.sha256)) {
      await FileSystem.deleteAsync(destPath, { idempotent: true }).catch(() => {});
      await recordInstall(asset.id, {
        status: "failed",
        sizeBytes: asset.sizeBytes,
        sha256: asset.sha256,
        failureCode: "bundled-checksum-mismatch",
        failureKind: "permanent",
        bytesWritten: writtenBytes,
      });
      throw new Error(
        `Bundled asset ${asset.id} failed SHA-256 verification after copy (corrupt artifact deleted, never marked installed)`
      );
    }
    dlog(asset.id, "sha256 verified on bundled copy");
    await recordInstall(asset.id, {
      status: "installed",
      sizeBytes: asset.sizeBytes,
      sha256: asset.sha256,
      mtimeMs: (await currentMtimeMs(destPath)) ?? undefined,
    });
  }

  /**
   * Instala un fichero que una computadora mandó por el cable (usbImport.ts).
   * `take` lo copia comprobando la huella del catálogo y solo lo pone en su
   * sitio si es esa (BundledAssetsCore.copy): lo que hubiera antes con ese
   * nombre sigue ahí si no lo es. Aquí se apunta como instalado y verificado.
   */
  async installFromUsb(asset: CatalogModel, take: (destination: string, sha256: string) => Promise<number>): Promise<void> {
    if (!asset.sha256) throw new Error(`${asset.id} declares no expected SHA-256`);
    // DN-5: la reconciliación (que borra el `.part` de una copia muerta) va
    // antes de copiar, y un reintento empieza sin el `.part` del anterior;
    // si esta copia falla, tampoco se queda.
    await ensureInstallReconciled(this.catalog);
    const destPath = assetPath(asset);
    const part = nativeCopyPartFor(asset);
    await FileSystem.deleteAsync(part, { idempotent: true }).catch(() => {}); // silencio-justificado: la copia nativa lo borra igual antes de escribir
    let written: number;
    try {
      written = await take(destPath, asset.sha256);
    } finally {
      await FileSystem.deleteAsync(part, { idempotent: true }).catch(() => {}); // silencio-justificado: limpieza de mejor esfuerzo; la reconciliación del arranque lo vuelve a mirar
    }
    if (written !== asset.sizeBytes) throw new Error(`${asset.id}: ${written} bytes, expected ${asset.sizeBytes}`);
    await recordInstall(asset.id, {
      status: "installed",
      sizeBytes: asset.sizeBytes,
      sha256: asset.sha256,
      mtimeMs: (await currentMtimeMs(destPath)) ?? undefined,
    });
  }

  async installAllBundled(): Promise<void> {
    const bundled = this.catalog.filter((m) => m.bundled);
    for (const asset of bundled) {
      await this.installBundled(asset);
    }
  }

  /**
   * Escape hatch for a download that's stuck with no error at all — no
   * progress, no failure, `pausedDownloads` possibly holding a resumable
   * whose underlying transfer nothing is actually driving forward anymore
   * (e.g. a stale reference left over from a dev Fast Refresh mid-download,
   * or a native task that silently stopped calling back). Unlike the
   * timeout/backgrounding path, this doesn't wait for anything to detect
   * the stall — it's user-triggered.
   *
   * Split into two steps (signal, then delete) rather than one, because
   * `pauseAsync()` resolving only means cancellation was *requested* — the
   * native write loop notices `isPausing` and stops on its next iteration,
   * which is asynchronous and not awaited by pause() itself. Deleting the
   * file and starting a new download immediately after signalling cancel
   * (as an earlier version of this method did) raced the old, now-orphaned
   * writer: if its stream happened to close *after* the new download
   * finished, it silently truncated the file right back down — the new
   * download would verify as `0 bytes` despite having fully completed.
   * Callers MUST await the corresponding downloadCatalogModel() promise's
   * settlement between calling signalCancelDownload and
   * deletePartialDownload (see downloadManager.restartDownload) so the old
   * writer is actually gone before the file is touched again.
   */
  async signalCancelDownload(asset: CatalogModel): Promise<void> {
    const active = this.pausedDownloads.get(asset.id);
    dlog(asset.id, `signalCancelDownload() called, had a tracked resumable: ${!!active}`);
    if (active) {
      await active.pauseAsync().catch(() => {});
      this.pausedDownloads.delete(asset.id);
    }
  }

  /**
   * Deletes the staging file (and any resume token) for an asset. Never
   * touches the final installed path — a failed download must not destroy
   * a previously valid install.
   */
  async deletePartialDownload(asset: CatalogModel): Promise<void> {
    dlog(asset.id, "deletePartialDownload() called");
    downloadsOwningFile.delete(asset.id);
    await FileSystem.deleteAsync(stagingPathFor(asset), { idempotent: true }).catch(() => {});
    await FileSystem.deleteAsync(resumeTokenPathFor(asset), { idempotent: true }).catch(() => {});
    // DN-7: la instantánea de una reanudación que el sistema cortó.
    await FileSystem.deleteAsync(resumeSnapshotPathFor(asset), { idempotent: true }).catch(() => {}); // silencio-justificado: limpieza de mejor esfuerzo; la reconciliación del arranque la vuelve a mirar
  }

  /**
   * Downloads an optional (non-bundled) catalog model. Network access
   * happens ONLY here, and only when explicitly invoked (a user tap in
   * ModelSetupScreen) — never automatically and never during chat/inference.
   * Verifies the downloaded size matches the catalog entry; deletes and
   * throws on mismatch rather than leaving a truncated/corrupt file.
   */
  /**
   * Downloads a catalog model with the full reliability pipeline:
   *
   *   pre-flight storage check (fail BEFORE any network I/O)
   *     → transfer to STAGING path (never the final path)
   *     → size check on staging
   *     → SHA-256 verification of staging (ALL assets, streaming)
   *     → atomic promote (rename) staging → final path
   *     → journal "installed"
   *
   * Every transition is journaled, so a crash at any point is
   * reconstructible on the next launch (see reconcileInstallState): the
   * final path is only ever written by the atomic rename, which means a
   * crash can never leave NIDO believing a partial/unverified file is an
   * installed model.
   *
   * Failure honesty:
   * - "stalled" (inactivity timeout): the transfer is PAUSED, the partial
   *   staging file is kept, and retry genuinely resumes where it stopped
   *   (canResume=true) — within this process lifetime.
   * - "connectionLost" (transfer threw, e.g. the connection dropped):
   *   the partial staging file is kept, the journal records "paused" and
   *   retry genuinely resumes where it stopped (canResume=true) — D-02.
   * - "interrupted" (transfer threw with nothing resumable left): the
   *   staging file is deleted and retry restarts from zero
   *   (canResume=false) — the message says so.
   * - "insufficientStorage": local resource failure, never labeled a
   *   network error; previously valid installs are untouched.
   * - Size/SHA-256 mismatch: staging is deleted, never promoted.
   *
   * Network access happens ONLY here, and only when explicitly invoked —
   * never automatically and never during chat/inference.
   */
  async downloadCatalogModel(
    asset: CatalogModel,
    onProgress?: (p: DownloadProgress) => void
  ): Promise<void> {
    // T-09 (P-03): one download per asset across ALL ModelManager
    // instances — a concurrent second call joins the in-flight
    // transfer instead of racing it on the same staging path. The
    // registration happens synchronously, before any await, so two
    // calls issued in the same tick cannot both slip through.
    const inFlight = catalogDownloadsInFlight.get(asset.id);
    if (inFlight) {
      dlog(asset.id, "download already in flight — joining it instead of starting a second transfer");
      return inFlight;
    }
    const promise = this.downloadCatalogModelInner(asset, onProgress);
    catalogDownloadsInFlight.set(asset.id, promise);
    try {
      await promise;
    } catch (e) {
      // D-04: the inner registered this download in
      // downloadsOwningFile inside its storage-admission section.
      // An exit that leaves nothing resumable behind — a refusal, a
      // permanent failure, an unexpected throw — must release the
      // reservation here, because not every such path passes one of
      // the inner deletes. A resumable exit (stalled, connection
      // lost) keeps it: the partial on disk is still this download's
      // and its remaining bytes still claim space.
      if (!(e instanceof DownloadFailure && e.canResume)) {
        downloadsOwningFile.delete(asset.id);
      }
      throw e;
    } finally {
      if (catalogDownloadsInFlight.get(asset.id) === promise) {
        catalogDownloadsInFlight.delete(asset.id);
      }
    }
  }

  private async downloadCatalogModelInner(
    asset: CatalogModel,
    onProgress?: (p: DownloadProgress) => void
  ): Promise<void> {
    // (Ownership registration happens inside the serialized
    // storage-admission section below — see withStorageGate. The
    // outer wrapper releases the entry on any exit that leaves
    // nothing resumable.)
    // Reconstruct honest state after a crash BEFORE touching anything.
    await this.ensureReconciled();

    // Meta #1 (blast radius / rollback): snapshot the pre-download journal.
    // A failed (re-)download must never clobber a previously valid install:
    // the final file is only ever replaced by the atomic promote AFTER
    // verification, so on any failure path the previous bytes are provably
    // untouched — the failure recorder below restores the "installed"
    // record instead of writing "failed".
    const previousRecord = await getInstallRecord(asset.id);
    const previousInstall =
      previousRecord?.status === "installed" &&
      previousRecord.sizeBytes === asset.sizeBytes &&
      sameSha(previousRecord.sha256 ?? "", asset.sha256 ?? "")
        ? previousRecord
        : null;

    /**
     * Records a download failure — with rollback. If this download was a
     * re-attempt over a previously verified install, the final file was
     * never touched (only staging), so the honest journal state is still
     * "installed": restore it instead of writing "failed". Without this, a
     * single failed re-download would make the app forget a perfectly good
     * multi-GB install and force a full re-hash on the next trust check.
     */
    const recordFailedWithRollback = async (failure: DownloadFailure) => {
      if (previousInstall) {
        dlog(
          asset.id,
          `download failed (${failure.code}) but a previous verified install exists — ` +
            `restoring journal (rollback), final file untouched`
        );
        await recordInstall(asset.id, {
          status: "installed",
          sizeBytes: previousInstall.sizeBytes,
          sha256: previousInstall.sha256,
          mtimeMs: previousInstall.mtimeMs,
          bytesWritten: previousInstall.bytesWritten,
        });
        return;
      }
      await recordInstall(asset.id, {
        status: "failed",
        sizeBytes: asset.sizeBytes,
        sha256: asset.sha256,
        failureCode: failure.code,
        failureKind: failure.kind,
        bytesWritten: failure.bytesReceived,
      });
    };

    // R1 (2026-09-28): the immutable-source gate is contract-aware — see
    // sourceContractOf()/assertImmutableSourcePreDownload() in manifest.ts.
    // A Hugging Face / raw.githubusercontent branch-pointer URL without a
    // pinned revision must never silently reach the downloader (C/F2, kept);
    // a GitHub release asset is a published artifact — immutable by host
    // contract — so it needs no revision (R1); any other URL fails closed.
    // This runs BEFORE any journal record or network I/O, and it is the
    // SAME validation every catalog entry must pass — SetupWizard reaches
    // downloads only through this method.
    let source: ImmutableSourceGate;
    try {
      source = assertImmutableSourcePreDownload(asset);
    } catch (e) {
      const failure =
        e instanceof DownloadFailure
          ? e
          : new DownloadFailure({
              code: "unknownSourceContract",
              kind: "permanent",
              canResume: false,
              assetId: asset.id,
              bytesReceived: 0,
              bytesExpected: asset.sizeBytes,
              detail: `source gate threw non-DownloadFailure: ${String(e)}`,
            });
      await recordFailedWithRollback(failure);
      networkAudit.log({
        kind: "download_failed",
        endpoint: sanitizeEndpoint(asset.sourceUrl),
        assetId: asset.id,
        bytesExpected: asset.sizeBytes,
        bytesReceived: 0,
        error: failure.detail ?? failure.code,
      });
      throw failure;
    }

    const destPath = assetPath(asset);
    const stagingPath = stagingPathFor(asset);
    const destDir = destPath.substring(0, destPath.lastIndexOf("/"));
    await FileSystem.makeDirectoryAsync(destDir, { intermediates: true }).catch(() => {});

    // Record the attempt BEFORE network I/O: a crash from here on is
    // reconstructible from the journal, never a mystery file.
    await recordInstall(asset.id, {
      status: "downloading",
      sizeBytes: asset.sizeBytes,
      sha256: asset.sha256,
    });

    // Refuse before any network request if it wouldn't fit. Bytes already
    // staged for THIS asset are reusable (a resume continues them); other
    // in-flight downloads reserve their remaining size.
    const staged = await FileSystem.getInfoAsync(stagingPath).catch(() => null);
    const stagedBytes = staged?.exists && !staged.isDirectory ? staged.size ?? 0 : 0;
    // DN-1 (auditoría 2026-12-23): un parcial que se reanuda se protege
    // recortándolo, en nativo, al tamaño de ahora si el servidor contesta
    // con un error (ver más abajo, D-03). Sin duplicar nada en disco. Solo
    // un build sin el recorte nativo copia la instantánea `.next`, y solo
    // si cabe: si no, reanuda sin ella en vez de negarse.
    const resumablePartial = stagedBytes > 0 && stagedBytes < asset.sizeBytes;
    const canTruncate = resumablePartial && (await canTruncateFiles());
    // D-04: registration and the check run inside the serialized
    // admission section (withStorageGate, at the ownership map):
    // this download registers there and is then charged exactly
    // the reservations of the downloads admitted before it, in
    // start order — never its own, never a later one's.
    const { storage, freeDiskBytes, snapshotFits } = await withStorageGate(async () => {
      downloadsOwningFile.set(asset.id, asset);
      const others = [...downloadsOwningFile.values()].filter((m) => m.id !== asset.id);
      const freeDisk = await FileSystem.getFreeDiskStorageAsync().catch(() => null); // silencio-justificado: sin lectura de disco libre manda la pata de presupuesto
      // Another download reserves its REMAINING bytes — its full
      // size minus what it already staged. Its staged bytes are
      // real disk usage and already count inside usedBytes (the
      // exclusion set below removes only THIS download's files and
      // the others' final destinations), so reserving the full
      // size on top charged every staged byte twice; and until now
      // this figure fed only the 50 GiB budget leg, never the
      // free-disk leg, where two downloads admitted together could
      // jointly overrun the actual disk.
      const othersRemaining = await Promise.all(
        others.map(async (m) => {
          const info = await FileSystem.getInfoAsync(stagingPathFor(m)).catch(() => null); // silencio-justificado: si el stat del staging ajeno falla, su reserva se cobra entera (el lado conservador)
          const stagedOther = info?.exists && !info.isDirectory ? info.size ?? 0 : 0;
          return Math.max(m.sizeBytes - stagedOther, 0);
        }),
      );
      const input = {
        usedBytes: await measureUsedBytes(new Set([destPath, stagingPath, resumeSnapshotPathFor(asset), ...others.map(assetPath)])),
        reservedBytes: othersRemaining.reduce((sum, n) => sum + n, 0),
        downloadBytes: asset.sizeBytes,
        alreadyDownloadedBytes: stagedBytes,
        freeDiskBytes: freeDisk,
        budgetBytes: STORAGE_BUDGET_BYTES,
      };
      return {
        freeDiskBytes: freeDisk,
        // DN-1: la descarga se admite por lo que de verdad le falta. La
        // instantánea (F5-6) ya no se cobra a la puerta: con el recorte
        // nativo no existe, y sin él se copia solo si cabe también ella.
        storage: checkStorageForDownload(input),
        snapshotFits: resumablePartial && !canTruncate && checkStorageForDownload({ ...input, snapshotBytes: stagedBytes }).ok,
      };
    });
    dlog(asset.id, `storage check: ${storage.ok ? "ok" : storage.reason}, projected ${storage.projectedBytes} of ${STORAGE_BUDGET_BYTES} bytes`);
    if (!storage.ok) {
      const failure = new DownloadFailure({
        code: "insufficientStorage",
        kind: "resource",
        canResume: false,
        assetId: asset.id,
        bytesReceived: stagedBytes,
        bytesExpected: asset.sizeBytes,
        // DN-1: las cifras que se dicen son las que la puerta comprobó: el
        // espacio libre que pide (no solo lo que falta por bajar), o el
        // tope de NIDO y adónde llegaría.
        extraVars:
          storage.reason === "budget"
            ? { budgetBytes: STORAGE_BUDGET_BYTES, projectedBytes: storage.projectedBytes }
            : {
                neededBytes: storage.neededFreeBytes ?? Math.max(asset.sizeBytes - stagedBytes, 0) + FREE_SPACE_MARGIN_BYTES,
                ...(freeDiskBytes === null ? {} : { freeBytes: freeDiskBytes }),
              },
        detail: `pre-flight storage check failed (${storage.reason}): ${storage.message}`,
      });
      await recordFailedWithRollback(failure);
      networkAudit.log({
        kind: "download_failed",
        endpoint: sanitizeEndpoint(source.fetchUrl),
        assetId: asset.id,
        bytesExpected: asset.sizeBytes,
        bytesReceived: stagedBytes,
        error: failure.detail ?? failure.code,
      });
      throw failure;
    }

    // (Ownership was registered inside the admission section
    // above — there is deliberately no set here any more.)

    const freeBytesAtStart = await FileSystem.getFreeDiskStorageAsync().catch(() => -1);
    // NIDO privacy: the gate-validated fetch URL (revision-pinned for
    // branch-pointer contracts, the published release asset URL otherwise)
    // is what actually gets fetched, and every network request is recorded
    // in the audit log.
    const sourceUrl = source.fetchUrl;
    dlog(
      asset.id,
      `start — expected ${asset.sizeBytes} bytes, stagingPath=${stagingPath}, ` +
        `alreadyHasPausedResumable=${this.pausedDownloads.has(asset.id)}, sourceUrl=${sourceUrl}, ` +
        `freeDiskStorage=${freeBytesAtStart}`
    );

    // Inactivity timeout, not a flat deadline: a large model on a slow-but-
    // working connection can legitimately take many minutes, but zero
    // progress callbacks for this long means something stopped it —
    // either a genuinely dead connection, OR the app was backgrounded
    // (expo-file-system: progress callbacks "won't be fired until moved to
    // foreground"). Both look identical from here, so both are handled the
    // same way: pause (keep the staging bytes + resume token), not
    // cancel-and-delete. A subsequent call for the same asset — the Retry
    // button, or the auto-resume-on-foreground in SetupWizardScreen —
    // rebuilds the resumable from the persisted token with its own fresh
    // progress callback and continues from where it left off instead of
    // restarting a multi-GB download from 0% (D-01: the in-memory
    // resumable itself is never reused across attempts).
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let downloadResumable: FileSystem.DownloadResumable;
    let lastProgressLogAt = 0;
    let progressCallbackCount = 0;
    // Honest byte accounting for failure paths: the last progress callback's
    // count is the ground truth for "how far did we get", and every
    // DownloadFailure below reports it (instead of the old hardcoded 0).
    let lastBytesWritten = stagedBytes;
    const resetInactivityTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timedOut = true;
        dlog(asset.id, `INACTIVITY TIMEOUT after ${this.inactivityTimeoutMs}ms with no progress callback — pausing`);
        downloadResumable.pauseAsync().catch(() => {});
      }, this.inactivityTimeoutMs);
    };

    // Frente B (0.1.141): a body that would end past the catalog size can
    // never be this model. expo reports totalBytesExpectedToWrite as the
    // response length plus the resume offset, so a server that ignores the
    // Range header (answering 200 with the whole file) shows up on the very
    // first progress event as offset + full size. The transfer is stopped
    // there instead of downloading the whole model again only to fail the
    // size check at the end.
    let oversize = false;
    // Auditoría de la casa sobre la 0.1.146 (C-03): el token de
    // reanudación se escribía solo al pausar. Si Android mataba la app a
    // mitad de una descarga de 1 GB, el siguiente arranque no tenía token
    // y la descarga volvía a cero. Ahora se escribe también durante la
    // transferencia, como mucho cada LIVE_TOKEN_INTERVAL_MS. El número que
    // lleva es orientativo: restorePausedResumable reanuda desde lo que el
    // archivo de staging REALMENTE contiene, y la verificación final de
    // tamaño y SHA-256 decide igual que siempre.
    let lastLiveTokenAt = 0;
    let liveTokenWriting = false;
    const writeLiveToken = (bytes: number) => {
      if (liveTokenWriting) return;
      liveTokenWriting = true;
      const token = {
        fileUri: stagingPath,
        resumeData: String(bytes),
        nidoBinding: { assetId: asset.id, sha256: asset.sha256, sizeBytes: asset.sizeBytes, fetchUrl: sourceUrl },
      };
      void FileSystem.writeAsStringAsync(resumeTokenPathFor(asset), JSON.stringify(token), {
        encoding: FileSystem.EncodingType.UTF8,
      })
        .catch((e: unknown) => dlog(asset.id, `live resume token not written (${e instanceof Error ? e.message : String(e)})`))
        .finally(() => {
          liveTokenWriting = false;
        });
    };
    const transferProgressCb = (data: {
      totalBytesWritten: number;
      totalBytesExpectedToWrite: number;
    }) => {
      if (
        !oversize &&
        (data.totalBytesWritten > asset.sizeBytes || data.totalBytesExpectedToWrite > asset.sizeBytes)
      ) {
        oversize = true;
        clearTimeout(timer);
        dlog(
          asset.id,
          `OVERSIZE: progress ${data.totalBytesWritten}/${data.totalBytesExpectedToWrite} exceeds the ${asset.sizeBytes} expected — stopping`
        );
        downloadResumable?.pauseAsync().catch(() => {});
        return;
      }
      if (oversize) return;
      resetInactivityTimer();
      progressCallbackCount++;
      lastBytesWritten = data.totalBytesWritten;
      const now = Date.now();
      if (data.totalBytesWritten > 0 && now - lastLiveTokenAt >= LIVE_TOKEN_INTERVAL_MS) {
        lastLiveTokenAt = now;
        writeLiveToken(data.totalBytesWritten);
      }
      if (now - lastProgressLogAt >= DOWNLOAD_PROGRESS_LOG_INTERVAL_MS) {
        lastProgressLogAt = now;
        const pct = data.totalBytesExpectedToWrite > 0
          ? ((data.totalBytesWritten / data.totalBytesExpectedToWrite) * 100).toFixed(1)
          : "?";
        dlog(asset.id, `progress: ${data.totalBytesWritten}/${data.totalBytesExpectedToWrite} bytes (${pct}%), callback #${progressCallbackCount}`);
      }
      onProgress?.({
        totalBytesWritten: data.totalBytesWritten,
        totalBytesExpectedToWrite: data.totalBytesExpectedToWrite,
        phase: "downloading",
      });
    };
    // D-01 (auditoría 2026-12-19): the resumable is NEVER reused from
    // memory across attempts. The previous attempt's resumable carries
    // the previous attempt's progress callback — a closure over THAT
    // attempt's inactivity timer — so on a retry the bytes flowed but
    // the new attempt's timer was never re-armed, and every retry was
    // re-paused 60 s in even on a healthy network (the retry could
    // never finish a model larger than a minute's worth of download).
    // The resumable is always rebuilt from the persisted token with
    // THIS attempt's callback; restorePausedResumable resumes from the
    // staging file's real size, so nothing already downloaded is lost.
    // pausedDownloads now only holds the CURRENT attempt's resumable,
    // as the handle signalCancelDownload cancels by.
    const resuming = await this.restorePausedResumable(asset, sourceUrl, transferProgressCb);
    dlog(
      asset.id,
      resuming
        ? "resuming from a previously paused DownloadResumable (genuine byte-range resume)"
        : "starting a fresh downloadAsync() from zero"
    );
    const endpoint = sanitizeEndpoint(sourceUrl);
    const auditFail = (error: string, bytesReceived: number) =>
      networkAudit.log({
        kind: "download_failed",
        endpoint,
        assetId: asset.id,
        bytesExpected: asset.sizeBytes,
        bytesReceived,
        error,
      });
    // Meta #1: every failure in the download body rolls back to the previous
    // verified install when one exists (see recordFailedWithRollback).
    const recordFailed = (failure: DownloadFailure) => recordFailedWithRollback(failure);
    networkAudit.log({
      kind: "download_start",
      endpoint,
      assetId: asset.id,
      bytesExpected: asset.sizeBytes,
      bytesReceived: stagedBytes,
    });
    // Persist the resumable's resume data so a LATER attempt — including one
    // after the app was killed — can genuinely resume instead of restarting
    // from zero. Best-effort: if it fails, the retry restarts from zero and
    // says so (the journal stays "paused" only while the token is on disk;
    // reconcile() discards paused-without-token as a dead attempt).
    // Returns whether the token actually landed: the cut branch (N-5)
    // decides its resume promise on that result instead of assuming it.
    const persistResumeToken = async (resumable: FileSystem.DownloadResumable): Promise<boolean> => {
      try {
        const savable = resumable.savable();
        if (savable && typeof savable.resumeData === "string" && savable.resumeData.length > 0) {
          // T-09 (F-06): bind the token to THIS catalog entry's identity.
          // restorePausedResumable refuses a token whose binding does not
          // match the entry asking to resume, so staged bytes from a
          // different asset (or from an older catalog revision of this
          // one) can never be spliced onto this download. The stored
          // url/options fields are kept only because expo's savable shape
          // carries them; the restore path ignores them (F-01).
          const bound = {
            ...savable,
            nidoBinding: {
              assetId: asset.id,
              sha256: asset.sha256,
              sizeBytes: asset.sizeBytes,
              fetchUrl: sourceUrl,
            },
          };
          await FileSystem.writeAsStringAsync(
            resumeTokenPathFor(asset),
            JSON.stringify(bound),
            { encoding: FileSystem.EncodingType.UTF8 }
          );
          dlog(asset.id, "resume token persisted — a later attempt can genuinely resume");
          return true;
        } else {
          dlog(asset.id, "savable() returned no resume data — a retry will restart from zero");
          return false;
        }
      } catch (e: any) {
        dlog(
          asset.id,
          `could not persist resume token (${e?.message ?? String(e)}) — a retry will restart from zero`
        );
        return false;
      }
    };
    downloadResumable =
      resuming ?? FileSystem.createDownloadResumable(sourceUrl, stagingPath, {}, transferProgressCb);
    this.pausedDownloads.set(asset.id, downloadResumable);
    resetInactivityTimer();

    // Frente B (0.1.141): the staging file already holds every byte (the
    // app died after the last byte landed but before verification). A
    // resume would ask for `bytes=<size>-`, which a server answers 416, and
    // that used to delete a complete file. Go straight to the size and
    // SHA-256 checks below instead: they decide, as for any download.
    const stagedComplete = !!resuming && stagedBytes === asset.sizeBytes;
    if (stagedComplete) dlog(asset.id, "staging already holds the full size — verifying without a request");

    // D-03 (auditoría 2026-12-19): snapshot of the good partial
    // before a resume touches it. A resume that RESOLVES with a
    // non-200/206 status has already had the error body appended
    // to the staging file by the native layer — the partial is
    // contaminated at the tail — and the old branch deleted the
    // whole staging, good bytes included, so a 404 at 99% cost
    // the whole download. The snapshot (a plain copy next to the
    // staging, `.next`) holds the good prefix for the length of
    // the attempt: a bad status restores it by rename, any other
    // outcome discards it. Only a resume with bytes already
    // staged needs one — a fresh download's staging holds nothing
    // worth saving — and if the copy itself fails the download
    // proceeds without it, back to the old behavior exactly
    // (resumeSnapshotTaken stays false). The truncation
    // alternative needs an API the legacy filesystem does not
    // have; the copy is native and one-off per resume attempt.
    const resumeSnapshotPath = resumeSnapshotPathFor(asset);
    let resumeSnapshotTaken = false;
    // DN-1: con el recorte nativo no se copia nada; el tamaño verificado
    // de ahora (stagedBytes) basta para deshacer un cuerpo de error.
    const truncateOnBadStatus = !!resuming && !stagedComplete && stagedBytes > 0 && canTruncate;
    if (truncateOnBadStatus) dlog(asset.id, `resume guard: truncate back to ${stagedBytes} bytes on an error status (no copy)`);
    else if (resuming && !stagedComplete && stagedBytes > 0 && !snapshotFits) {
      dlog(asset.id, "resume guard: no room for a snapshot copy and no native truncate — resuming without one");
    } else if (resuming && !stagedComplete && stagedBytes > 0) {
      try {
        await FileSystem.copyAsync({ from: stagingPath, to: resumeSnapshotPath });
      } catch {
        // silencio-justificado: sin copia no hay instantánea y manda la vía vieja (también si la API no existe en esta superficie)
      }
      const snapInfo = await FileSystem.getInfoAsync(resumeSnapshotPath).catch(() => null); // silencio-justificado: sin stat no hay instantánea válida y manda la vía vieja
      resumeSnapshotTaken = !!snapInfo?.exists && !snapInfo.isDirectory && (snapInfo.size ?? 0) === stagedBytes;
      if (resumeSnapshotTaken) dlog(asset.id, `resume snapshot taken (${stagedBytes} bytes)`);
    }
    const discardResumeSnapshot = async () => {
      if (resumeSnapshotTaken) {
        resumeSnapshotTaken = false;
        await FileSystem.deleteAsync(resumeSnapshotPath, { idempotent: true }).catch(() => {}); // silencio-justificado: limpieza de mejor esfuerzo de la instantánea
      }
    };
    const discardOversize = async (): Promise<never> => {
      this.pausedDownloads.delete(asset.id);
      downloadsOwningFile.delete(asset.id);
      await discardResumeSnapshot();
      await FileSystem.deleteAsync(stagingPath, { idempotent: true }).catch(() => {});
      await FileSystem.deleteAsync(resumeTokenPathFor(asset), { idempotent: true }).catch(() => {});
      const failure = new DownloadFailure({
        code: "interrupted",
        kind: "transient",
        canResume: false,
        assetId: asset.id,
        bytesReceived: lastBytesWritten,
        bytesExpected: asset.sizeBytes,
        detail: `server body would exceed the expected ${asset.sizeBytes} bytes (range ignored or another file) — partial discarded, a retry restarts from zero`,
      });
      await recordFailed(failure);
      auditFail(failure.detail ?? failure.code, lastBytesWritten);
      throw failure;
    };

    let result: FileSystem.FileSystemDownloadResult | undefined;
    try {
      result = stagedComplete
        ? ({ uri: stagingPath, status: 206, headers: {}, mimeType: null } as FileSystem.FileSystemDownloadResult)
        : await (resuming ? downloadResumable.resumeAsync() : downloadResumable.downloadAsync());
      dlog(
        asset.id,
        `${resuming ? "resumeAsync" : "downloadAsync"}() resolved — ` +
          `result=${result ? `{uri: ${result.uri}, status: ${result.status}}` : "undefined"}, ` +
          `total progress callbacks received: ${progressCallbackCount}`
      );
    } catch (e: any) {
      clearTimeout(timer);
      // D-03: the transfer threw — whatever partial the staging
      // holds now is the genuine one (the D-02 premise), so the
      // pre-resume snapshot is stale and goes away on every
      // throw path below.
      await discardResumeSnapshot();
      const rawMessage = e?.message ?? String(e);
      dlog(asset.id, `${resuming ? "resumeAsync" : "downloadAsync"}() THREW: ${rawMessage} (timedOut=${timedOut})`);
      if (oversize) await discardOversize();
      if (timedOut) {
        // Paused, not deleted — stays in pausedDownloads for the next call
        // to pick up, so canResume=true and the user message honestly says
        // the retry resumes where it stopped.
        const failure = new DownloadFailure({
          code: "stalled",
          kind: "transient",
          canResume: true,
          assetId: asset.id,
          bytesReceived: lastBytesWritten,
          bytesExpected: asset.sizeBytes,
          extraVars: { seconds: this.inactivityTimeoutMs / 1000 },
          detail: `stalled (no progress for ${this.inactivityTimeoutMs / 1000}s) at ${lastBytesWritten}/${asset.sizeBytes} bytes`,
        });
        await recordInstall(asset.id, {
          status: "paused",
          sizeBytes: asset.sizeBytes,
          sha256: asset.sha256,
          bytesWritten: lastBytesWritten,
        });
        // SP2-D02-N2 reconciliado con D-04 (dirimación de la casa
        // sobre la auditoría combinada): pausar NO suelta la reserva
        // de almacenamiento. Una descarga pausada y reanudable
        // conserva su reserva — lo que le queda por escribir sigue
        // reclamando el disco — y una descarga nueva no puede ocupar
        // ese espacio. La reserva se suelta al cancelar o descartar
        // (deletePartialDownload, deleteModel) o al terminar, no al
        // pausar. Los bytes ya en staging cuentan además por la
        // medición de uso real, que lee su tamaño en disco.
          await persistResumeToken(downloadResumable);
        auditFail(failure.detail ?? failure.code, lastBytesWritten);
        throw failure;
      }
      if (/enospc|no space left|insufficient storage|disk full/i.test(rawMessage)) {
        // The phone ran out of space mid-transfer. This is a LOCAL
        // RESOURCE failure, not a network problem — classify it honestly.
        // Previously valid installs are untouched (we only ever wrote to
        // staging).
        // F5-4 (auditoría adversaria 2026-12-21): esta rama BORRABA todo
        // el staging, mientras el resto de fallos (corte de red,
        // estancamiento) conservan el parcial con su token. El parcial
        // que el disco alcanzó a escribir es válido: se conserva como
        // pausa reanudable, con el mensaje clasificado de disco lleno —
        // la persona libera espacio y el reintento continúa donde iba,
        // no desde cero. Solo si no queda parcial aprovechable o ningún
        // token lo respalda (N-5) corre la vía vieja de descarte.
        const enospcInfo = await FileSystem.getInfoAsync(stagingPath).catch(() => null); // silencio-justificado: si el stat falla no hay parcial aprovechable y manda la vía de descarte de abajo
        const enospcStaged =
          enospcInfo?.exists && !enospcInfo.isDirectory ? enospcInfo.size ?? 0 : 0;
        if (enospcStaged > 0 && enospcStaged <= asset.sizeBytes) {
          const tokenPersisted = await persistResumeToken(downloadResumable);
          const tokenInfo = tokenPersisted
            ? null
            : await FileSystem.getInfoAsync(resumeTokenPathFor(asset)).catch(() => null); // silencio-justificado: sin token legible no hay respaldo y manda la vía de descarte de abajo
          if (tokenPersisted || (tokenInfo?.exists ?? false)) {
            const failure = new DownloadFailure({
              code: "insufficientStorage",
              kind: "resource",
              canResume: true,
              assetId: asset.id,
              bytesReceived: enospcStaged,
              bytesExpected: asset.sizeBytes,
              // DN-1: lo que hará falta libre para reanudar, margen incluido.
              extraVars: {
                neededBytes: Math.max(asset.sizeBytes - enospcStaged, 0) + FREE_SPACE_MARGIN_BYTES,
              },
              detail: `disk filled mid-download: ${rawMessage} — partial kept at ${enospcStaged}/${asset.sizeBytes} bytes, free up space and the retry resumes`,
            });
            await recordInstall(asset.id, {
              status: "paused",
              sizeBytes: asset.sizeBytes,
              sha256: asset.sha256,
              bytesWritten: enospcStaged,
            });
            // Como en las demás pausas reanudables (SP2-D02-N2/D-04):
            // la reserva de almacenamiento se conserva, no se suelta.
            auditFail(failure.detail ?? failure.code, enospcStaged);
            throw failure;
          }
          dlog(asset.id, "ENOSPC partial on disk but no resume token backs it — the discard path below decides (N-5)");
        }
        this.pausedDownloads.delete(asset.id);
        downloadsOwningFile.delete(asset.id);
        await FileSystem.deleteAsync(stagingPath, { idempotent: true }).catch(() => {});
        const failure = new DownloadFailure({
          code: "insufficientStorage",
          kind: "resource",
          canResume: false,
          assetId: asset.id,
          bytesReceived: lastBytesWritten,
          bytesExpected: asset.sizeBytes,
          extraVars: {
            // Se empieza de cero: hace falta el fichero entero más el margen.
            neededBytes: asset.sizeBytes + FREE_SPACE_MARGIN_BYTES,
          },
          detail: `disk filled mid-download: ${rawMessage}`,
        });
        await recordFailed(failure);
        auditFail(failure.detail ?? failure.code, lastBytesWritten);
        throw failure;
      }
      if (isLocalWriteFailure(rawMessage)) {
        // SP2-D02-N1: a LOCAL failure (staging write, native module,
        // permissions) is not a dropped connection, even when it
        // leaves a usable partial behind. Labelling it
        // connectionLost with canResume=true blamed the network and
        // the retry ran into the same local cause without advancing.
        // Like ENOSPC above, it is classified for what it is and
        // takes the honest path: partial discarded, retry from zero.
        this.pausedDownloads.delete(asset.id);
        downloadsOwningFile.delete(asset.id);
        await FileSystem.deleteAsync(stagingPath, { idempotent: true }).catch(() => {}); // silencio-justificado: limpieza de mejor esfuerzo; el fallo ya va clasificado y reportado en el DownloadFailure de abajo
        const failure = new DownloadFailure({
          code: "interrupted",
          kind: "transient",
          canResume: false,
          assetId: asset.id,
          bytesReceived: lastBytesWritten,
          bytesExpected: asset.sizeBytes,
          detail: `local failure mid-download, not a connection problem (${rawMessage}) — partial discarded, a retry restarts from zero`,
        });
        await recordFailed(failure);
        auditFail(failure.detail ?? failure.code, lastBytesWritten);
        throw failure;
      }
      // D-02 (auditoría 2026-12-19): the transfer threw — the classic
      // mid-download connection drop. This catch used to delete the
      // staging file unconditionally, throwing away every byte already
      // downloaded on exactly the failure a phone on a flaky network
      // hits most. Now the staging file itself decides: if it holds a
      // partial prefix of the expected size, the failure is a resumable
      // pause, handled exactly like the stalled path above (bytes kept,
      // journal "paused", resume token persisted) under the honest code
      // "connectionLost". Only when nothing usable remains (no staging
      // file, an empty one, or more bytes than the model can have) does
      // the old path below run.
      const stagingInfo = await FileSystem.getInfoAsync(stagingPath).catch(() => null); // silencio-justificado: si el stat falla no hay parcial aprovechable y manda la vía de borrado de abajo
      const stagedNow =
        stagingInfo?.exists && !stagingInfo.isDirectory ? stagingInfo.size ?? 0 : 0;
      if (stagedNow > 0 && stagedNow <= asset.sizeBytes) {
        // N-5: the resume promise needs a token backing it — the live
        // token written during the transfer, or the one this branch
        // persists right now. When neither landed (the drop came
        // before the first progress callback, with bytes already in
        // staging from the native buffer flush and savable() still
        // holding no resume data), promising "the retry resumes"
        // would be a lie: nobody can resume without resumeData, and
        // reconcile() discards a paused-without-token as a dead
        // attempt. In that case this branch does not run and the
        // honest interrupted path below decides (partial discarded,
        // canResume=false, the message says the retry starts over).
        const tokenPersisted = await persistResumeToken(downloadResumable);
        const tokenInfo = tokenPersisted
          ? null
          : await FileSystem.getInfoAsync(resumeTokenPathFor(asset)).catch(() => null); // silencio-justificado: sin token legible no hay respaldo y manda la vía honesta de abajo
        if (tokenPersisted || (tokenInfo?.exists ?? false)) {
          const failure = new DownloadFailure({
            code: "connectionLost",
            kind: "transient",
            canResume: true,
            assetId: asset.id,
            bytesReceived: stagedNow,
            bytesExpected: asset.sizeBytes,
            detail: `connection lost mid-download (${rawMessage}) at ${stagedNow}/${asset.sizeBytes} bytes — partial kept, retry resumes`,
          });
          await recordInstall(asset.id, {
            status: "paused",
            sizeBytes: asset.sizeBytes,
            sha256: asset.sha256,
            bytesWritten: stagedNow,
          });
          // SP2-D02-N2 reconciliado con D-04: esta pausa es
          // reanudable (hay token), así que la reserva se conserva;
          // ver la nota en la rama de estancamiento.
          auditFail(failure.detail ?? failure.code, stagedNow);
          throw failure;
        }
        dlog(asset.id, "partial on disk but no resume token backs it — the honest interrupted path below decides (N-5)");
      }
      this.pausedDownloads.delete(asset.id);
      downloadsOwningFile.delete(asset.id);
      await FileSystem.deleteAsync(stagingPath, { idempotent: true }).catch(() => {});
      // The staging file is deleted above, so a retry restarts from zero —
      // canResume=false, and the user message says exactly that. Never
      // claim "resume" here.
      const failure = new DownloadFailure({
        code: "interrupted",
        kind: "transient",
        canResume: false,
        assetId: asset.id,
        bytesReceived: lastBytesWritten,
        bytesExpected: asset.sizeBytes,
        detail: rawMessage,
      });
      await recordFailed(failure);
      auditFail(failure.detail ?? failure.code, lastBytesWritten);
      throw failure;
    } finally {
      clearTimeout(timer);
    }

    if (oversize) await discardOversize();
    if (!result) {
      // resolves to undefined on pause too, not just cancel — same
      // stalled/paused case as the throw path above, just via the resolve
      // side of the promise instead of a rejection. The resumable is kept,
      // so the next attempt genuinely resumes.
      await discardResumeSnapshot();
      dlog(asset.id, "result was undefined (pause/cancel) — leaving paused for next attempt to resume");
      const failure = new DownloadFailure({
        code: "stalled",
        kind: "transient",
        canResume: true,
        assetId: asset.id,
        bytesReceived: lastBytesWritten,
        bytesExpected: asset.sizeBytes,
        extraVars: { seconds: this.inactivityTimeoutMs / 1000 },
        detail: `paused/cancelled with no result at ${lastBytesWritten}/${asset.sizeBytes} bytes`,
      });
      await recordInstall(asset.id, {
        status: "paused",
        sizeBytes: asset.sizeBytes,
        sha256: asset.sha256,
        bytesWritten: lastBytesWritten,
      });
      // SP2-D02-N2 reconciliado con D-04: esta salida deja la
      // descarga pausada y reanudable (hay token), así que la
      // reserva se conserva; ver la nota en la rama de
      // estancamiento.
        await persistResumeToken(downloadResumable);
      auditFail(failure.detail ?? failure.code, lastBytesWritten);
      throw failure;
    }

    this.pausedDownloads.delete(asset.id);
    downloadsOwningFile.delete(asset.id);

    // C/F1: HTTP 206 (Partial Content) is a SUCCESS, not a failure — it is
    // what a server returns when it honors a byte-range resume (RFC 9110
    // §15.3.7), and expo-file-system passes the raw status through. The old
    // `!== 200` check misclassified an honest resume as a permanent error
    // and deleted the valid staging file. Trust is NOT placed in the status:
    // promotion is still gated on the exact size check and the mandatory
    // SHA-256 verification below, so a lying 206 can never be installed.
    // A non-200/206 that resolved (rather than throwing) means the
    // "download" wrote an error page, not the model — classify honestly
    // instead of letting it fall through to the size check mislabeled.
    if (!isSuccessfulDownloadStatus(result.status)) {
      const { code, kind } = classifyHttpStatus(result.status);
      // D-03: with a snapshot in place, the resolved error status
      // contaminated only the staging's tail. Restore the good
      // partial by rename and keep it as a resumable pause: the
      // HTTP failure is still reported with its honest code, but
      // the bytes already downloaded survive it and the retry
      // resumes from them. If the restore does not land (the
      // snapshot vanished or came back the wrong size), the old
      // delete-everything path below runs instead.
      let restored = false;
      if (truncateOnBadStatus) {
        // DN-1: el cuerpo de error va detrás de lo bueno (el nativo
        // reanuda en modo añadir): se recorta y queda el parcial de antes.
        const size = await truncateFileTo(stagingPath, stagedBytes).catch(() => null); // silencio-justificado: si el recorte falla, la comprobación de tamaño decide y manda la vía de borrado
        const back = await FileSystem.getInfoAsync(stagingPath).catch(() => null); // silencio-justificado: sin stat el recorte se trata como no hecho
        restored = size === stagedBytes && !!back?.exists && !back.isDirectory && (back.size ?? 0) === stagedBytes;
      } else if (resumeSnapshotTaken) {
        await FileSystem.deleteAsync(stagingPath, { idempotent: true }).catch(() => {}); // silencio-justificado: el contaminado se aparta antes de restaurar; si el borrado falla, la renombrada y la comprobación de tamaño deciden
        await FileSystem.moveAsync({ from: resumeSnapshotPath, to: stagingPath }).catch(() => {}); // silencio-justificado: la comprobación de tamaño de abajo decide si la restauración vale
        resumeSnapshotTaken = false;
        const back = await FileSystem.getInfoAsync(stagingPath).catch(() => null); // silencio-justificado: sin stat la restauración se trata como no hecha y manda la vía de borrado
        restored = !!back?.exists && !back.isDirectory && (back.size ?? 0) === stagedBytes;
      }
      if (restored) {
        const failure = new DownloadFailure({
          code,
          kind,
          canResume: true, // good partial restored; retry resumes from it
          assetId: asset.id,
          bytesReceived: stagedBytes,
          bytesExpected: asset.sizeBytes,
          httpStatus: result.status,
          detail: `HTTP ${result.status} for ${asset.id} on resume — error body discarded, previous ${stagedBytes}/${asset.sizeBytes} staged bytes kept`,
        });
        await recordInstall(asset.id, {
          status: "paused",
          sizeBytes: asset.sizeBytes,
          sha256: asset.sha256,
          bytesWritten: stagedBytes,
        });
        await persistResumeToken(downloadResumable);
        auditFail(failure.detail ?? failure.code, stagedBytes);
        throw failure;
      }
      await FileSystem.deleteAsync(stagingPath, { idempotent: true });
      const failure = new DownloadFailure({
        code,
        kind,
        canResume: false, // error page deleted; nothing resumable kept
        assetId: asset.id,
        bytesReceived: lastBytesWritten,
        bytesExpected: asset.sizeBytes,
        httpStatus: result.status,
        detail: `HTTP ${result.status} for ${asset.id} at ${lastBytesWritten}/${asset.sizeBytes} bytes`,
      });
      await recordFailed(failure);
      auditFail(failure.detail ?? failure.code, lastBytesWritten);
      throw failure;
    }

    // D-03: the resume proved a good status — the snapshot has
    // done its job and goes away before verification proceeds.
    await discardResumeSnapshot();

    const info = await FileSystem.getInfoAsync(stagingPath);
    const freeBytesAtEnd = await FileSystem.getFreeDiskStorageAsync().catch(() => -1);
    dlog(
      asset.id,
      `post-download verification: info.exists=${info.exists}, info.size=${info.exists ? info.size : "n/a"}, ` +
        `expected=${asset.sizeBytes}, freeDiskStorage=${freeBytesAtEnd} (was ${freeBytesAtStart} at start)`
    );
    if (!info.exists || info.isDirectory || info.size !== asset.sizeBytes) {
      const actualSize = info.exists && !info.isDirectory ? info.size ?? 0 : 0;
      // A multi-hundred-MB+ GGUF landing at a few KB almost always means the
      // "download" actually succeeded at the HTTP level but the body wasn't
      // the model — e.g. a rate-limit/error page served with a 200 status,
      // which a plain byte-count check alone can't distinguish from a truly
      // corrupt transfer. Surfacing the actual size (and a text snippet when
      // it's small enough to plausibly be one of those pages) turns "size
      // mismatch" from a dead end into an actionable signal instead of
      // silently deleting the only evidence of what really happened.
      let snippet = "";
      if (actualSize > 0 && actualSize < 65536) {
        try {
          const text = await FileSystem.readAsStringAsync(stagingPath, {
            encoding: FileSystem.EncodingType.UTF8,
          });
          snippet = ` Response body: ${text.slice(0, 300)}`;
        } catch {
          // Not decodable as UTF8 (genuinely partial binary) — no snippet, still report sizes.
        }
      }
      await FileSystem.deleteAsync(stagingPath, { idempotent: true });
      const failure = new DownloadFailure({
        code: "sizeMismatch",
        kind: "permanent",
        canResume: false, // truncated file deleted; retry starts from zero
        assetId: asset.id,
        bytesReceived: actualSize,
        bytesExpected: asset.sizeBytes,
        detail: `size mismatch — got ${actualSize} bytes, expected ${asset.sizeBytes}.${snippet}`,
      });
      await recordFailed(failure);
      auditFail(failure.detail ?? failure.code, actualSize);
      throw failure;
    }

    // Integrity enforcement for EVERY asset, no size cap: the staging file
    // is hash-verified (streaming, bounded memory) BEFORE it is allowed
    // near the final path. A mismatch deletes staging and fails closed —
    // the corrupt bytes are never promoted, never trusted, never used.
    await recordInstall(asset.id, {
      status: "verifying",
      sizeBytes: asset.sizeBytes,
      sha256: asset.sha256,
      bytesWritten: asset.sizeBytes,
    });
    const checksumOk = await this.verifyChecksum(asset, {
      filePath: stagingPath,
      onProgress: (hashed, total) =>
        onProgress?.({
          totalBytesWritten: hashed,
          totalBytesExpectedToWrite: total,
          phase: "verifying",
        }),
    }).catch(() => false);
    if (!checksumOk) {
      await FileSystem.deleteAsync(stagingPath, { idempotent: true });
      const failure = new DownloadFailure({
        code: "checksumMismatch",
        kind: "permanent",
        canResume: false, // corrupt file deleted; retry starts from zero
        assetId: asset.id,
        bytesReceived: asset.sizeBytes,
        bytesExpected: asset.sizeBytes,
        detail: "sha256 mismatch on staging file — deleted, never promoted",
      });
      await recordFailed(failure);
      auditFail(failure.detail ?? failure.code, asset.sizeBytes);
      throw failure;
    }
    dlog(asset.id, "sha256 verified on staging file");

    // Promotion: rename within the same directory. Only AFTER the rename
    // succeeds is the install recorded as complete.
    // The destination may still hold a file no status pass has judged
    // (written after the last one, or left by an interrupted run). The
    // staging file is fully verified at this point, so clearing the
    // destination here — inside the action path, immediately before the
    // rename — cannot sacrifice a valid install to a failed download:
    // every failure path above this line leaves the old file untouched,
    // and a crash between the delete and the rename reconciles as
    // not-installed (the journal is only written after the rename).
    // Revisión senior (2026-12-08): ya no se borra el destino antes de
    // renombrar. promoteVerified aparta el anterior junto al destino,
    // coloca el nuevo y solo entonces borra el apartado; si el nuevo no
    // entra, el anterior vuelve, y un cierre en medio lo devuelve la
    // reconciliación del arranque (modelTrust, restoreAsideIfOrphaned).
    // D-13 (auditoría 2026-12-19): the promotion sat outside any
    // failure handling — if the rename machinery threw, the error
    // escaped with the journal stuck at "verifying", no failure
    // recorded and no rollback: the one half-state the rest of
    // this function is built to avoid. Now a promotion failure is
    // recorded with rollback like every other failure here. The
    // verified staging is KEPT — it holds every byte, hash
    // already proven — so the failure is resumable in the
    // strongest sense: the retry verifies and promotes without
    // any network transfer (the stagedComplete path above).
    try {
      await promoteVerified(stagingPath, destPath);
    } catch (e: any) {
      const failure = new DownloadFailure({
        code: "interrupted",
        kind: "transient",
        canResume: true, // verified staging kept; retry promotes without downloading
        assetId: asset.id,
        bytesReceived: asset.sizeBytes,
        bytesExpected: asset.sizeBytes,
        detail: `promotion to the final path failed (${e?.message ?? String(e)}) — verified staging kept, retry promotes without downloading`,
      });
      await recordFailedWithRollback(failure);
      auditFail(failure.detail ?? failure.code, asset.sizeBytes);
      throw failure;
    }
    await FileSystem.deleteAsync(resumeTokenPathFor(asset), { idempotent: true }).catch(() => {});
    await recordInstall(asset.id, {
      status: "installed",
      sizeBytes: asset.sizeBytes,
      sha256: asset.sha256,
      bytesWritten: asset.sizeBytes,
      // mtime binding for the load-time trust gate: the bytes at destPath
      // were just hash-verified, so the current mtime is the "verified"
      // baseline. Any later rewrite changes mtime and forces re-verify.
      mtimeMs: (await currentMtimeMs(destPath)) ?? undefined,
    });
    networkAudit.log({
      kind: "download_complete",
      endpoint,
      assetId: asset.id,
      bytesExpected: asset.sizeBytes,
      bytesReceived: asset.sizeBytes,
    });
  }
  async deleteModel(asset: CatalogModel): Promise<void> {
    // D-04 × D-08 (choque de la cadena): borrar suelta la reserva de
    // almacenamiento, como dice la nota de la pausa (SP2-D02-N2). Antes
    // solo la soltaba deletePartialDownload: borrar un modelo con su
    // descarga pausada dejaba su reserva viva toda la sesión (con el
    // staging ya borrado, cobrada entera) y otra descarga que sí cabía
    // salía «sin espacio».
    downloadsOwningFile.delete(asset.id);
    await FileSystem.deleteAsync(assetPath(asset), { idempotent: true });
    await FileSystem.deleteAsync(stagingPathFor(asset), { idempotent: true }).catch(() => {});
    await FileSystem.deleteAsync(resumeTokenPathFor(asset), { idempotent: true }).catch(() => {});
    // DN-7: y la instantánea `.next` que hubiera dejado una reanudación cortada.
    await FileSystem.deleteAsync(resumeSnapshotPathFor(asset), { idempotent: true }).catch(() => {}); // silencio-justificado: limpieza de mejor esfuerzo; la reconciliación del arranque la vuelve a mirar
    await clearInstallRecord(asset.id);
  }

  async currentStorageUsageBytes(): Promise<number> {
    const statuses = await this.statusAll();
    return statuses.reduce((sum, s) => sum + s.sizeOnDiskBytes, 0);
  }


  missingAssets(statuses: AssetStatus[]): CatalogModel[] {
    return statuses.filter((s) => !s.present).map((s) => s.asset);
  }

  /**
   * Whether the default (required) LLM + embedding models are already on
   * disk. Gates first-run navigation: if false, the app shows the mandatory
   * setup screen instead of the chat UI. This is the only place the app's
   * flow depends on network having been used at some point — once true, no
   * further network access is needed.
   *
   * The "default LLM" is RAM-aware (src/models/defaultModel.ts): on low-RAM
   * devices the setup downloads the light model instead of the 1.5B, so the
   * presence check must look for the same model the setup would install —
   * not blindly for the catalog's `required` LLM.
   */
  async requiredModelsPresent(): Promise<boolean> {
    return this.requiredModelsBy((a) => this.statusOf(a));
  }

  /**
   * Auditoría de la casa sobre la 0.1.146 (C-02): el arranque esperaba a
   * requiredModelsPresent() antes de enseñar la pantalla de bloqueo, y
   * tras una actualización eso re-hashea modelos de cientos de MB a
   * varios GB. Para decidir entre chat y asistente basta con saber si los
   * archivos están con su tamaño exacto; la verificación de bytes sigue
   * entera, pero fuera del camino que bloquea (App.tsx la lanza después)
   * y, sobre todo, sigue siendo la puerta de carga: assertTrustedModelFile
   * hashea si hace falta y falla cerrado antes de que nada llegue a la
   * inferencia. Esta comprobación nunca hace que un archivo cuente como
   * verificado: solo decide qué pantalla se enseña.
   */
  async requiredModelsPresentBySize(): Promise<boolean> {
    return this.requiredModelsBy(async (a) => {
      const info = await FileSystem.getInfoAsync(assetPath(a)).catch(() => null);
      const size = info?.exists && !info.isDirectory ? (info.size ?? 0) : 0;
      return { asset: a, present: size === a.sizeBytes, sizeOnDiskBytes: size, checksumOk: null };
    });
  }

  private async requiredModelsBy(statusFn: (a: CatalogModel) => Promise<AssetStatus>): Promise<boolean> {
    const complete = (s: AssetStatus) => s.present && s.sizeOnDiskBytes === s.asset.sizeBytes;
    const others = await Promise.all(
      REQUIRED_MODELS.filter((m) => m.kind !== "llm" && m.kind !== "embedding").map((a) => statusFn(a))
    );
    if (!others.every(complete)) return false;
    // 0.1.12 (audit): same rule for the search model. New installs in
    // Spanish/Portuguese download multilingual-e5 INSTEAD of the required
    // bge (src/ui/SetupWizardScreen.tsx); checking only bge sent them back
    // to the setup wizard on every launch. The active one is enough; with no
    // choice saved, the required one.
    const activeEmbeddingId = await getActiveModelIdSafe("embedding");
    const embedding =
      (activeEmbeddingId && MODEL_CATALOG.find((m) => m.id === activeEmbeddingId && m.kind === "embedding")) ||
      REQUIRED_MODELS.find((m) => m.kind === "embedding");
    if (embedding && !complete(await statusFn(embedding))) return false;
    // SETUP-LOOP-2026-10-10: el asistente deja ELEGIR el modelo (ligero o
    // recomendado) y lo guarda como modelo activo, pero aquí solo se miraba
    // el recomendado para la RAM del aparato. Quien elegía el otro (p. ej.
    // el 0.5B en una tablet de 3,3 GB) volvía al asistente en cada arranque
    // aunque su modelo estuviera instalado. Basta con que esté el modelo
    // ELEGIDO o, si no hay elección guardada, el recomendado.
    const candidates: CatalogModel[] = [];
    const activeId = await getActiveModelIdSafe("llm");
    const active = activeId
      ? (this.catalog.find((m) => m.id === activeId && m.kind === "llm") ??
        MODEL_CATALOG.find((m) => m.id === activeId && m.kind === "llm"))
      : undefined;
    if (active) candidates.push(active);
    const fallback = defaultLlmForDevice();
    if (!candidates.some((c) => c.id === fallback.id)) candidates.push(fallback);
    for (const llm of candidates) {
      if (complete(await statusFn(llm))) return true;
    }
    return false;
  }
}

/**
 * Modelo LLM elegido por el usuario (ajustes), o null si no hay o no se
 * puede leer. Import perezoso: los ajustes tocan el sistema de archivos.
 */
async function getActiveModelIdSafe(kind: "llm" | "embedding"): Promise<string | null> {
  try {
    const { getActiveModelId } = await import("./settings");
    return await getActiveModelId(kind);
  } catch {
    return null;
  }
}
