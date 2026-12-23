/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { EventEmitter, requireOptionalNativeModule } from "expo-modules-core";

interface DownloadWakeLockNativeModule {
  acquire(): boolean;
  release(): void;
  startAnswering?(title: string, text: string, channelName: string): boolean;
  stopAnswering?(): void;
  startDownloading?(title: string, text: string, channelName: string): boolean;
  stopDownloading?(): void;
}

// Optional: a JS bundle reloaded onto an older build without this module
// must keep downloading, just without the wake lock.
const native = requireOptionalNativeModule<DownloadWakeLockNativeModule>("DownloadWakeLock");

/** Acquires the PARTIAL_WAKE_LOCK "NIDO:ModelDownload". No-op if already held. */
export function acquireDownloadWakeLock(): boolean {
  return native?.acquire() ?? false;
}

/** Releases it. Safe to call when not held. */
export function releaseDownloadWakeLock(): void {
  native?.release();
}

/**
 * 0.1.55: «NIDO está respondiendo…» (servicio en primer plano) mientras la IA
 * escribe. false si no se pudo (build viejo sin la función, sin contexto).
 */
export function startAnsweringKeepAlive(title: string, text: string, channelName: string): boolean {
  return native?.startAnswering?.(title, text, channelName) ?? false;
}

/** Lo para. Seguro aunque no esté activo. */
export function stopAnsweringKeepAlive(): void {
  native?.stopAnswering?.();
}

/**
 * 0.1.151: «Descargando en NIDO» (servicio en primer plano dataSync) mientras
 * haya descargas, para que salir de la app no las corte. false si no se pudo.
 */
export function startDownloadKeepAlive(title: string, text: string, channelName: string): boolean {
  return native?.startDownloading?.(title, text, channelName) ?? false;
}

/** Lo para. Seguro aunque no esté activo. */
export function stopDownloadKeepAlive(): void {
  native?.stopDownloading?.();
}

// ---------------------------------------------------------------- SHA-256

interface NidoFileHashNative {
  sha256(id: string, uri: string): Promise<string>;
  /** DN-1: recorta el fichero a `size` bytes (nunca alarga). Builds anteriores no la traen. */
  truncate?(uri: string, size: number): Promise<number>;
  cancel(id: string): boolean;
  addListener?(eventName: string): void;
  removeListeners?(count: number): void;
}

const hashNative = requireOptionalNativeModule<NidoFileHashNative>("NidoFileHash");
let hashSeq = 0;

/** ¿Este build comprueba ficheros en código nativo? */
export function canHashNatively(): boolean {
  return typeof hashNative?.sha256 === "function";
}

/**
 * SHA-256 (hexadecimal) de un fichero, en código nativo y fuera del hilo de la
 * pantalla. Lanza si no se puede leer entero. null si se canceló con `signal`.
 */
export async function sha256FileNative(
  uri: string,
  opts: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<string | null> {
  if (!hashNative) throw new Error("NidoFileHash no está en este build");
  if (opts.signal?.aborted) return null;
  const id = `h${++hashSeq}`;
  const onAbort = () => hashNative.cancel(id);
  opts.signal?.addEventListener("abort", onAbort);
  const sub = opts.onProgress
    ? new EventEmitter(hashNative as never).addListener("onHashProgress" as never, ((e: { id: string; done: number; total: number }) => {
        if (e.id === id) opts.onProgress?.(e.done, e.total);
      }) as never)
    : null;
  try {
    return (await hashNative.sha256(id, uri)) || null;
  } finally {
    sub?.remove();
    opts.signal?.removeEventListener("abort", onAbort);
  }
}

/** ¿Este build recorta ficheros en nativo? (DN-1: proteger un parcial al reanudar sin copiarlo.) */
export function canTruncateNatively(): boolean {
  return typeof hashNative?.truncate === "function";
}

/**
 * Deja el fichero en sus primeros `size` bytes, en nativo y fuera de la cola
 * común de los módulos. Devuelve el tamaño final. Lanza si no se puede (no
 * está, o es más corto que `size`: nunca alarga).
 */
export async function truncateFileNative(uri: string, size: number): Promise<number> {
  if (!hashNative?.truncate) throw new Error("NidoFileHash.truncate no está en este build");
  return hashNative.truncate(uri, size);
}
