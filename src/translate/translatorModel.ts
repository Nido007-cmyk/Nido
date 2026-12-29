/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * translatorModel.ts: el modelo hecho para traducir, que se descarga aparte.
 *
 * Es del tipo «translator» del catálogo: no contesta en el chat, solo lo carga
 * el traductor cara a cara mientras está abierto. En el teléfono cabe un modelo
 * de escribir a la vez, así que ocupa el sitio del que chatea y al cerrar se
 * descarga; el chat vuelve a cargar el suyo cuando haga falta. Si no está
 * descargado o no cabe, traduce el modelo del chat, como hasta ahora.
 */
import { MODEL_CATALOG, type CatalogModel } from "../models/manifest";
import { assetPresent } from "../vision/photoQuestion";

/** Los traductores que ofrece el catálogo, el mejor primero (son los de más peso). */
export function translatorAssets(catalog: readonly CatalogModel[] = MODEL_CATALOG): CatalogModel[] {
  return catalog.filter((m) => m.kind === "translator" && !m.hidden).sort((a, b) => b.sizeBytes - a.sizeBytes);
}

export async function installedTranslator(
  present: (asset: CatalogModel) => Promise<boolean> = assetPresent,
  catalog: readonly CatalogModel[] = MODEL_CATALOG,
): Promise<CatalogModel | null> {
  for (const m of translatorAssets(catalog)) if (await present(m)) return m;
  return null;
}

/** ¿Es el fichero de un traductor? El chat no puede contestar con él. */
export const isTranslatorFile = (filename: string | undefined, catalog: readonly CatalogModel[] = MODEL_CATALOG): boolean =>
  filename !== undefined && catalog.some((m) => m.kind === "translator" && m.filename === filename);

export interface SwapEngine {
  isLoaded: boolean;
  getModelInfo(): { filename: string } | null;
  load(filename: string): Promise<unknown>;
  unload(): Promise<void>;
}

/** Lo deja cargado. false: ahora no cabe o el fichero no pasó la comprobación. */
export async function loadTranslator(engine: SwapEngine, model: CatalogModel): Promise<boolean> {
  if (engine.isLoaded && engine.getModelInfo()?.filename === model.filename) return true;
  try {
    await engine.load(model.filename);
    return true;
  } catch (e) {
    console.warn(`[traductor] no se pudo cargar ${model.id}: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}

/** Al cerrar el traductor: deja sitio al modelo del chat. */
export async function dropTranslator(engine: SwapEngine): Promise<void> {
  if (engine.isLoaded && isTranslatorFile(engine.getModelInfo()?.filename)) await engine.unload();
}
