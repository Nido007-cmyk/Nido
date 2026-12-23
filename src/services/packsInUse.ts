/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Las guías y los números de emergencia que trae el APK, puestos en la
 * variante del modelo de búsqueda en uso (src/models/firstRunPacks.ts).
 *
 * Con la otra variante, una guía solo se encuentra por palabras sueltas. Pasaba
 * en un teléfono en inglés con NIDO en español: las guías se ponían al primer
 * arranque, con el idioma del teléfono, y el buscador se elegía después. «¿Qué
 * hago si alguien se atraganta?» contestaba que no había ninguna guía hasta
 * cerrar y volver a abrir la app (tablet emulada, 2026-12-22). Por eso se llama
 * al arrancar, al entrar en el chat y al cambiar de buscador.
 *
 * La otra variante se borra: son las mismas guías, salían dos veces en la lista,
 * y si hiciera falta vuelve a estar en el APK.
 */
import i18n from "../i18n";
import { MODEL_CATALOG } from "../models/manifest";
import { ModelManager } from "../models/ModelManager";
import { getActiveModelId } from "../models/settings";
import { BUNDLED_PACK_ASSET_DIR, BUNDLED_PACK_BASE_IDS, installBundledPacks, recordBundledPacksOutcome } from "../models/firstRunPacks";
import { DEFAULT_EMBEDDING_ID, defaultEmbeddingIdForLanguage, embeddingModelById, MULTILINGUAL_EMBEDDING_ID, packIdForEmbedding } from "../rag/packVariants";

const modelManager = new ModelManager();
let queue: Promise<void> = Promise.resolve();
/** El buscador para el que ya están puestas todas en esta sesión. */
let placedFor: string | null = null;

/** Las guías ya no están puestas: se borró todo, o empieza una prueba. */
export function forgetPlacedPacks(): void {
  placedFor = null;
}

/** Idempotente y nunca lanza: lo que ya está en su variante no se toca. Dos a la vez van en fila. */
export function ensureBundledPacks(): Promise<void> {
  queue = queue.then(put).catch((e: unknown) => {
    const error = e instanceof Error ? e.message : String(e);
    console.warn("[bundledPacks]", error);
    // La pestaña de Emergencia avisa y sirve la tabla fija.
    recordBundledPacksOutcome({ error });
  });
  return queue;
}

async function put(): Promise<void> {
  // El buscador que la persona ya usa; en una instalación nueva, el mismo que
  // elegirá el asistente: multilingüe en español y portugués, bge en inglés.
  const stored = await getActiveModelId("embedding").catch(() => null); // silencio-justificado: sin poder leerlo, el de una instalación nueva
  const embeddingId = stored && embeddingModelById(stored) ? stored : defaultEmbeddingIdForLanguage(i18n.language);
  if (embeddingId === placedFor) return;
  const result = await installBundledPacks({
    catalog: MODEL_CATALOG,
    packIdFor: (baseId) => packIdForEmbedding(baseId, embeddingId),
    install: (asset) => modelManager.installBundled(asset, BUNDLED_PACK_ASSET_DIR),
  });
  recordBundledPacksOutcome(result);
  if (result.failed.length > 0) console.warn("[bundledPacks] sin instalar:", JSON.stringify(result.failed));
  else placedFor = embeddingId;

  const other = embeddingId === MULTILINGUAL_EMBEDDING_ID ? DEFAULT_EMBEDDING_ID : MULTILINGUAL_EMBEDDING_ID;
  for (const baseId of BUNDLED_PACK_BASE_IDS) {
    // Solo si la buena está puesta: nunca se queda sin ninguna.
    if (!result.installed.includes(packIdForEmbedding(baseId, embeddingId))) continue;
    const twin = MODEL_CATALOG.find((m) => m.id === packIdForEmbedding(baseId, other));
    if (!twin || !(await modelManager.statusOf(twin)).present) continue;
    const { closeAllPacks } = await import("../rag/packs");
    await closeAllPacks();
    await modelManager.deleteModel(twin);
  }
}
