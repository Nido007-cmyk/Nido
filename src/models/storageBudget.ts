/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Decides whether a download fits: within the bounty's 50GB total budget
 * for the app and all its offline assets, and within the phone's free
 * space. Pure, so it's testable; ModelManager supplies the measurements.
 */

/** Room kept for the app itself (APK, runtime files), which isn't measured on disk here. */
export const APP_RESERVE_BYTES = 1024 ** 3;
/** Free space to leave on the phone after a download. */
export const FREE_SPACE_MARGIN_BYTES = 512 * 1024 ** 2;

export interface StorageCheckInput {
  /** Bytes NIDO already uses on disk (models, knowledge base, database), excluding partial downloads. */
  usedBytes: number;
  /**
   * Bytes other downloads (running or paused) still have to write:
   * their full size minus what they already staged on disk (D-04).
   * Their staged bytes already sit inside usedBytes, so this is the
   * remaining claim only — counting their full size here as well
   * charged every staged byte twice.
   */
  reservedBytes: number;
  /** Size of the file to download. */
  downloadBytes: number;
  /** Bytes of this file already on disk from a paused download. */
  alreadyDownloadedBytes: number;
  /**
   * F5-6: bytes transitorios que el intento va a duplicar en disco
   * además de lo que descargue: la instantánea `.next` del parcial que
   * una reanudación copia antes de tocar el staging (ModelManager,
   * D-03). Mientras el intento vive, en disco hay parcial + copia, así
   * que la puerta cobra la copia entera aquí; sin esto, un teléfono
   * que pasaba la puerta con el margen justo se quedaba sin disco a
   * mitad de la reanudación (hasta +398 MB con el pack de San Diego).
   */
  snapshotBytes?: number;
  /** The phone's free space, or null if unknown. */
  freeDiskBytes: number | null;
  budgetBytes: number;
}

export type StorageCheck =
  | { ok: true; projectedBytes: number }
  | {
      ok: false;
      reason: "budget" | "disk";
      projectedBytes: number;
      /**
       * DN-1 (auditoría 2026-12-23): con reason "disk", el espacio libre que
       * la comprobación de verdad pide (lo que falta, lo que aún necesitan las
       * otras descargas, la instantánea si la hay y el margen). El mensaje a
       * la persona dice esta cifra: decía solo lo que falta por bajar y salía
       * «necesita 1,2 GB pero solo hay 3 GB».
       */
      neededFreeBytes?: number;
      message: string;
    };

// L-32: el cómputo divide por 1024³ (binario): la etiqueta es GiB.
const gb = (b: number) => `${(b / 1024 ** 3).toFixed(1)}GiB`;

export function checkStorageForDownload(input: StorageCheckInput): StorageCheck {
  const snapshotBytes = Math.max(input.snapshotBytes ?? 0, 0);
  const projectedBytes = APP_RESERVE_BYTES + input.usedBytes + input.reservedBytes + input.downloadBytes + snapshotBytes;
  if (projectedBytes > input.budgetBytes) {
    return {
      ok: false,
      reason: "budget",
      projectedBytes,
      message:
        `Not enough room in NIDO's ${gb(input.budgetBytes)} storage budget: this ${gb(input.downloadBytes)} download ` +
        `would bring the total to about ${gb(projectedBytes)}. Remove a model first.`,
    };
  }
  const stillNeeded = Math.max(input.downloadBytes - input.alreadyDownloadedBytes, 0);
  // D-04: the free-disk leg must charge what OTHER downloads still
  // have to write to the same disk, not just this download's own
  // remainder. Until now reservedBytes only fed the budget leg, so
  // two downloads admitted together could jointly overrun the disk
  // even though each one "fit" on its own.
  const neededFreeBytes = stillNeeded + input.reservedBytes + snapshotBytes + FREE_SPACE_MARGIN_BYTES;
  if (input.freeDiskBytes !== null && neededFreeBytes > input.freeDiskBytes) {
    return {
      ok: false,
      reason: "disk",
      projectedBytes,
      neededFreeBytes,
      message:
        (input.reservedBytes > 0
          ? `Not enough free space on this phone: the download needs ${gb(stillNeeded)} and other downloads ` +
            `still need ${gb(input.reservedBytes)} more, but only ${gb(input.freeDiskBytes)} is free. `
          : `Not enough free space on this phone: the download needs ${gb(stillNeeded)} and only ` +
            `${gb(input.freeDiskBytes)} is free. `) +
        (snapshotBytes > 0
          ? `Resuming also copies the ${gb(snapshotBytes)} already downloaded as a safety snapshot while it works. `
          : ``) +
        `Free up space or remove a model first.`,
    };
  }
  return { ok: true, projectedBytes };
}
