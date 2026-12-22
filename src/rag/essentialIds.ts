/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Cómo se nombran en la base las entradas de la enciclopedia de la app (essentials.ts). */
export type EssentialsLang = "es" | "en" | "pt";
export const ESSENTIALS_LANGS: readonly EssentialsLang[] = ["es", "en", "pt"];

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
