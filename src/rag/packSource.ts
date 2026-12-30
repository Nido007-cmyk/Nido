/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * packSource.ts — 0.1.55: lo puro de «leer la fuente entera». Un trozo de
 * un pack se identifica como `pack:<packId>:<fila>`; la guía entera son
 * todas las filas con el mismo título, en orden. La idea de abrir la fuente
 * entera la vimos en BOAR; el diseño y el código son de NIDO.
 */

export interface PackChunkRef {
  packId: string;
  rowId: number;
}

/** `pack:<packId>:<fila>` → sus partes; null si no es un trozo de pack. */
export function parsePackChunkId(chunkId: string | undefined | null): PackChunkRef | null {
  if (!chunkId || !chunkId.startsWith("pack:")) return null;
  const rest = chunkId.slice(5);
  const cut = rest.lastIndexOf(":");
  if (cut <= 0) return null;
  const packId = rest.slice(0, cut);
  const rowText = rest.slice(cut + 1);
  if (!/^\d+$/.test(rowText)) return null;
  const rowId = Number(rowText);
  return Number.isSafeInteger(rowId) ? { packId, rowId } : null;
}

export interface PackSourcePart {
  id: number;
  body: string;
  /** La parte que la respuesta usó. */
  used: boolean;
}

export interface PackSourceDoc {
  title: string;
  /** De dónde sale la guía (columna `source` del pack: la fuente oficial). */
  source: string;
  parts: PackSourcePart[];
}

/** Tope de partes que se enseñan (una guía de NIDO Esencial tiene pocas). */
export const MAX_SOURCE_PARTS = 200;

/**
 * Las filas que van seguidas a la usada. Un pack se escribe guía por guía:
 * otra guía con el mismo título (la de otro idioma) está en otro tramo.
 */
export function runAround<T extends { id: number }>(rows: readonly T[], id: number): T[] {
  const at = rows.findIndex((r) => r.id === id);
  if (at < 0) return [];
  let from = at;
  let to = at;
  while (from > 0 && rows[from - 1].id === rows[from].id - 1) from--;
  while (to < rows.length - 1 && rows[to + 1].id === rows[to].id + 1) to++;
  return rows.slice(from, to + 1);
}

/** Marca la parte usada; si no está entre las leídas, la doc no vale. */
export function markUsedPart(
  title: string,
  source: string,
  rows: Array<{ id: number; body: string }>,
  usedRowId: number,
): PackSourceDoc | null {
  if (!rows.some((r) => r.id === usedRowId)) return null;
  return {
    title,
    source,
    parts: rows.slice(0, MAX_SOURCE_PARTS).map((r) => ({ id: r.id, body: r.body, used: r.id === usedRowId })),
  };
}

/**
 * Título de la GUÍA a partir del título de un trozo. Los packs de guías
 * titulan cada trozo «Guía — Apartado» (scripts/build-knowledge-pack.mjs);
 * los de Wikipedia, con el título del artículo. Sin esto, «leer la guía
 * entera» abría solo un apartado.
 */
export function guideTitleOf(chunkTitle: string): string {
  const cut = chunkTitle.indexOf(" — ");
  return cut > 0 ? chunkTitle.slice(0, cut) : chunkTitle;
}

/** Patrón LIKE (con ESCAPE '\\') para los apartados de una guía: «Guía — %». */
export function sectionLikePattern(guideTitle: string): string {
  return `${guideTitle.replace(/[\\%_]/g, (c) => `\\${c}`)} — %`;
}

const BASED_ON: Record<string, string> = { es: "(basado en: ", en: "(based on: ", pt: "(com base em: " };

/**
 * La línea de fuentes de una guía, como se enseña: con « · » en vez de guion largo y
 * el «basado en» en el idioma de la persona. Los paquetes en portugués lo traen en
 * inglés y van firmados: el dato no se toca, solo se cambia al pintarlo.
 */
export function guideSourceLine(source: string, lang: string): string {
  return source
    .trim()
    .replace(/\s+—\s+/g, " · ")
    .replace(/\((?:based on|basado en): /, BASED_ON[lang.slice(0, 2)] ?? BASED_ON.en);
}
