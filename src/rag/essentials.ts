/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La enciclopedia que trae NIDO: el principio del artículo de Wikipedia de
 * unos 2.900 temas (assets/essentials, hechos por scripts/build-essentials.mjs)
 * en español, inglés y portugués, con los otros nombres de cada uno.
 *
 * Hasta la 0.1.156 la base eran 858 artículos, 303 de ellos al azar y en
 * inglés: a «¿cómo preparo una entrevista de trabajo?» la fuente más parecida
 * era la de Gandhi (tablet emulada, 2026-12-22).
 *
 * Los textos viajan en el APK como ficheros, no dentro del JavaScript. En la
 * base entra el idioma de la app, y los demás cuando se pregunta en ellos
 * (seedCorpus.ts).
 */
import * as FileSystem from "expo-file-system/legacy";
import { File } from "expo-file-system";
import { copyBundledAssetToFile } from "bundled-assets";
import index from "../../assets/essentials/vectors/index.json";

export type EssentialsLang = "es" | "en" | "pt";
export const ESSENTIALS_LANGS: readonly EssentialsLang[] = ["es", "en", "pt"];

/** Cuándo se tomaron los textos de Wikipedia. */
export const ESSENTIALS_DATE = "2026-12-22";

/** Cambia cuando cambian los textos o sus vectores: la base los vuelve a tomar una vez. */
export const ESSENTIALS_ID: string = index.id;

/** {número de Wikidata, título, texto, otros nombres}. */
export interface EssentialEntry {
  q: string;
  t: string;
  b: string;
  a: string[];
}

export const essentialChunkId = (lang: EssentialsLang, q: string): string => `wiki-${lang}-${q}`;

/** Idioma y número de una entrada, o null si el trozo no es de aquí. */
export function parseEssentialId(chunkId: string | undefined | null): { lang: EssentialsLang; q: string } | null {
  const m = /^wiki-(es|en|pt)-(Q\d+)$/.exec(chunkId ?? "");
  return m ? { lang: m[1] as EssentialsLang, q: m[2] } : null;
}

export const essentialSource = (lang: EssentialsLang, title: string): string =>
  `Wikipedia — https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

export const toEssentialsLang = (l: string | null | undefined): EssentialsLang => {
  const s = (l ?? "").slice(0, 2).toLowerCase();
  return s === "es" || s === "pt" ? s : "en";
};

/**
 * Copia un fichero de los que viajan en el APK a la caché, lo lee y lo borra.
 * null si no está o no se deja leer: se dice en el registro y la app sigue.
 */
async function readShipped<T>(name: string, read: (f: File) => Promise<T>): Promise<T | null> {
  const copy = `${FileSystem.cacheDirectory}essentials-${name.replace(/\W+/g, "-")}`;
  try {
    await copyBundledAssetToFile(`essentials/${name}`, copy);
    return await read(new File(copy));
  } catch (e) {
    console.warn(`[essentials] ${name}:`, e instanceof Error ? e.message : String(e));
    return null;
  } finally {
    await FileSystem.deleteAsync(copy, { idempotent: true }).catch(() => {}); // silencio-justificado: es una copia en la caché, que Android vacía sola
  }
}

export function loadEssentials(lang: EssentialsLang): Promise<EssentialEntry[] | null> {
  return readShipped(`${lang}.json`, async (f) => JSON.parse(await f.text()) as EssentialEntry[]);
}

/** El vector del texto que ocupa el puesto `at` de su idioma, para el modelo de búsqueda en uso; null si la app no lo trae. */
export async function loadEssentialVectors(lang: EssentialsLang, modelSha256: string | null): Promise<((at: number) => Uint8Array) | null> {
  const model = (index.models as Record<string, string>)[modelSha256 ?? ""];
  const name = `${lang}.${model}.i8`;
  const count = (index.counts as Record<string, number>)[lang];
  if (!model || !(name in index.files)) return null;
  const bytes = await readShipped(`vectors/${name}`, (f) => f.bytes());
  if (!bytes || bytes.length !== count * index.dims) return null;
  return (at) => bytes.slice(at * index.dims, (at + 1) * index.dims);
}
