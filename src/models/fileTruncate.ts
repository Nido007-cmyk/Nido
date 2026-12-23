/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * fileTruncate.ts — recortar un fichero en nativo (DN-1, auditoría 2026-12-23).
 *
 * Para qué: una reanudación que el servidor contesta con un error ya ha
 * añadido el cuerpo del error al parcial (D-03). Antes, para poder deshacerlo,
 * se copiaba todo lo bajado a una instantánea `.next` en cada reanudación: con
 * el disco justo no había sitio para esa copia y la descarga dejaba de poder
 * reanudarse. Recortar el parcial al tamaño que tenía antes protege lo mismo
 * sin duplicar nada.
 *
 * La parte nativa vive en modules/download-wake-lock (FileHashCore.truncateTo).
 * Un build sin ella (o las pruebas) devuelve false/null y quien llama decide.
 */

interface TruncateNative {
  canTruncateNatively?: () => boolean;
  truncateFileNative?: (uri: string, size: number) => Promise<number>;
}

async function native(): Promise<TruncateNative | null> {
  try {
    const mod = (await import("download-wake-lock")) as TruncateNative;
    return typeof mod.truncateFileNative === "function" && typeof mod.canTruncateNatively === "function" && mod.canTruncateNatively()
      ? mod
      : null;
  } catch {
    return null; // silencio-justificado: sin el módulo nativo este build no recorta y manda la vía de la copia
  }
}

/** ¿Este build puede recortar un fichero? */
export async function canTruncateFiles(): Promise<boolean> {
  return (await native()) !== null;
}

/**
 * Deja el fichero en sus primeros `size` bytes. Devuelve el tamaño final, o
 * null si este build no puede recortar. Lanza si el recorte falla.
 */
export async function truncateFileTo(uri: string, size: number): Promise<number | null> {
  const mod = await native();
  if (!mod?.truncateFileNative) return null;
  return mod.truncateFileNative(uri, size);
}
