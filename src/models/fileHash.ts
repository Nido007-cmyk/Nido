/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * fileHash.ts — la huella de un fichero sin parar la pantalla (2026-12-21).
 *
 * El camino normal es el nativo (modules/download-wake-lock, FileHashCore.kt):
 * otro hilo y las instrucciones SHA del procesador. El de JavaScript queda
 * para un build sin esa parte y para las pruebas, y ya no puede ocupar el hilo
 * más de un parpadeo seguido: antes cedía cada 16 MiB, y sin JIT eso eran
 * muchos segundos con la app congelada en cada tramo.
 */

/** Lo que el cálculo en JavaScript puede ocupar el hilo seguido. */
export const JS_HASH_SLICE_MS = 12;
/** Trocitos en los que se mira el reloj. */
export const JS_HASH_STEP_BYTES = 32 * 1024;

export interface NativeHashOptions {
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

/**
 * El digest calculado en nativo. undefined: este build no lo trae, hay que
 * calcularlo aquí. null: se canceló. Lanza si el fichero no se pudo leer entero.
 */
export async function hashFileNatively(path: string, opts: NativeHashOptions = {}): Promise<string | null | undefined> {
  let mod: typeof import("download-wake-lock");
  try {
    mod = await import("download-wake-lock");
    if (!mod.canHashNatively()) return undefined;
  } catch {
    return undefined;
  }
  const digest = await mod.sha256FileNative(path, opts);
  if (digest !== null && !/^[0-9a-f]{64}$/.test(digest)) throw new Error("sha256: respuesta nativa inválida");
  return digest;
}

const now = (): number => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());

/** Cede el hilo cuando el tramo ya duró bastante. Uno por cálculo. */
export function makeYielder(sliceMs = JS_HASH_SLICE_MS): () => Promise<void> | null {
  let since = now();
  return () => {
    if (now() - since < sliceMs) return null;
    return new Promise<void>((resolve) =>
      setTimeout(() => {
        since = now();
        resolve();
      }, 0),
    );
  };
}
