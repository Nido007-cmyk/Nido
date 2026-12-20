/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { ModelManager, DownloadProgress } from "../models/ModelManager";
import {
  DownloadErrorCode,
  DownloadFailure,
  downloadFailureUserMessage,
} from "../models/downloadErrors";
import { CatalogModel } from "../models/manifest";
import { holdWakeLockForDownload } from "./downloadWakeLock";
import { clearInstallRecord, getInstallRecord } from "../models/installState";

/**
 * Module-level (not component-local) download state, so it survives the
 * Settings screen unmounting/remounting — e.g. the user closes Settings
 * while a download is running, then reopens it later. Without this, a
 * previous version tracked download progress in ModelSetupScreen's local
 * React state: closing Settings meant losing track of the in-flight
 * download entirely, so reopening Settings showed a plain "Download"
 * button again (as if nothing were happening) even while the original
 * download was still writing to disk. Tapping "Download" again in that
 * state started a SECOND concurrent download to the same destination file
 * — a real race condition, and plausibly part of what produced the
 * truncated Qwen downloads found earlier (two writers to one path).
 *
 * `startDownload` guards against exactly that: if a download for this
 * asset is already in flight, it returns the existing one instead of
 * starting a duplicate.
 */

export interface DownloadState {
  downloading: boolean;
  progress: number;
  error: string | null;
  /**
   * Machine-readable failure code (see downloadErrors.ts). Lets the UI
   * distinguish "retry resumes" from "retry restarts" honestly instead of
   * guessing from the message text.
   */
  errorCode?: DownloadErrorCode;
  /**
   * True ONLY when the partial file and resume token were kept — the next
   * attempt genuinely continues from bytesWritten. False means the partial
   * was discarded and retrying starts from the beginning.
   */
  canResume?: boolean;
  bytesWritten?: number;
  bytesExpected?: number;
  speedBytesPerSec?: number;
  etaSeconds?: number;
  /**
   * D-14: which stage the live progress belongs to. ModelManager emits
   * "verifying" progress events whose byte counts are HASHED bytes
   * (0..size), not downloaded bytes. Without the phase, this state folded
   * them into bytesWritten/progress: the bar restarted from zero during
   * verification and the setup wizard summed hashed bytes as if they
   * were downloaded bytes. While phase is "verifying", bytesWritten and
   * progress stay at the completed download and the verification carries
   * its own progress in verifyProgress.
   */
  phase?: "downloading" | "verifying";
  /** 0..1 of the verification (hashing) pass; only while phase is "verifying". */
  verifyProgress?: number;
  /**
   * Meta #3 ("hope is not a strategy"): automatic retry state. When a
   * TRANSIENT failure occurs and auto-retries remain, the manager waits
   * `nextRetryInSeconds` (counted down live) then retries by itself —
   * the user just watches. Never for permanent/resource failures, never
   * infinite: MAX_AUTO_RETRIES attempts, then the final error surfaces.
   */
  autoRetrying?: boolean;
  retryAttempt?: number;
  maxAutoRetries?: number;
  nextRetryInSeconds?: number;
}

/**
 * Meta #3: bounded automatic retry for transient failures only.
 * Exponential backoff (2s, 8s, 32s) with ±25% jitter so a fleet of
 * devices doesn't thundering-herd the server at the same instant.
 * Permanent and resource failures are never retried automatically —
 * retrying them cannot help (permanent) or needs the user to act (disk).
 */
export const MAX_AUTO_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 2000;
const RETRY_BACKOFF_FACTOR = 4;

export function retryDelayMs(attempt: number): number {
  const base = RETRY_BASE_DELAY_MS * Math.pow(RETRY_BACKOFF_FACTOR, attempt - 1);
  const jitter = base * 0.25 * (Math.random() * 2 - 1);
  return Math.max(500, Math.round(base + jitter));
}

const autoRetryAttempts = new Map<string, number>();
const autoRetryTimers = new Map<string, ReturnType<typeof setTimeout>>();
const autoRetryCountdowns = new Map<string, ReturnType<typeof setInterval>>();

function clearAutoRetry(assetId: string) {
  const t = autoRetryTimers.get(assetId);
  if (t) clearTimeout(t);
  autoRetryTimers.delete(assetId);
  const c = autoRetryCountdowns.get(assetId);
  if (c) clearInterval(c);
  autoRetryCountdowns.delete(assetId);
  autoRetryAttempts.delete(assetId);
}

// D-09 (auditoría 2026-12-19): the wake lock belongs to the whole
// retry CHAIN, not to each attempt. It used to be taken per
// attempt and released in that attempt's finally, so during the
// auto-retry backoff the count dropped to 0 and the keep-alive
// foreground service stopped — on Android 12+ the process can be
// frozen or killed during exactly that wait, and the scheduled
// retry never fires. Now the first attempt of a chain takes the
// lock, retries reuse it, and it is released exactly once, when
// the chain ends: success, final failure, or an external
// termination (cancel all / discard / reset). The release
// functions in downloadWakeLock are idempotent and counted, and
// releasing an id that holds nothing is a no-op here by
// construction (the map entry is deleted before calling it).
const chainWakeLocks = new Map<string, () => void>();

function holdChainWakeLock(assetId: string) {
  if (!chainWakeLocks.has(assetId)) {
    chainWakeLocks.set(assetId, holdWakeLockForDownload(assetId));
  }
}

function releaseChainWakeLock(assetId: string) {
  const release = chainWakeLocks.get(assetId);
  if (release) {
    chainWakeLocks.delete(assetId);
    release();
  }
}

const modelManager = new ModelManager();
const state = new Map<string, DownloadState>();
const inFlight = new Map<string, Promise<void>>();
// F7-2026-10-06: rastrea el asset por id para poder cancelar en
// cancelAllDownloads() (el wipe necesita el CatalogModel para
// signalCancelDownload/deletePartialDownload).
const inFlightAssets = new Map<string, CatalogModel>();
const downloadTimestamps = new Map<string, { lastBytes: number; lastTime: number; startTime: number }>();
type Listener = () => void;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

export function subscribeDownloads(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDownloadState(assetId: string): DownloadState | undefined {
  return state.get(assetId);
}

export function isDownloading(assetId: string): boolean {
  return inFlight.has(assetId);
}

/**
 * All currently-tracked download states, keyed by asset id. Used by
 * screens that don't already know the specific set of asset ids to watch —
 * e.g. ChatScreen surfacing a "download complete" toast for whatever
 * optional model the user started downloading from the Models screen,
 * without needing its own copy of the full catalog+discovered-models list
 * just to enumerate what to check.
 */
export function listDownloadStates(): Array<{ assetId: string; state: DownloadState }> {
  return Array.from(state.entries()).map(([assetId, s]) => ({ assetId, state: s }));
}

/**
 * Forgets all tracked download state without cancelling any in-flight
 * FileSystem transfer (there's no cancel handle stored here to call) — used
 * by appReset.ts right before deleting the model files those transfers
 * would have been writing to, so a stale/failed entry doesn't linger for a
 * file that no longer exists.
 */
export function resetDownloadState(): void {
  for (const id of Array.from(autoRetryTimers.keys())) clearAutoRetry(id);
  // D-09: a reset forgets every chain — its wake locks go too,
  // or the native keep-alive would outlive the state it serves.
  for (const id of Array.from(chainWakeLocks.keys())) releaseChainWakeLock(id);
  state.clear();
  inFlight.clear();
  inFlightAssets.clear();
  downloadTimestamps.clear();
  notify();
}

/**
 * F7-2026-10-06: cancela todas las descargas en vuelo ANTES de que el wipe
 * borre archivos. Sin esto, un DownloadResumable nativo seguía escribiendo
 * tras el borrado y recreaba el journal de instalación después de que
 * checkGone() lo verificara ausente — violando la garantía del wipe.
 * Reutiliza la secuencia cancelar-esperar-borrar de restartDownload().
 */
export async function cancelAllDownloads(): Promise<void> {
  for (const id of Array.from(autoRetryTimers.keys())) clearAutoRetry(id);
  const ids = Array.from(inFlight.keys());
  for (const id of ids) {
    const asset = inFlightAssets.get(id);
    const stale = inFlight.get(id);
    try {
      if (asset) {
        await modelManager.signalCancelDownload(asset);
      }
    } catch {
      /* mejor esfuerzo; el settle de abajo limpia de todos modos */
    }
    if (stale) {
      await stale.catch(() => {});
    }
    // Auditoría 2026-12-15 (MF10): sin reintento automático tras el borrado.
    clearAutoRetry(id);
    // D-09: the chain is dead — its wake lock goes with it (the
    // settle above may have scheduled a last retry and kept the
    // lock; the clearAutoRetry above killed that retry).
    releaseChainWakeLock(id);
    try {
      if (asset) {
        await modelManager.deletePartialDownload(asset);
      }
    } catch {
      /* mejor esfuerzo */
    }
  }
  inFlightAssets.clear();
}

/**
 * Force-restarts a download that's stuck with no error surfaced at all —
 * no progress, no failure, just inert. This can happen with no real device
 * problem: `inFlight`/`state` are module-level singletons, so a dev Fast
 * Refresh mid-download can leave a stale in-flight entry pointing at a
 * promise nothing will ever resolve, which `startDownload`'s "already
 * running" guard then treats as legitimately in progress forever. Unlike
 * `startDownload`, this doesn't check that guard — it clears the tracked
 * state unconditionally and cancels+deletes whatever ModelManager was
 * actually holding, then starts clean.
 *
 * Ordering matters: signal cancel, then AWAIT the stale in-flight promise's
 * settlement, and only then delete the file and start over. Deleting the
 * file right after signalling cancel (without waiting) races the old
 * download's writer, which doesn't stop touching the file the instant
 * pauseAsync() resolves — if it closes its stream after the new download
 * already finished, it silently truncates the file back down, and a fully-
 * downloaded model comes back verified as 0 bytes.
 */
export async function restartDownload(asset: CatalogModel): Promise<void> {
  const stale = inFlight.get(asset.id);
  await modelManager.signalCancelDownload(asset);
  if (stale) {
    await stale.catch(() => {});
  }
  // Auditoría 2026-12-15 (MF10): el intento viejo no deja un reintento
  // automático que arranque una segunda descarga en paralelo.
  clearAutoRetry(asset.id);
  await modelManager.deletePartialDownload(asset);
  inFlight.delete(asset.id);
  inFlightAssets.delete(asset.id);
  state.delete(asset.id);
  downloadTimestamps.delete(asset.id);
  notify();
  await startDownload(asset);
}

/**
 * 0.1.92: borra la parte descargada de una descarga en pausa y su asiento
 * en el diario, sin empezar otra. Para la tarjeta de un modelo en rojo:
 * desde la 0.1.90 no ofrece descargar, así que una parte descargada antes
 * quedaba en el disco sin forma de continuarla ni de borrarla. Misma
 * secuencia cancelar-esperar-borrar que restartDownload; nunca toca la
 * ruta final de un modelo instalado.
 */
export async function discardPartialDownload(asset: CatalogModel): Promise<void> {
  clearAutoRetry(asset.id);
  const stale = inFlight.get(asset.id);
  await modelManager.signalCancelDownload(asset);
  if (stale) {
    await stale.catch(() => {});
  }
  // Auditoría 2026-12-15 (MF10): el intento cancelado puede fallar como
  // «pasajero» y su catch programa un reintento automático DESPUÉS del
  // primer clearAutoRetry: la descarga descartada volvía sola. Se borra
  // otra vez una vez asentado el intento viejo.
  clearAutoRetry(asset.id);
  // D-09: same point as the second clearAutoRetry — the chain is
  // dead, so its wake lock is released here too.
  releaseChainWakeLock(asset.id);
  await modelManager.deletePartialDownload(asset);
  const record = await getInstallRecord(asset.id).catch(() => null);
  if (record && record.status !== "installed") {
    await clearInstallRecord(asset.id).catch(() => {});
  }
  inFlight.delete(asset.id);
  inFlightAssets.delete(asset.id);
  state.delete(asset.id);
  downloadTimestamps.delete(asset.id);
  notify();
}

/**
 * D-08: the ONE path for deleting a downloaded model. The screens used to
 * call ModelManager.deleteModel directly: a download still in flight kept
 * writing to the file being deleted (and could re-create it), and a
 * transient failure's auto-retry brought the "deleted" download back on
 * its own. Same cancel-wait-clear sequence as discardPartialDownload,
 * then the model file itself is deleted and every trace of download
 * state for the asset goes with it.
 */
export async function deleteDownloadedModel(asset: CatalogModel): Promise<void> {
  clearAutoRetry(asset.id);
  const stale = inFlight.get(asset.id);
  await modelManager.signalCancelDownload(asset);
  if (stale) {
    await stale.catch(() => {}); // silencio-justificado: el intento cancelado ya asentó su error en el estado; aquí solo se espera a que termine de asentarse
  }
  // Same MF10 lesson as discardPartialDownload: the cancelled attempt's
  // own catch can schedule an auto-retry AFTER the first clearAutoRetry.
  clearAutoRetry(asset.id);
  // D-09: the chain is dead here too, so its wake lock goes with it
  // (deleting during an auto-retry wait used to keep the screen lock).
  releaseChainWakeLock(asset.id);
  await modelManager.deleteModel(asset);
  inFlight.delete(asset.id);
  inFlightAssets.delete(asset.id);
  state.delete(asset.id);
  downloadTimestamps.delete(asset.id);
  notify();
}

/**
 * Starts (or joins) a download and resolves only when it is really over:
 * finished, or failed for good. startDownload() resolves after each ATTEMPT,
 * so on a transient failure it returns while an automatic retry is still
 * scheduled — a caller that then uses the file (e.g. loads the model) would
 * report a failure while the download is in fact still going.
 * Resolves to the final error message, or null on success.
 */
export function downloadUntilSettled(asset: CatalogModel): Promise<string | null> {
  return new Promise((resolve) => {
    let unsubscribe: (() => void) | null = null;
    const settled = () => {
      if (isDownloading(asset.id)) return false;
      const s = state.get(asset.id);
      // `downloading` is set (and listeners notified) a moment before the
      // attempt is registered as in flight; an automatic retry may be pending.
      if (s?.downloading || s?.autoRetrying) return false;
      unsubscribe?.();
      resolve(s?.error ?? null);
      return true;
    };
    unsubscribe = subscribeDownloads(() => {
      settled();
    });
    startDownload(asset).finally(() => {
      // The attempt's own state update may already be the final one.
      settled();
    });
  });
}

/** Starts a download if one isn't already running for this asset; otherwise no-ops. */
export function startDownload(asset: CatalogModel): Promise<void> {
  // Manual start (user tapped Retry/Download): any pending auto-retry chain
  // is superseded — clear it and start the counter fresh.
  clearAutoRetry(asset.id);
  return startDownloadInternal(asset);
}

/** Automatic retry path: keeps the attempt counter so the chain stays bounded. */
function startDownloadInternal(asset: CatalogModel): Promise<void> {
  const existing = inFlight.get(asset.id);
  if (existing) return existing;

  const now = Date.now();
  downloadTimestamps.set(asset.id, { lastBytes: 0, lastTime: now, startTime: now });

  state.set(asset.id, {
    downloading: true,
    progress: 0,
    error: null,
    bytesWritten: 0,
    bytesExpected: asset.sizeBytes,
    speedBytesPerSec: 0,
    etaSeconds: 0,
    phase: "downloading",
  });
  notify();

  // D-09: the chain takes the wake lock once (a retry attempt
  // finds it already held and reuses it); it is released where
  // the chain ends, below — never in this attempt's finally.
  holdChainWakeLock(asset.id);
  const promise = modelManager
    .downloadCatalogModel(asset, (p: DownloadProgress) => {
      if (p.phase === "verifying") {
        // D-14: verification re-reads the whole file to hash it, so its
        // byte counts are hashed bytes, not network bytes. The download
        // itself is complete: keep bytesWritten/progress at the full
        // size (no surface restarts the bar, and the setup wizard's sum
        // of downloaded bytes stays honest), no download speed/ETA is
        // computed from hashing, and the verification carries its own
        // progress under its phase.
        state.set(asset.id, {
          downloading: true,
          progress: 1,
          error: null,
          bytesWritten: p.totalBytesExpectedToWrite,
          bytesExpected: p.totalBytesExpectedToWrite,
          speedBytesPerSec: 0,
          etaSeconds: 0,
          phase: "verifying",
          verifyProgress:
            p.totalBytesExpectedToWrite > 0 ? p.totalBytesWritten / p.totalBytesExpectedToWrite : 0,
        });
        notify();
        return;
      }
      const progress = p.totalBytesExpectedToWrite > 0 ? p.totalBytesWritten / p.totalBytesExpectedToWrite : 0;
      const ts = downloadTimestamps.get(asset.id);
      const currentTime = Date.now();
      let speedBytesPerSec = 0;
      let etaSeconds = 0;

      if (ts) {
        const timeDiffSec = (currentTime - ts.lastTime) / 1000;
        if (timeDiffSec >= 0.5) {
          const bytesDiff = p.totalBytesWritten - ts.lastBytes;
          speedBytesPerSec = Math.max(0, bytesDiff / timeDiffSec);
          ts.lastBytes = p.totalBytesWritten;
          ts.lastTime = currentTime;
        } else {
          const prev = state.get(asset.id);
          speedBytesPerSec = prev?.speedBytesPerSec ?? 0;
        }

        const remainingBytes = Math.max(0, p.totalBytesExpectedToWrite - p.totalBytesWritten);
        if (speedBytesPerSec > 0) {
          etaSeconds = Math.ceil(remainingBytes / speedBytesPerSec);
        }
      }

      state.set(asset.id, {
        downloading: true,
        progress,
        error: null,
        bytesWritten: p.totalBytesWritten,
        bytesExpected: p.totalBytesExpectedToWrite,
        speedBytesPerSec,
        etaSeconds,
        phase: "downloading",
      });
      notify();
    })
    .then(() => {
      clearAutoRetry(asset.id);
      releaseChainWakeLock(asset.id);
      state.set(asset.id, {
        downloading: false,
        progress: 1,
        error: null,
        bytesWritten: asset.sizeBytes,
        bytesExpected: asset.sizeBytes,
        speedBytesPerSec: 0,
        etaSeconds: 0,
        autoRetrying: false,
      });
      downloadTimestamps.delete(asset.id);
    })
    .catch((e: any) => {
      const failure = e instanceof DownloadFailure ? e : null;
      const attempts = autoRetryAttempts.get(asset.id) ?? 0;
      // Meta #3: transient failures get bounded automatic retries with
      // backoff+jitter. Permanent/resource failures surface immediately —
      // retrying them automatically cannot help.
      if (failure && failure.kind === "transient" && attempts < MAX_AUTO_RETRIES) {
        const nextAttempt = attempts + 1;
        autoRetryAttempts.set(asset.id, nextAttempt);
        const delayMs = retryDelayMs(nextAttempt);
        let remainingSec = Math.ceil(delayMs / 1000);
        state.set(asset.id, {
          downloading: false,
          progress: 0,
          error: null, // not a final error yet — we're retrying
          errorCode: failure.code,
          canResume: failure.canResume,
          bytesWritten: failure.bytesReceived,
          bytesExpected: asset.sizeBytes,
          autoRetrying: true,
          retryAttempt: nextAttempt,
          maxAutoRetries: MAX_AUTO_RETRIES,
          nextRetryInSeconds: remainingSec,
        });
        notify();
        autoRetryCountdowns.set(
          asset.id,
          setInterval(() => {
            remainingSec = Math.max(0, remainingSec - 1);
            const s = state.get(asset.id);
            if (s?.autoRetrying) {
              state.set(asset.id, { ...s, nextRetryInSeconds: remainingSec });
              notify();
            }
          }, 1000)
        );
        autoRetryTimers.set(
          asset.id,
          setTimeout(() => {
            // Fire the retry: clear only the timer handles, KEEP the attempt
            // counter so the chain stays bounded across attempts.
            const t = autoRetryTimers.get(asset.id);
            if (t) clearTimeout(t);
            autoRetryTimers.delete(asset.id);
            const c = autoRetryCountdowns.get(asset.id);
            if (c) clearInterval(c);
            autoRetryCountdowns.delete(asset.id);
            startDownloadInternal(asset);
          }, delayMs)
        );
        downloadTimestamps.delete(asset.id);
        return;
      }
      // Final failure: retries exhausted, non-transient, or unknown error.
      clearAutoRetry(asset.id);
      releaseChainWakeLock(asset.id);
      state.set(asset.id, {
        downloading: false,
        progress: 0,
        // DownloadFailure messages are resolved through i18n (English
        // fallback); anything else keeps its original message.
        error: failure ? downloadFailureUserMessage(failure) : (e?.message ?? String(e)),
        errorCode: failure?.code,
        canResume: failure ? failure.canResume : false,
        // Record how far the download got even on failure — the UI and a
        // retry decision need the honest byte count, not a blank.
        bytesWritten: failure?.bytesReceived,
        bytesExpected: asset.sizeBytes,
        autoRetrying: false,
      });
      downloadTimestamps.delete(asset.id);
    })
    .finally(() => {
      // D-09: the wake lock is NOT released here — it belongs to
      // the chain (see holdChainWakeLock), and a transient failure
      // continues the chain into its backoff with the lock held.
      inFlight.delete(asset.id);
      inFlightAssets.delete(asset.id);
      notify();
    });

  inFlight.set(asset.id, promise);
  inFlightAssets.set(asset.id, asset);
  return promise;
}
