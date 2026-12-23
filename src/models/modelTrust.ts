/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * modelTrust.ts — the single trust decision for model weight files.
 *
 * INTEGRITY TRUST MODEL (NIDO)
 *
 * A model file becomes trusted for inference if and only if ALL of these hold:
 *
 *   1. The file exists at the catalog's final installed path.
 *   2. Its size matches the catalog's expected `sizeBytes` exactly.
 *   3. The catalog declares a non-empty SHA-256 for the asset (an asset
 *      without integrity metadata can NEVER become trusted — fail closed).
 *   4. Either:
 *      a. the install journal records a completed, verified install of
 *         exactly these bytes (size + SHA-256) AND the file has not been
 *         rewritten since that verification (mtime binding — the cached
 *         fast path, no re-hash), OR
 *      b. the file's bytes are hash-verified RIGHT NOW (streaming SHA-256,
 *         ~1 MiB chunks, O(chunk) memory) and the verification is recorded
 *         in the journal (the slow path — taken on first sight of a file,
 *         after a crash/reinstall, when the journal is missing or corrupt,
 *         or when the file was rewritten).
 *
 * What this defeats:
 *   - truncated/interrupted files (size check; deleted, never trusted);
 *   - same-size tampering / manual replacement (any rewrite changes mtime,
 *     which drops the fast path and forces a byte re-verification);
 *   - journal loss or corruption (a missing/corrupt journal can only ever
 *     degrade to "re-verify", never to a false "trusted");
 *   - catalog SHA changes (a new expected hash no longer matches the old
 *     record → re-verify against the new hash).
 *
 * What this does NOT defeat (documented residuals, out of scope):
 *   - in-place bit decay that leaves size AND mtime untouched (flash bitrot
 *     with a forged-or-frozen mtime): the fast path cannot see it. A
 *     privileged attacker (root/adb) who can rewrite bytes AND forge mtime
 *     already owns the device (keystore, process memory) — defending the
 *     model file against that adversary is not a meaningful boundary.
 *   - mtime granularity: expo-file-system reports whole seconds, so a
 *     rewrite landing inside the same second as the verified install is
 *     theoretically invisible. The window is one second, at install time.
 *
 * Performance posture: a legitimately installed model that survives a
 * restart is trusted via the fast path (one stat + one small journal read)
 * — a ~1 GB model is NOT re-hashed on every chat or model activation.
 * The full hash is paid only when trust is genuinely in doubt (cases 4b),
 * because performance must never replace integrity, but it also must not
 * punish the common case.
 *
 * Trust boundary: everything below the `assertTrustedModelFile*` functions
 * is mechanism; everything above them (engines, UI) must treat a resolved
 * promise as "these bytes were verified" and a rejection as "do not load".
 */

import * as FileSystem from "expo-file-system/legacy";
import { File, FileMode } from "expo-file-system";
import { restoreAsideIfOrphaned, restoreOrphanedAsidesIn } from "./promoteVerified";
import { createSha256 } from "./sha256";
import { hashFileNatively, JS_HASH_STEP_BYTES, makeYielder } from "./fileHash";
import { DownloadFailure } from "./downloadErrors";
import {
  clearInstallRecord,
  getInstallRecord,
  loadInstallState,
  recordInstall,
  verifiedProofOf,
  type InstallRecord,
} from "./installState";
import { CatalogModel, MODEL_CATALOG } from "./manifest";

/**
 * Streaming hash chunk: ~1 MiB per read. The value is historical (it was
 * a multiple of 3 back when chunks arrived as base64 text and each one
 * had to decode independently); reads are raw bytes now, but the chunk
 * size also sets the progress-reporting cadence, so it stays.
 */
export const VERIFY_CHUNK_BYTES = 3 * 349_524; // 1,048,572

/**
 * SP2-D06-N1: the JS fallback yields at least every ~16 MiB. Since 2026-12-21
 * it also yields by clock (fileHash.ts): without a JIT, 16 MiB in JS froze the
 * app for many seconds at a time.
 */
export const HASH_YIELD_EVERY_BYTES = 16 * 1024 * 1024;

function dlog(assetId: string, message: string): void {
  // Keep the same log namespace ModelManager uses so trust decisions stay
  // greppable alongside install decisions.
  console.debug(`[ModelManager:${assetId}] ${message}`);
}

/**
 * D-17 (auditoría 2026-12-23): la URI de un fichero bajo documentDirectory,
 * con cada tramo de la ruta codificado como en packImporter.packFileUri. El
 * nativo hace Uri.parse(uri).path: con el nombre crudo, un pack importado
 * como «pack #1.sqlite» se buscaba en «corpus/pack » (corta en '#') y nunca
 * se abría. Los nombres del catálogo (letras, cifras, '.', '-', '_') se
 * codifican a sí mismos, así que sus rutas no cambian.
 */
export function documentFileUri(relativePath: string): string {
  return `${FileSystem.documentDirectory}${relativePath.split("/").map(encodeURIComponent).join("/")}`;
}

/** La ruta de disco de una URI file:// (lo que esperan SQLite y los módulos que leen rutas). */
export function fileUriToPath(uri: string): string {
  const path = uri.replace(/^file:\/\//, "");
  try {
    return decodeURIComponent(path);
  } catch { // silencio-justificado: una URI con un '%' suelto no venía codificada; se usa tal cual
    return path;
  }
}

export function assetPath(asset: Pick<CatalogModel, "filename">): string {
  return documentFileUri(asset.filename);
}

/**
 * Staging path: downloads ALWAYS land here first, never directly at the
 * final installed path. Only after size + SHA-256 verification does the
 * file get atomically promoted (rename) to assetPath().
 */
export function stagingPathFor(asset: Pick<CatalogModel, "filename">): string {
  return `${assetPath(asset)}.partial`;
}

/**
 * La instantánea `.next` de un parcial que se reanuda (D-03), en los builds
 * sin recorte nativo (DN-1). Si el sistema mata la app a mitad, queda aquí:
 * la reconciliación, descartar y borrar el modelo la limpian (DN-7).
 */
export function resumeSnapshotPathFor(asset: Pick<CatalogModel, "filename">): string {
  return `${stagingPathFor(asset)}.next`;
}

/**
 * El temporal de una copia nativa (USB o desde el APK) junto a su destino:
 * BundledAssetsCore.partOf, `<destino>.part`.
 */
export function nativeCopyPartFor(asset: Pick<CatalogModel, "filename">): string {
  return `${assetPath(asset)}.part`;
}

/** Resume-token path for paused downloads (see ModelManager). */
export function resumeTokenPathFor(asset: Pick<CatalogModel, "filename">): string {
  return `${assetPath(asset)}.resume.json`;
}

export type TrustFailureReason =
  | "missing"
  | "size-mismatch"
  | "no-expected-sha256"
  | "checksum-mismatch"
  | "unverifiable"
  | "unknown-model-file"
  | "outdated-pack";

export class ModelNotTrustedError extends Error {
  readonly reason: TrustFailureReason;
  constructor(reason: TrustFailureReason, detail: string) {
    super(`Model file is not trusted for inference (${reason}): ${detail}`);
    this.name = "ModelNotTrustedError";
    this.reason = reason;
  }
}

export interface TrustVerdict {
  trusted: boolean;
  reason: TrustFailureReason | "ok";
  /**
   * The file is corrupt/partial and can never become trusted as-is — the
   * caller should delete it (and clear the journal) rather than leave it
   * where a later, weaker check might mistake it for valid.
   */
  deleteFile: boolean;
  sizeOnDiskBytes: number;
  /**
   * 0.1.57: a knowledge pack that is exactly the bytes verified at an earlier
   * install, from an older catalog. Not trusted as the current version (so an
   * update is offered), but never deleted: it stays usable until the new
   * download is verified and promoted over it.
   */
  outdated?: boolean;
}

// ---------------------------------------------------------------------------
// Install-state reconciliation (once per process).
//
// A journal record left in "downloading"/"verifying" means the previous
// process died mid-install. Since 0.1.146 (C-03) a live resume token is
// written during the transfer: with staging + token the record becomes
// "paused" and the next attempt resumes from the staged bytes; without a
// token, reconcile discards the staging file and marks the install
// failed/interrupted (honest restart-from-zero). Either way a crash can
// never leave NIDO believing a half-written file is usable: only the final
// size + SHA-256 checks promote a file. "paused" records (intentional pause
// + resume token persisted) keep their staging file for genuine resume.
// The final installed path is never touched here.
// ---------------------------------------------------------------------------

let reconcilePromise: Promise<void> | null = null;

/** Test hook: allow the next ensureInstallReconciled() to run again. */
export function resetInstallReconcileForTests(): void {
  reconcilePromise = null;
}

async function reconcileInstallState(catalog: CatalogModel[]): Promise<void> {
  const state = await loadInstallState();
  // Los paquetes importados a mano (packImporter) no son activos del
  // catálogo: su `.previous` huérfano lo devuelve este barrido de la
  // carpeta de paquetes, antes de que nadie liste o abra un pack.
  const restoredImports = await restoreOrphanedAsidesIn(`${FileSystem.documentDirectory}corpus/`).catch(() => []);
  for (const dest of restoredImports) {
    dlog("corpus", `reconcile: restored ${dest} from an interrupted promotion`);
  }
  for (const asset of catalog) {
    const rec = state.records[asset.id];
    // Revisión senior (2026-12-08): un cierre entre apartar el anterior
    // y colocar el nuevo (promoteVerified) deja el destino vacío y el
    // anterior en `.previous`: vuelve a su sitio antes de juzgar nada.
    if (await restoreAsideIfOrphaned(assetPath(asset)).catch(() => false)) {
      dlog(asset.id, "reconcile: restored the previous file left aside by an interrupted promotion");
    }
    // DN-5 (auditoría 2026-12-23): una copia por USB o desde el APK que
    // murió a mitad (Android cerró la app) deja `<destino>.part` junto al
    // fichero bueno, hasta 5 GB que nada más limpia. Aquí no corre ninguna
    // copia todavía: todas pasan antes por esta reconciliación (statusOf).
    await FileSystem.deleteAsync(nativeCopyPartFor(asset), { idempotent: true }).catch(() => {}); // silencio-justificado: limpieza de mejor esfuerzo; se vuelve a mirar en el próximo arranque y la copia siguiente lo reemplaza
    // DN-7 (auditoría 2026-12-23): una reanudación que el sistema mató deja
    // su instantánea `.next` (una copia de todo lo bajado, hasta 5 GB que no
    // salen en ninguna pantalla). Aquí no corre ninguna descarga todavía:
    // si el staging desapareció justo al restaurarla y el token la respalda,
    // la instantánea vuelve a ser el staging; en cualquier otro caso sobra.
    const snapshotInfo = await FileSystem.getInfoAsync(resumeSnapshotPathFor(asset)).catch(() => null); // silencio-justificado: sin instantánea legible no hay nada que restaurar; se sigue con el staging tal cual
    if (snapshotInfo?.exists && !snapshotInfo.isDirectory) {
      const snapSize = snapshotInfo.size ?? 0;
      const stagingBefore = await FileSystem.getInfoAsync(stagingPathFor(asset)).catch(() => null); // silencio-justificado: sin stat se toma como que no hay staging y se restaura la instantánea
      const tokenBefore = await FileSystem.getInfoAsync(resumeTokenPathFor(asset)).catch(() => null); // silencio-justificado: sin stat se toma como que no hay ficha de reanudación
      if (!stagingBefore?.exists && !!tokenBefore?.exists && snapSize > 0 && snapSize <= asset.sizeBytes) {
        await FileSystem.moveAsync({ from: resumeSnapshotPathFor(asset), to: stagingPathFor(asset) }).catch(() => {}); // silencio-justificado: si no se mueve, el stat de abajo dice que no hay staging y se descarta como intento muerto
        dlog(asset.id, `reconcile: restored the resume snapshot (${snapSize} bytes) as the staging file`);
      } else {
        dlog(asset.id, "reconcile: discarding an orphaned resume snapshot");
      }
      await FileSystem.deleteAsync(resumeSnapshotPathFor(asset), { idempotent: true }).catch(() => {}); // silencio-justificado: limpieza de mejor esfuerzo; se vuelve a mirar en el próximo arranque
    }
    const stagingInfo = await FileSystem.getInfoAsync(stagingPathFor(asset)).catch(() => null);
    const stagingExists = !!stagingInfo?.exists && !stagingInfo?.isDirectory;
    const tokenInfo = await FileSystem.getInfoAsync(resumeTokenPathFor(asset)).catch(() => null);
    const tokenExists = !!tokenInfo?.exists && !tokenInfo?.isDirectory;

    if (rec?.status === "paused" && stagingExists && tokenExists) {
      dlog(
        asset.id,
        `reconcile: keeping paused staging (${stagingInfo?.size ?? 0} bytes) + resume token for genuine resume`
      );
      continue;
    }
    // Auditoría de la casa sobre la 0.1.146 (C-03): una descarga que el
    // sistema mató a mitad (estado «downloading» o «verifying») ya deja
    // token, escrito durante la transferencia. Con staging y token se
    // conserva como pausada: el siguiente intento reanuda desde los bytes
    // que el archivo de staging realmente tiene, y la verificación final
    // de tamaño y SHA-256 sigue decidiendo. Nada de esto marca el archivo
    // como utilizable.
    if (
      (rec?.status === "downloading" || rec?.status === "verifying") &&
      stagingExists &&
      tokenExists &&
      (stagingInfo?.size ?? 0) > 0 &&
      (stagingInfo?.size ?? 0) <= asset.sizeBytes
    ) {
      dlog(asset.id, `reconcile: killed mid-download — keeping staging (${stagingInfo?.size ?? 0} bytes) + live token as paused`);
      await recordInstall(asset.id, {
        status: "paused",
        sizeBytes: rec.sizeBytes,
        sha256: rec.sha256,
        bytesWritten: stagingInfo?.size ?? 0,
      });
      continue;
    }
    if (stagingExists) {
      dlog(asset.id, "reconcile: discarding staging file from a dead install attempt");
      await FileSystem.deleteAsync(stagingPathFor(asset), { idempotent: true }).catch(() => {});
    }
    if (tokenExists) {
      await FileSystem.deleteAsync(resumeTokenPathFor(asset), { idempotent: true }).catch(() => {});
    }
    if (rec && (rec.status === "downloading" || rec.status === "verifying" || rec.status === "paused")) {
      await recordInstall(asset.id, {
        status: "failed",
        sizeBytes: rec.sizeBytes,
        sha256: rec.sha256,
        failureCode: "interrupted",
        failureKind: "transient",
        bytesWritten: rec.bytesWritten ?? 0,
      });
    }
  }
}

/**
 * Runs reconcileInstallState() once per process, before any trust or
 * install work. Never throws: reconciliation must not break startup.
 */
export async function ensureInstallReconciled(
  catalog: CatalogModel[] = MODEL_CATALOG
): Promise<void> {
  if (!reconcilePromise) {
    reconcilePromise = reconcileInstallState(catalog).catch((e) => {
      console.warn(`[modelTrust] install reconcile failed: ${e}`);
    });
  }
  await reconcilePromise;
}

// ---------------------------------------------------------------------------
// Streaming SHA-256 over a file's raw bytes.
// ---------------------------------------------------------------------------

export interface Sha256OfFileOptions {
  signal?: AbortSignal;
  onProgress?: (hashedBytes: number, totalBytes: number) => void;
  /** For error messages only. */
  assetId?: string;
  /** For error messages only. */
  filename?: string;
}

/**
 * Computes SHA-256 over the file's RAW BYTES (never the base64 text),
 * streaming from disk in ~1 MiB chunks with O(chunk) peak memory. In native
 * code when the build has it (fileHash.ts); in JS otherwise.
 *
 * Fail-closed: a missing/empty file or a missing expected hash can never
 * produce a digest that matches — use `verifyBytesAgainstSha256` when the
 * comparison itself must also be fail-closed.
 *
 * Throws DownloadFailure("cancelled") on abort (the file is left untouched;
 * verification can simply be retried).
 */
export async function sha256OfFile(
  path: string,
  opts?: Sha256OfFileOptions
): Promise<string> {
  const info = await FileSystem.getInfoAsync(path);
  const totalBytes = info.exists && !info.isDirectory ? info.size ?? 0 : 0;
  // A missing/empty file can never match a declared checksum.
  if (totalBytes === 0) {
    throw new ModelNotTrustedError(
      "missing",
      `cannot hash ${opts?.filename ?? path}: file is missing or empty`
    );
  }
  const label = opts?.assetId ?? opts?.filename ?? path;
  const cancelledAt = (bytes: number) =>
    new DownloadFailure({
      code: "cancelled",
      kind: "transient",
      canResume: true, // nothing was deleted; verification can simply be retried
      assetId: label,
      bytesReceived: bytes,
      bytesExpected: totalBytes,
      detail: `sha256OfFile cancelled by signal after ${bytes}/${totalBytes} bytes`,
    });
  let nativeDone = 0;
  const native = await hashFileNatively(path, {
    signal: opts?.signal,
    onProgress: (done, total) => {
      nativeDone = done;
      opts?.onProgress?.(done, total);
    },
  });
  if (native === null) throw cancelledAt(nativeDone);
  if (native !== undefined) return native;
  const hasher = createSha256();
  const breathe = makeYielder();
  let hashedBytes = 0;
  // SP2-D06-N1 (segunda pasada de descargas, 2026-12-19): bytes
  // hasheados entre cesiones del hilo. El bucle de D-06 no contenía
  // ningún await (readBytes y el hasher TS son síncronos), así que
  // hashear un fichero grande era UN solo tramo síncrono: el
  // progreso «verifying» no se pintaba y la cancelación — que llega
  // por un toque o un AppState, código JS que necesita el bucle de
  // eventos — no podía aterrizar hasta el digest final. Cada
  // ~16 MiB el bucle espera una macrotarea sin demora real: coste
  // despreciable frente a trozos de ~1 MiB, y devuelve el pintado
  // y la cancelación también a la re-verificación rotatoria, que
  // pasa por esta misma función.
  let bytesSinceYield = 0;
  // D-06 (auditoría 2026-12-19): the chunks are read through the NEW
  // expo-file-system API (FileHandle), never the legacy one. The legacy
  // readAsStringAsync takes its `position` as a Kotlin Int
  // (legacy/FileSystemRecords.kt) and expo-modules-core converts the JS
  // number with Double.toInt(), which saturates at 2,147,483,647 — past
  // 2 GiB every chunk re-read the same bytes and the digest could NEVER
  // match, so no model over 2 GiB (Phi-3.5, Gemma 4 E2B/E4B,
  // Qwen2.5-7B, LFM2.5-8B) could pass verification, and the periodic
  // re-verification deleted healthy large models as "corrupt". The
  // FileHandle's offset and read length are Long on the native side
  // (FileSystemFileHandle.kt), so positions stay exact at any file
  // size, and the bytes arrive raw — no base64 round-trip.
  const handle = new File(path).open(FileMode.ReadOnly);
  try {
    while (hashedBytes < totalBytes) {
      if (opts?.signal?.aborted) throw cancelledAt(hashedBytes);
      const length = Math.min(VERIFY_CHUNK_BYTES, totalBytes - hashedBytes);
      handle.offset = hashedBytes;
      const chunk = handle.readBytes(length);
      if (chunk.length !== length) {
        // The native read returns fewer bytes only at end-of-file; the
        // size was just stat'ed, so a short read means the file changed
        // under us. Fail closed (the caller retries once, then reports
        // the file unverifiable) instead of hashing a silent gap.
        throw new Error(
          `sha256OfFile: short read on ${label} at byte ${hashedBytes}: got ${chunk.length} of ${length} bytes`
        );
      }
      for (let at = 0; at < length; at += JS_HASH_STEP_BYTES) {
        hasher.update(chunk.subarray(at, Math.min(length, at + JS_HASH_STEP_BYTES)));
        const pause = breathe();
        if (pause) {
          await pause;
          bytesSinceYield = 0;
        }
      }
      hashedBytes += length;
      bytesSinceYield += length;
      opts?.onProgress?.(hashedBytes, totalBytes);
      if (bytesSinceYield >= HASH_YIELD_EVERY_BYTES && hashedBytes < totalBytes) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        bytesSinceYield = 0;
      }
    }
  } finally {
    handle.close();
  }
  return Array.from(hasher.digest(), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Falsy-safe SHA comparison: a missing hash on either side never matches. */
export function sameSha(a: string | undefined | null, b: string | undefined | null): boolean {
  if (!a || !b) return false;
  return a.toLowerCase() === b.toLowerCase();
}

/** expo-file-system reports modificationTime in whole seconds (when available). */
function mtimeMsOf(info: unknown): number | null {
  const s = (info as { modificationTime?: unknown } | null | undefined)?.modificationTime;
  return typeof s === "number" && Number.isFinite(s) ? s * 1000 : null;
}

/** Current mtime of a path, or null when the FS doesn't report one. */
export async function currentMtimeMs(path: string): Promise<number | null> {
  const info = await FileSystem.getInfoAsync(path).catch(() => null);
  return mtimeMsOf(info);
}

// ---------------------------------------------------------------------------
// The trust gate.
// ---------------------------------------------------------------------------

/**
 * The single trust decision for a model file. Never throws for untrusted
 * files — it returns a verdict; `assertTrustedModelFile` is the throwing
 * variant used on the inference path.
 *
 * On a slow-path success the journal is updated (installed + fresh mtime)
 * so the next check takes the fast path. On proof of corruption the verdict
 * carries deleteFile=true.
 */
export async function checkModelTrust(asset: CatalogModel): Promise<TrustVerdict> {
  await ensureInstallReconciled();
  const path = assetPath(asset);
  const info = await FileSystem.getInfoAsync(path).catch(() => null);
  if (!info?.exists || info.isDirectory) {
    return { trusted: false, reason: "missing", deleteFile: false, sizeOnDiskBytes: 0 };
  }
  const sizeOnDisk = info.size ?? 0;
  // Only packs read the journal this early: models keep the exact order of checks.
  if (isUpdatablePack(asset) && (await isProvenOutdatedPack(asset, path, sizeOnDisk, mtimeMsOf(info), await getInstallRecord(asset.id)))) {
    dlog(asset.id, "checkModelTrust: older verified pack — kept and usable, update available");
    return { trusted: false, reason: "outdated-pack", deleteFile: false, sizeOnDiskBytes: sizeOnDisk, outdated: true };
  }
  if (sizeOnDisk !== asset.sizeBytes) {
    // Exists but wrong size: interrupted/truncated/stale — can never be
    // trusted as-is; the caller deletes it so it can't be mistaken for a
    // valid install later.
    dlog(asset.id, `checkModelTrust: size mismatch (${sizeOnDisk} != ${asset.sizeBytes}) — untrusted`);
    return { trusted: false, reason: "size-mismatch", deleteFile: true, sizeOnDiskBytes: sizeOnDisk };
  }
  if (!asset.sha256) {
    // No integrity metadata: fail closed. The file is left alone (the
    // catalog is what's broken) but it is never trusted.
    dlog(asset.id, "checkModelTrust: asset declares no SHA-256 — refusing trust");
    return { trusted: false, reason: "no-expected-sha256", deleteFile: false, sizeOnDiskBytes: sizeOnDisk };
  }
  const rec = await getInstallRecord(asset.id);
  const mtime = mtimeMsOf(info);
  if (
    rec?.status === "installed" &&
    rec.sizeBytes === asset.sizeBytes &&
    sameSha(rec.sha256, asset.sha256) &&
    rec.mtimeMs != null &&
    mtime != null &&
    rec.mtimeMs === mtime
  ) {
    // Fast path: these exact bytes were verified before, and the file has
    // not been rewritten since. No re-hash.
    return { trusted: true, reason: "ok", deleteFile: false, sizeOnDiskBytes: sizeOnDisk };
  }

  // Slow path: size matches but there is no valid cached verification
  // (first sight, lost/corrupt journal, rewritten file, or a changed
  // expected hash). Verify the bytes before trusting them — one-time cost;
  // the journal adoption below prevents repeats.
  dlog(asset.id, "checkModelTrust: no valid cached verification — hashing bytes");
  let digest: string;
  try {
    digest = await sha256OfFile(path, { assetId: asset.id, filename: asset.filename });
  } catch (e) {
    if (e instanceof DownloadFailure && e.code === "cancelled") throw e;
    // 0.1.90: ONE retry when the hash calculation itself throws. The
    // first sight of a just-promoted file is exactly where a transient
    // read failure was observed on a real device (owner's tablet,
    // 2026-11-09: a completed retry-download did not settle as
    // installed until a whole second download; the file was good all
    // along). A throw means "could not read", not "bytes are wrong":
    // a digest MISMATCH is never retried into trust (it returns
    // checksum-mismatch below and the file is deleted), so this retry
    // cannot weaken the gate — it only refuses to let one transient
    // read error masquerade as a durable "not installed".
    dlog(asset.id, `checkModelTrust: first hash attempt threw — retrying once (${e})`);
    try {
      digest = await sha256OfFile(path, { assetId: asset.id, filename: asset.filename });
    } catch (e2) {
      if (e2 instanceof DownloadFailure && e2.code === "cancelled") throw e2;
      dlog(asset.id, `checkModelTrust: file unreadable during verification — untrusted (${e2})`);
      return { trusted: false, reason: "unverifiable", deleteFile: false, sizeOnDiskBytes: sizeOnDisk };
    }
  }
  if (!sameSha(digest, asset.sha256)) {
    dlog(asset.id, "checkModelTrust: checksum mismatch — untrusted, file must be deleted");
    return { trusted: false, reason: "checksum-mismatch", deleteFile: true, sizeOnDiskBytes: sizeOnDisk };
  }
  await recordInstall(asset.id, {
    status: "installed",
    sizeBytes: asset.sizeBytes,
    sha256: asset.sha256,
    mtimeMs: mtime ?? undefined,
  });
  return { trusted: true, reason: "ok", deleteFile: false, sizeOnDiskBytes: sizeOnDisk };
}

// ---------------------------------------------------------------------------
// Outdated knowledge packs (0.1.57).
//
// When an app update ships a new catalog, an installed pack no longer matches
// the new size/SHA-256. It used to be deleted on the next status check — even
// offline, leaving the phone without the emergency numbers it had. A pack that
// is still exactly the bytes verified at its own install (journal proof: size +
// mtime, or a re-hash when the FS reports no mtime) is kept and used, shown as
// "update available". Anything else still fails closed as before. Models are
// not affected: they keep the strict gate.
// ---------------------------------------------------------------------------

export function isKnowledgePack(asset: Pick<CatalogModel, "kind" | "format">): boolean {
  return asset.kind === "corpus" && asset.format === "sqlite-pack";
}

/**
 * 0.1.151: los packs que se conservan si el catálogo trae una versión
 * nueva: los de conocimiento (0.1.57) y, desde ahora, los mapas. El mapa
 * de Tucson cambia de versión en la 0.1.151 (constructor 6, con rutas):
 * el de la 0.1.150 se borraba por tamaño distinto nada más actualizar la
 * app, y un teléfono sin red se quedaba sin mapa hasta poder bajar el
 * nuevo. Ahora el viejo, si son los bytes que se verificaron al
 * instalarlo, sigue abriéndose y la pantalla ofrece actualizarlo.
 */
export function isUpdatablePack(asset: Pick<CatalogModel, "kind" | "format">): boolean {
  return isKnowledgePack(asset) || (asset.kind === "map" && asset.format === "mbtiles-raster");
}

async function isProvenOutdatedPack(
  asset: CatalogModel,
  path: string,
  sizeOnDisk: number,
  mtime: number | null,
  rec: InstallRecord | null
): Promise<boolean> {
  if (!isUpdatablePack(asset)) return false;
  const proof = verifiedProofOf(rec);
  if (!proof) return false;
  // Proof of the current catalog version: not outdated (the normal gate decides).
  if (proof.sizeBytes === asset.sizeBytes && sameSha(proof.sha256, asset.sha256)) return false;
  if (sizeOnDisk !== proof.sizeBytes) return false;
  if (proof.mtimeMs != null && mtime != null) {
    if (proof.mtimeMs === mtime) return true;
  }
  // Rewritten since (or no mtime to compare): only a re-hash can prove it.
  try {
    return sameSha(await sha256OfFile(path, { assetId: asset.id, filename: asset.filename }), proof.sha256);
  } catch (e) {
    if (e instanceof DownloadFailure && e.code === "cancelled") throw e;
    return false;
  }
}

/**
 * PC-02-M: proof that the file on disk IS the catalog's current pack
 * bytes — the same discipline `checkModelTrust` applies to models,
 * which the "current" decision below did not have: it used to decide
 * by size alone, so a same-size replacement (bit decay, a hand-restored
 * copy, another SQLite of the exact same weight) was served as the
 * verified pack without a single byte being checked after download.
 *
 * Fast path: the journal records a completed verified install of
 * exactly these bytes (size + SHA-256) and the file has not been
 * rewritten since (mtime binding) — no re-hash. Slow path: hash the
 * bytes now; on a match, adopt the verification into the journal so
 * the next open takes the fast path. Anything else — no declared
 * SHA-256 (fail closed, as with models), wrong size, unreadable
 * file, digest mismatch — is not proof.
 */
async function isProvenCurrentPack(
  asset: CatalogModel,
  path: string,
  sizeOnDisk: number,
  mtime: number | null,
  rec: InstallRecord | null
): Promise<boolean> {
  if (!asset.sha256) return false;
  if (sizeOnDisk !== asset.sizeBytes) return false;
  if (
    rec?.status === "installed" &&
    rec.sizeBytes === asset.sizeBytes &&
    sameSha(rec.sha256, asset.sha256) &&
    rec.mtimeMs != null &&
    mtime != null &&
    rec.mtimeMs === mtime
  ) {
    return true;
  }
  let digest: string;
  try {
    digest = await sha256OfFile(path, { assetId: asset.id, filename: asset.filename });
  } catch (e) {
    if (e instanceof DownloadFailure && e.code === "cancelled") throw e;
    return false;
  }
  if (!sameSha(digest, asset.sha256)) return false;
  await recordInstall(asset.id, {
    status: "installed",
    sizeBytes: asset.sizeBytes,
    sha256: asset.sha256,
    mtimeMs: mtime ?? undefined,
  });
  return true;
}

export type PackFileState = "current" | "outdated" | "unusable";

/**
 * Whether a knowledge pack's file can be opened: "current" (proven to
 * be the catalog's bytes, see isProvenCurrentPack), "outdated" (older
 * verified bytes, see above) or "unusable". Local packs (sizeBytes 0,
 * built by the user) have no catalog entry to compare against and are
 * "current" when present.
 */
export async function packFileState(asset: CatalogModel): Promise<PackFileState> {
  await ensureInstallReconciled();
  const path = assetPath(asset);
  const info = await FileSystem.getInfoAsync(path).catch(() => null);
  if (!info?.exists || info.isDirectory) return "unusable";
  const size = info.size ?? 0;
  if (asset.sizeBytes <= 0) return "current";
  const rec = await getInstallRecord(asset.id);
  if (await isProvenOutdatedPack(asset, path, size, mtimeMsOf(info), rec)) return "outdated";
  return (await isProvenCurrentPack(asset, path, size, mtimeMsOf(info), rec)) ? "current" : "unusable";
}

/**
 * Inference-path gate: resolves only when the file at the catalog's final
 * path is proven to be the verified bytes. Anything else throws
 * ModelNotTrustedError — a file merely existing at the expected path is
 * NEVER enough to reach inference.
 */
export async function assertTrustedModelFile(asset: CatalogModel): Promise<void> {
  const verdict = await checkModelTrust(asset);
  if (verdict.trusted) return;
  if (verdict.deleteFile) {
    await FileSystem.deleteAsync(assetPath(asset), { idempotent: true }).catch(() => {});
    await clearInstallRecord(asset.id);
  }
  // verdict.reason is "ok" only when trusted — unreachable here; the
  // fallback keeps the type honest without hiding the real reason.
  const reason: TrustFailureReason = verdict.reason === "ok" ? "unverifiable" : verdict.reason;
  throw new ModelNotTrustedError(
    reason,
    `"${asset.filename}" (${verdict.sizeOnDiskBytes} bytes on disk, expected ${asset.sizeBytes})`
  );
}

/**
 * Filename → catalog asset for the engine load path. A filename that is
 * not a curated catalog entry is fail-closed: it can never be loaded,
 * no matter what sits at that path.
 */
export function trustedAssetForFilename(modelFilename: string): CatalogModel {
  const asset = MODEL_CATALOG.find((m) => m.filename === modelFilename);
  if (!asset) {
    throw new ModelNotTrustedError(
      "unknown-model-file",
      `"${modelFilename}" is not a curated catalog model — refusing to load`
    );
  }
  return asset;
}

/**
 * Combined gate for the engine load path: catalog resolution +
 * byte-trust verification, in one call.
 */
export async function assertTrustedModelFileByName(modelFilename: string): Promise<void> {
  return assertTrustedModelFile(trustedAssetForFilename(modelFilename));
}
