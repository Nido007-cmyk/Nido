/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Mapas sin red, búsqueda (2026-12-16, el dueño: «el mejor mapa del
 * mercado»). Busca, sin red, entre los lugares del pack (por su nombre o
 * por su clase: «hospital», «agua») y entre los nombres de calle de su red
 * («speedway»). Sin acentos ni mayúsculas, y el más cercano primero entre
 * los que casan igual de bien.
 */

import { distanceM, type Place } from "./places";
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
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** 3 empieza igual, 2 una palabra empieza igual, 1 lo contiene, 0 nada. */
export function matchScore(text: string, query: string): number {
  const t = fold(text);
  const q = fold(query);
  if (!q || !t) return 0;
  if (t.startsWith(q)) return 3;
  if (t.split(" ").some((w) => w.startsWith(q))) return 2;
  if (q.length >= 3 && t.includes(q)) return 1;
  return 0;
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
  if (fold(query).length < 2) return [];
  const scored: Array<{ hit: SearchHit; score: number }> = [];
  for (const p of places) {
    const score = Math.max(matchScore(p.name, query), matchScore(kindLabel(p.kind), query) - 0.5);
    if (score <= 0) continue;
    scored.push({
      score,
      hit: { kind: p.kind, name: p.name, lat: p.lat, lon: p.lon, source: "place", distanceM: from ? distanceM(from.lat, from.lon, p.lat, p.lon) : null },
    });
  }
  for (const s of streets) {
    const score = matchScore(s.name, query);
    if (score <= 0) continue;
    scored.push({
      score,
      hit: { kind: "street", name: s.name, lat: s.lat, lon: s.lon, source: "street", distanceM: from ? distanceM(from.lat, from.lon, s.lat, s.lon) : null },
    });
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      (a.hit.distanceM ?? 0) - (b.hit.distanceM ?? 0) ||
      a.hit.name.localeCompare(b.hit.name),
  );
  return scored.slice(0, limit).map((s) => s.hit);
}
