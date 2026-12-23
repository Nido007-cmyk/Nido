/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Mapas sin red, búsqueda (2026-12-16, el dueño: «el mejor mapa del
 * mercado»). Busca, sin red, entre los lugares del pack (por su nombre o
 * por su clase: «hospital», «agua») y entre los nombres de calle de su red
 * («speedway»). Sin acentos ni mayúsculas; si lo escrito es una clase, los
 * de esa clase van primero, y entre los que casan igual de bien, el más
 * cercano.
 */

import { kindAsked } from "./kindWords";
import { distanceM, POI_KINDS, type Place } from "./places";
import { edgePoints, type StreetGraph } from "./routing";

export interface SearchHit {
  kind: string;
  name: string;
  lat: number;
  lon: number;
  /** "place" (punto de ayuda) o "street" (calle de la red). */
  source: "place" | "street";
  distanceM: number | null;
}

export function fold(s: string): string {
  return s
    .normalize("NFD")
    // M-111: TODA la categoría de marcas (categoría M), no solo el
    // rango latino U+0300–U+036F: el virama devanagari o las vocales
    // cortas del árabe no casaban con letra ni número y el paso
    // siguiente las convertía en espacio, partiendo la palabra en dos.
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    // M-111: la ß se pliega a «ss», como la busca quien la escribe sin ella.
    .replace(/ß/g, "ss")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** 3 empieza igual, 2 una palabra empieza igual, 1 lo contiene, 0 nada. */
export function matchScore(text: string, query: string): number {
  return matchScoreFolded(fold(text), fold(query));
}

/** La misma puntuación sobre textos YA plegados (M-102). */
function matchScoreFolded(t: string, q: string): number {
  if (!q || !t) return 0;
  if (t.startsWith(q)) return 3;
  if (t.split(" ").some((w) => w.startsWith(q))) return 2;
  if (q.length >= 3 && t.includes(q)) return 1;
  return 0;
}

/**
 * Lo que se busca es una clase («hospital», «gasolinera»): las de esa clase
 * van delante de cualquier nombre que empiece igual, y la más cercana la
 * primera. Al escribir «hospital» salía antes el parque «Hospitality Point»,
 * a 32 km, que el hospital a 800 m (tablet emulada, 2026-12-23).
 */
export const ASKED_SCORE = 5;

/** Un nombre plegado: 4 es ese, 3,5 empieza con esas palabras; el resto, como `matchScore`. */
export function nameScore(t: string, q: string): number {
  if (t === q && q) return 4;
  if (q && t.startsWith(`${q} `)) return 3.5;
  return matchScoreFolded(t, q);
}

const HELP_KINDS: ReadonlySet<string> = new Set(POI_KINDS.map((k) => k.id));
/** Con estas letras de la palabra ya se entiende qué punto de ayuda se busca: «hosp», «farm». */
const HELP_PREFIX = 4;

/**
 * M-102: el pliegue del corpus se calcula una vez por identidad de
 * array (caché débil del módulo): buscar en cada fijo del GPS o en
 * cada tecla no vuelve a plegar los miles de nombres del pack.
 */
interface FoldedPlace {
  place: Place;
  name: string;
  nameF: string;
}
const foldedPlacesCache = new WeakMap<readonly Place[], FoldedPlace[]>();
function foldedPlaces(places: readonly Place[]): FoldedPlace[] {
  let rows = foldedPlacesCache.get(places);
  if (!rows) {
    rows = places.map((p) => {
      const name = p.name;
      return { place: p, name, nameF: fold(name) };
    });
    foldedPlacesCache.set(places, rows);
  }
  return rows;
}

interface FoldedStreet {
  street: { name: string; lat: number; lon: number };
  name: string;
  nameF: string;
}
const foldedStreetsCache = new WeakMap<ReadonlyArray<{ name: string; lat: number; lon: number }>, FoldedStreet[]>();
function foldedStreets(streets: ReadonlyArray<{ name: string; lat: number; lon: number }>): FoldedStreet[] {
  let rows = foldedStreetsCache.get(streets);
  if (!rows) {
    rows = streets.map((s) => {
      const name = s.name;
      return { street: s, name, nameF: fold(name) };
    });
    foldedStreetsCache.set(streets, rows);
  }
  return rows;
}

/**
 * M-112: ¿la consulta es buscable? La vara es la longitud PLEGADA
 * (la misma que usa la búsqueda por dentro): «!!» o dos emojis se
 * pliegan a nada y nunca se buscó, así que la tarjeta no puede
 * afirmar «no hay nada con ese nombre».
 */
export function isSearchable(query: string): boolean {
  return fold(query).length >= 2;
}

/** Un acierto con su puntuación, antes de distancias ni cortes. */
export interface ScoredHit {
  hit: SearchHit;
  score: number;
}

/**
 * M-102: la pasada de puntuación, sin distancias. La consulta se
 * pliega una vez y el corpus llega plegado de la caché; el resultado
 * queda ordenado por puntuación y nombre, listo para que
 * `orderHits` aplique el fijo del momento sin re-puntuar nada.
 */
export function searchScored(
  query: string,
  places: readonly Place[],
  streets: ReadonlyArray<{ name: string; lat: number; lon: number }>,
  kindLabel: (kind: string) => string,
): ScoredHit[] {
  const q = fold(query);
  if (!isSearchable(query)) return [];
  // Las clases son pocas (una docena): se puntúan una vez por búsqueda y
  // con la etiqueta del idioma de ESTA llamada.
  const asked = kindAsked(q);
  const kindScores = new Map<string, number>();
  const kindScore = (kind: string): number => {
    let v = kindScores.get(kind);
    if (v === undefined) {
      const label = fold(kindLabel(kind));
      const helps = q.length >= HELP_PREFIX && HELP_KINDS.has(kind) && label.startsWith(q);
      v = kind === asked || helps ? ASKED_SCORE : matchScoreFolded(label, q) - 0.5;
      kindScores.set(kind, v);
    }
    return v;
  };
  const scored: ScoredHit[] = [];
  for (const row of foldedPlaces(places)) {
    const score = Math.max(nameScore(row.nameF, q), kindScore(row.place.kind));
    if (score <= 0) continue;
    scored.push({
      score,
      hit: { kind: row.place.kind, name: row.name, lat: row.place.lat, lon: row.place.lon, source: "place", distanceM: null },
    });
  }
  for (const row of foldedStreets(streets)) {
    const score = nameScore(row.nameF, q);
    if (score <= 0) continue;
    scored.push({
      score,
      hit: { kind: "street", name: row.name, lat: row.street.lat, lon: row.street.lon, source: "street", distanceM: null },
    });
  }
  scored.sort((a, b) => b.score - a.score || a.hit.name.localeCompare(b.hit.name));
  return scored;
}

/**
 * M-102: aplica el fijo (distancias), la ordenación de siempre
 * (puntuación, distancia, nombre) y el corte, sobre aciertos ya
 * puntuados. Un fijo nuevo reordena; nunca re-busca.
 */
export function orderHits(scored: readonly ScoredHit[], from: { lat: number; lon: number } | null, limit = 8): SearchHit[] {
  const withDist = scored.map((s) =>
    from ? { score: s.score, hit: { ...s.hit, distanceM: distanceM(from.lat, from.lon, s.hit.lat, s.hit.lon) } } : s,
  );
  withDist.sort(
    (a, b) => b.score - a.score || (a.hit.distanceM ?? 0) - (b.hit.distanceM ?? 0) || a.hit.name.localeCompare(b.hit.name),
  );
  return withDist.slice(0, limit).map((s) => s.hit);
}

/**
 * Un punto por calle: el centro del tramo más largo con ese nombre. Se
 * calcula una vez por red.
 */
export function streetIndex(g: StreetGraph): Array<{ name: string; lat: number; lon: number }> {
  const best = new Map<number, { len: number; edge: number }>();
  for (let e = 0; e < g.eName.length; e++) {
    const n = g.eName[e];
    if (n < 0) continue;
    const cur = best.get(n);
    if (!cur || g.eLen[e] > cur.len) best.set(n, { len: g.eLen[e], edge: e });
  }
  const out: Array<{ name: string; lat: number; lon: number }> = [];
  for (const [n, { edge }] of best) {
    const pts = edgePoints(g, edge);
    const mid = pts[Math.floor(pts.length / 2)];
    const lat = pts.length === 2 ? (pts[0][0] + pts[1][0]) / 2 : mid[0];
    const lon = pts.length === 2 ? (pts[0][1] + pts[1][1]) / 2 : mid[1];
    out.push({ name: g.names[n], lat, lon });
  }
  return out;
}

export function searchMap(
  query: string,
  places: readonly Place[],
  streets: ReadonlyArray<{ name: string; lat: number; lon: number }>,
  kindLabel: (kind: string) => string,
  from: { lat: number; lon: number } | null,
  limit = 8,
): SearchHit[] {
  return orderHits(searchScored(query, places, streets, kindLabel), from, limit);
}
