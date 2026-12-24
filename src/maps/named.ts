/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que tiene nombre en un mapa: barrios, parques, playas, museos,
 * aeropuertos, cruces de frontera, hoteles, restaurantes, comercios… (tabla
 * `named`, constructor 11). Antes solo se buscaban los puntos de ayuda y las
 * calles: «balboa park» encontraba la calle, no el parque (prueba en una
 * tablet emulada, 2026-12-21).
 *
 * Son decenas de miles: se buscan dentro de la base, en su hilo, y a la app
 * solo llegan las que casan. La clave de cada fila ya viene plegada con las
 * mismas reglas que `fold`.
 */
import { kindAsked } from "./kindWords";
import { ASKED_SCORE, fold, nameScore, type ScoredHit } from "./search";

/** Las clases, por importancia: a igual nombre, un barrio antes que una tienda. */
export const NAMED_KINDS = [
  "area", "airport", "border", "station", "park", "beach", "museum", "attraction", "school", "mall", "sport",
  "library", "theatre", "hotel", "office", "camp", "peak", "water", "health", "bank", "worship", "cemetery",
  "food", "charging", "parking", "building", "shop",
] as const;

const FEW = 40;

export interface NamedRow {
  kind: string;
  name: string;
  key: string;
  lat: number;
  lon: number;
}

/** Quién contesta la consulta: la base del pack, o la de una prueba. */
export type NamedQuery = (sql: string, params: (string | number)[]) => Promise<NamedRow[]>;

const weight = (kind: string) => {
  const i = (NAMED_KINDS as readonly string[]).indexOf(kind);
  return i < 0 ? 0 : 0.4 * (1 - i / NAMED_KINDS.length);
};

/**
 * Un sitio al que se va (un zoo, un parque, un museo, una playa) con lo
 * buscado como palabra entera en su nombre va delante de un negocio cuyo
 * nombre solo empieza por ella: al buscar «zoo» salía primero la
 * cafetería «Zoo Brew» y no el «Reid Park Zoo» (relevo 0.1.159). Queda
 * por encima de «empieza con esas palabras» (3,5) y, con su peso, nunca
 * por encima de un nombre exacto (4).
 */
export const PLACE_WORD_SCORE = 3.6;
const PLACE_KINDS: ReadonlySet<string> = new Set([
  "area", "airport", "border", "station", "park", "beach", "museum", "attraction", "school", "mall", "sport",
  "library", "theatre", "camp", "peak", "water", "worship", "cemetery",
]);

/** Cuánto se parece: igual, empieza igual, está entre sus palabras o es otro de sus nombres. */
export function namedScore(row: NamedRow, q: string): number {
  const name = fold(row.name);
  const word = PLACE_KINDS.has(row.kind) && (` ${name} `.includes(` ${q} `) || ` ${row.key} `.includes(` ${q} `)) ? PLACE_WORD_SCORE : 0;
  const base = Math.max(nameScore(name, q), word, ` ${name}`.includes(` ${q}`) || ` ${row.key} `.includes(` ${q} `) ? 2 : 1);
  return base + weight(row.kind);
}

/**
 * Busca por palabras («park balboa» también encuentra «Balboa Park»); si lo
 * escrito es una clase («museo», «playa»), las más cercanas de esa clase.
 */
export async function searchNamed(
  run: NamedQuery,
  query: string,
  kindLabel: (kind: string) => string,
  from: { lat: number; lon: number } | null,
): Promise<ScoredHit[]> {
  const q = fold(query);
  const words = q.split(" ").filter(Boolean);
  if (q.length < 2) return [];
  const at = from ?? { lat: 0, lon: 0 };
  // Plano a esta escala: basta para ordenar por cercanía dentro de un mapa.
  const near = "(lat - ?) * (lat - ?) + (lon - ?) * (lon - ?) * ?";
  const where = [at.lat, at.lat, at.lon, at.lon, Math.cos((at.lat * Math.PI) / 180) ** 2];
  const cols = "SELECT kind, name, key, lat, lon FROM named WHERE";
  const byName = run(
    `${cols} ${words.map(() => "key LIKE ?").join(" AND ")} ORDER BY key LIKE ? DESC, ${from ? near : "length(name)"} LIMIT ${FEW}`,
    [...words.map((w) => `% ${w}%`), ` ${q}%`, ...(from ? where : [])],
  );
  const asked = kindAsked(q);
  const kinds = NAMED_KINDS.filter((k) => k === asked || (q.length >= 3 && ` ${fold(kindLabel(k))}`.includes(` ${q}`)));
  const byKind = kinds.length > 0
    ? run(`${cols} kind IN (${kinds.map(() => "?").join(",")}) ORDER BY ${from ? near : "length(name)"} LIMIT ${FEW}`, [...kinds, ...(from ? where : [])])
    : Promise.resolve([]);
  const out = new Map<string, ScoredHit>();
  const add = (row: NamedRow, score: number) => {
    const id = `${row.kind}|${row.name}|${row.lat}|${row.lon}`;
    if ((out.get(id)?.score ?? -1) >= score) return;
    out.set(id, { score, hit: { kind: row.kind, name: row.name, lat: row.lat, lon: row.lon, source: "place", distanceM: null } });
  };
  for (const row of await byName) add(row, namedScore(row, q));
  // Como con los puntos de ayuda: la clase que se pide va delante; la que solo se parece, detrás del nombre.
  for (const row of await byKind) add(row, row.kind === asked ? ASKED_SCORE : 1.5);
  return [...out.values()];
}
