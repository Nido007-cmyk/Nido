/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Los vectores de los textos que trae NIDO, calculados al preparar la versión
 * (scripts/build-corpus-vectors.mjs) con los mismos dos modelos de búsqueda del
 * teléfono y en el formato int8 en que la base acaba guardándolos. Antes los
 * calculaba cada teléfono: 863 textos, o 5.863 con el conjunto completo, uno a
 * uno, y la primera pregunta esperaba a que terminara.
 *
 * Viajan en el APK (plugins/withBundledPacks.js), firmados con él; que
 * correspondan a los textos lo comprueba shippedVectors.test.ts en el CI.
 */
import * as FileSystem from "expo-file-system/legacy";
import { File } from "expo-file-system";
import { copyBundledAssetToFile } from "bundled-assets";
import index from "../../assets/corpus/vectors/index.json";

/** Cambia cuando cambian los archivos: la base vuelve a tomarlos una vez. */
export const SHIPPED_VECTORS_ID: string = index.id;

/** El vector del texto que ocupa el puesto `at` de su conjunto. */
export type ShippedVectors = (at: number) => Uint8Array;

/** Los de un conjunto para un modelo, o null si no los hay: entonces los calcula el teléfono, como antes. */
export async function loadShippedVectors(pack: string, modelSha256: string | null): Promise<ShippedVectors | null> {
  const count = (index.packs as Record<string, { count: number }>)[pack]?.count;
  const model = (index.models as Record<string, string>)[modelSha256 ?? ""];
  if (!count || !model) return null;
  const file = `${pack}.${model}.i8`;
  const copy = `${FileSystem.cacheDirectory}${file}`;
  try {
    await copyBundledAssetToFile(`vectors/${file}`, copy);
    const bytes = await new File(copy).bytes();
    if (bytes.length !== count * index.dims) throw new Error(`${bytes.length} bytes`);
    return (at) => bytes.slice(at * index.dims, (at + 1) * index.dims);
  } catch (e) {
    console.warn(`[vectors] ${file}:`, e instanceof Error ? e.message : String(e));
    return null;
  } finally {
    await FileSystem.deleteAsync(copy, { idempotent: true }).catch(() => {}); // silencio-justificado: es una copia en la caché, que Android vacía sola
  }
}
