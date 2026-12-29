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
  return [...catalog.filter((m) => m.kind === "map" && m.format === "mbtiles-raster" && !m.hidden), ...MUESTRA];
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

// SOLO EN LA RAMA DE PRUEBAS: los mapas de Cuba del borrador, para ver la lista. No se pueden bajar.
function muestra(id: string, caja: number[], mb: number): CatalogModel {
  return { id, kind: "map", format: "mbtiles-raster", label: id, filename: `maps/${id}.mbtiles`, sizeBytes: mb * 1_000_000, sha256: "0".repeat(64), sourceUrl: "https://example.invalid/x", license: "ODbL 1.0 (OpenStreetMap contributors)", description: "", required: false, mapBounds: caja } as unknown as CatalogModel;
}
const MUESTRA: CatalogModel[] = [
  muestra("map-cuba-guane-mantua-sandino", [-84.48, 22.02, -83.64, 22.78], 133),
  muestra("map-cuba-guanahacabibes", [-84.99, 21.72, -83.3, 22.12], 52),
  muestra("map-cuba-pinar-del-rio-vinales", [-83.86, 22.08, -82.7, 23.06], 219),
  muestra("map-cuba-la-habana-artemisa-mayabeque", [-82.87, 22.52, -81.56, 23.22], 344),
  muestra("map-cuba-isla-de-la-juventud", [-83.24, 21.4, -82.4, 22.12], 65),
  muestra("map-cuba-cayo-largo-canarreos", [-82.45, 21.5, -81.31, 21.92], 8),
  muestra("map-cuba-cienaga-de-zapata-oeste", [-82.86, 22.07, -81.66, 22.55], 34),
  muestra("map-cuba-matanzas-varadero-cardenas", [-81.73, 22.59, -80.32, 23.31], 245),
  muestra("map-cuba-cienfuegos-playa-giron", [-81.73, 21.93, -80.32, 22.66], 259),
  muestra("map-cuba-santa-clara-sagua-caibarien", [-80.39, 22.19, -79.3, 23.18], 235),
  muestra("map-cuba-sancti-spiritus-trinidad", [-80.5, 21.59, -79.3, 22.46], 271),
  muestra("map-cuba-ciego-de-avila-jatibonico", [-79.49, 21.59, -78.52, 22.7], 258),
  muestra("map-cuba-moron-cayo-coco-esmeralda", [-78.76, 21.59, -77.58, 22.59], 235),
  muestra("map-cuba-jardines-de-la-reina", [-79.61, 20.62, -78.53, 21.66], 50),
  muestra("map-cuba-camaguey-florida", [-78.59, 20.44, -77.73, 21.66], 218),
  muestra("map-cuba-nuevitas-guaimaro", [-77.8, 20.47, -77.1, 21.97], 248),
  muestra("map-cuba-las-tunas-puerto-padre", [-77.21, 20.32, -76.37, 21.66], 299),
  muestra("map-cuba-holguin-banes-gibara", [-76.44, 20.43, -75.51, 21.31], 219),
  muestra("map-cuba-moa-sagua-de-tanamo", [-75.57, 20.43, -74.55, 20.83], 74),
  muestra("map-cuba-niquero-pilon-media-luna", [-77.78, 19.79, -76.89, 20.4], 95),
  muestra("map-cuba-santiago-de-cuba-bayamo", [-77.24, 19.85, -75.61, 20.5], 294),
  muestra("map-cuba-guantanamo-baracoa", [-75.68, 19.84, -74.1, 20.5], 223),
];
