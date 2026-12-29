/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { MAP_CATALOG, type CatalogModel } from "../models/manifest";
import { boundsContain, distanceMeters, MAX_LAT, type Bounds } from "./tileMath";

/**
 * Mapas sin red: los packs de mapa que ofrece el catálogo firmado y cuál
 * cubre un punto. La lista sale del catálogo que viaja dentro de la app;
 * no se consulta ningún servidor para saber qué mapas hay.
 */

export function mapPackBounds(asset: Pick<CatalogModel, "mapBounds">): Bounds | null {
  const b = asset.mapBounds;
  if (!b || b.length !== 4 || b.some((v) => !Number.isFinite(v))) return null;
  const [west, south, east, north] = b;
  if (west >= east || south >= north) return null;
  // M-3 (caza de errores de la casa, 2026-12-16): la misma vara que
  // parseMapPackMeta aplica a los límites del propio pack. Sin rango,
  // una entrada de catálogo fuera de rango podía elegir un pack para
  // puntos que el pack no cubre y el mapa salía en blanco.
  if (west < -180 || east > 180) return null;
  if (south < -MAX_LAT - 1e-9 || north > MAX_LAT + 1e-9) return null;
  return { west, south, east, north };
}

/** Los packs de mapa del catálogo (hoy, los que la casa haya firmado). */
export function mapPacks(catalog: readonly CatalogModel[] = MAP_CATALOG): CatalogModel[] {
  return catalog.filter((m) => m.kind === "map" && m.format === "mbtiles-raster" && !m.hidden);
}

/** Distancia del punto al borde más cercano de la zona (0 si está dentro). */
export function distanceToBounds(b: Bounds, lat: number, lon: number): number {
  if (boundsContain(b, lon, lat)) return 0;
  const clampedLat = Math.max(b.south, Math.min(b.north, lat));
  const clampedLon = Math.max(b.west, Math.min(b.east, lon));
  return distanceMeters(lat, lon, clampedLat, clampedLon);
}

/** Metros que separan el punto del borde más cercano de la zona por dentro (0 en el borde o fuera). */
export function depthInside(b: Bounds, lat: number, lon: number): number {
  if (!boundsContain(b, lon, lat)) return 0;
  return Math.min(
    distanceMeters(lat, lon, b.south, lon),
    distanceMeters(lat, lon, b.north, lon),
    distanceMeters(lat, lon, lat, b.west),
    distanceMeters(lat, lon, lat, b.east),
  );
}

/**
 * Ordena los packs para quien está en (lat, lon): primero los que le
 * cubren, y de ellos el que le deja más lejos del borde; luego los demás
 * por cercanía. Sin posición, el orden del catálogo.
 *
 * Antes ganaba el más pequeño. Con mapas vecinos que se solapan (los de
 * Cuba) eso podía abrir uno con la persona pegada al borde, y el hospital
 * de al lado quedaba en el otro mapa: «el hospital más cercano» salía a
 * kilómetros. Todos los packs se dibujan con el mismo detalle, así que el
 * pequeño no enseña más. A igualdad, el pequeño, que pesa menos.
 */
export function rankMapPacks(
  packs: readonly CatalogModel[],
  here: { lat: number; lon: number } | null,
  /** MN-6: la zona de verdad de un pack ya abierto (la de su fichero), si se sabe. */
  boundsOf: (p: CatalogModel) => Bounds | null = mapPackBounds,
): CatalogModel[] {
  if (!here) return [...packs];
  const scored = packs.map((p, i) => {
    const b = boundsOf(p);
    const dist = b ? distanceToBounds(b, here.lat, here.lon) : Number.POSITIVE_INFINITY;
    const depth = b ? depthInside(b, here.lat, here.lon) : 0;
    const area = b ? (b.east - b.west) * (b.north - b.south) : Number.POSITIVE_INFINITY;
    return { p, i, dist, depth, area };
  });
  scored.sort((a, b) => a.dist - b.dist || b.depth - a.depth || a.area - b.area || a.i - b.i);
  return scored.map((s) => s.p);
}

export function packCovers(asset: Pick<CatalogModel, "mapBounds">, lat: number, lon: number): boolean {
  const b = mapPackBounds(asset);
  return b ? boundsContain(b, lon, lat) : false;
}

/**
 * El país bajo el que sale cada mapa en la lista. No viaja en el catálogo
 * firmado: se deduce del id. Un mapa nuevo de otro país necesita su línea
 * aquí y su nombre en `mapScreen.packs.country`; una prueba lo exige.
 */
export type MapCountry = "cu" | "us" | "other";

const COUNTRY_BY_ID: ReadonlyArray<readonly [prefix: string, country: MapCountry]> = [
  ["map-cuba-", "cu"],
  ["map-tucson", "us"],
  ["map-san-diego", "us"],
];

export function mapCountry(id: string): MapCountry {
  return COUNTRY_BY_ID.find(([prefix]) => id.startsWith(prefix))?.[1] ?? "other";
}

/** Los mapas por país. Los países, y los mapas de cada uno, en el orden en que llegan. */
export function groupMapPacks(packs: readonly CatalogModel[]): Array<{ country: MapCountry; packs: CatalogModel[] }> {
  const groups = new Map<MapCountry, CatalogModel[]>();
  for (const p of packs) {
    const country = mapCountry(p.id);
    const list = groups.get(country);
    if (list) list.push(p);
    else groups.set(country, [p]);
  }
  return [...groups].map(([country, list]) => ({ country, packs: list }));
}
