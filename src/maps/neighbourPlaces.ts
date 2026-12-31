/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * neighbourPlaces.ts: lo más cercano puede estar en el mapa de al lado.
 *
 * NIDO buscaba el hospital solo en el mapa abierto. Con los 22 de Cuba, medido
 * el 2026-12-31, en 648 de 8.667 lugares con nombre el más cercano estaba en
 * otro: en Altagracia salía uno a 50 km habiendo uno a 15. Aquí se miran también
 * los demás mapas que hay en el teléfono, y solo los que pueden tener algo más
 * cerca que lo ya encontrado.
 */
import type { CatalogModel } from "../models/manifest";
import { distanceToBounds, mapPackBounds } from "./mapPacks";
import type { OpenMapPack } from "./mbtiles";
import { distanceM, nearestPlaces, type Place, type PlaceNear } from "./places";

/** Más allá no se busca: para eso se abre el mapa de allí. */
export const NEIGHBOUR_REACH_M = 100_000;
/** El mismo sitio en dos mapas que se solapan. */
const SAME_M = 30;

export interface NeighbourDeps {
  packs: readonly CatalogModel[];
  installed(asset: CatalogModel): Promise<boolean>;
  openPack(asset: CatalogModel): Promise<Pick<OpenMapPack, "places" | "close"> | null>;
}

const same = (a: Place, b: Place): boolean => a.kind === b.kind && distanceM(a.lat, a.lon, b.lat, b.lon) < SAME_M;

/** Los más cercanos, con los de los mapas vecinos. `found` son los del mapa abierto, de cerca a lejos. */
export async function nearestAcross(
  found: readonly PlaceNear[],
  openId: string,
  at: { lat: number; lon: number },
  opts: { kind: string; limit: number },
  deps: NeighbourDeps,
): Promise<PlaceNear[]> {
  let best = [...found].slice(0, opts.limit);
  const far = (): number => (best.length < opts.limit ? NEIGHBOUR_REACH_M : best[best.length - 1]!.distanceM);
  const others = deps.packs
    .filter((p) => p.id !== openId)
    .map((p) => ({ p, b: mapPackBounds(p) }))
    .flatMap(({ p, b }) => (b ? [{ p, away: distanceToBounds(b, at.lat, at.lon) }] : []))
    .sort((a, b) => a.away - b.away);
  for (const { p, away } of others) {
    // Van de cerca a lejos: si este mapa empieza más allá de lo encontrado, los demás también.
    if (away >= far()) break;
    if (!(await deps.installed(p))) continue;
    const pack = await deps.openPack(p);
    if (!pack) continue;
    try {
      const more = nearestPlaces(await pack.places(), at.lat, at.lon, opts).filter((x) => x.distanceM < NEIGHBOUR_REACH_M && !best.some((y) => same(x, y)));
      best = [...best, ...more].sort((a, b) => a.distanceM - b.distanceM).slice(0, opts.limit);
    } finally {
      await pack.close().catch(() => undefined); // silencio-justificado: cerrar un mapa ya leído es de mejor esfuerzo
    }
  }
  return best;
}

/** Los puntos de ayuda de los mapas vecinos a menos de `reachM`, sin los que ya cubre el abierto. */
export async function placesAround(openId: string, at: { lat: number; lon: number }, covered: (p: Place) => boolean, reachM: number, deps: NeighbourDeps): Promise<Place[]> {
  const out: Place[] = [];
  for (const p of deps.packs) {
    const b = p.id === openId ? null : mapPackBounds(p);
    if (!b || distanceToBounds(b, at.lat, at.lon) >= reachM || !(await deps.installed(p))) continue;
    const pack = await deps.openPack(p);
    if (!pack) continue;
    try {
      for (const x of await pack.places()) if (!covered(x) && distanceM(at.lat, at.lon, x.lat, x.lon) < reachM && !out.some((y) => same(x, y))) out.push(x);
    } finally {
      await pack.close().catch(() => undefined); // silencio-justificado: cerrar un mapa ya leído es de mejor esfuerzo
    }
  }
  return out;
}
