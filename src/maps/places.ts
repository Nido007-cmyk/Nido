/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Mapas sin red, «Lugares cerca» (pasada del dueño en la Tab A9+, 0.1.151:
 * «dónde están las leyendas o cómo se navega a los lugares»).
 *
 * Los packs del constructor 3 traen la tabla `pois` con cada punto de ayuda
 * (clase, nombre, latitud, longitud). Aquí, sin red y sin ningún servicio:
 * - la leyenda de cada clase (el mismo color y símbolo que el constructor
 *   dibuja; scripts/check-map-pack-builder.py compara las dos listas);
 * - la distancia en línea recta (haversine) y el rumbo inicial desde la
 *   posición, para la lista y para la flecha que guía hasta el lugar.
 *
 * No hay rutas por calles: la flecha señala el lugar en línea recta y el
 * mapa enseña las calles para llegar.
 */

export type PoiGlyph = "none" | "cross" | "shield" | "flame" | "bolt" | "drop" | "people" | "roof" | "door" | "pump" | "basket";

export interface PoiKind {
  id: string;
  /** Color del cuadrado en el mapa, [r, g, b]. */
  rgb: readonly [number, number, number];
  glyph: PoiGlyph;
}

/**
 * Las clases del constructor 3, en el orden de la leyenda (lo más urgente
 * primero). Deben coincidir con POIS de scripts/build-map-pack.py.
 */
export const POI_KINDS: readonly PoiKind[] = [
  { id: "hospital", rgb: [200, 40, 40], glyph: "cross" },
  { id: "clinic", rgb: [200, 40, 40], glyph: "cross" },
  { id: "pharmacy", rgb: [40, 150, 70], glyph: "cross" },
  { id: "defibrillator", rgb: [190, 30, 120], glyph: "bolt" },
  { id: "police", rgb: [60, 60, 70], glyph: "shield" },
  { id: "fire_station", rgb: [220, 90, 30], glyph: "flame" },
  { id: "drinking_water", rgb: [0, 100, 100], glyph: "drop" },
  { id: "shelter", rgb: [150, 110, 80], glyph: "roof" },
  { id: "assembly_point", rgb: [120, 110, 20], glyph: "people" },
  { id: "toilets", rgb: [110, 70, 150], glyph: "door" },
  { id: "fuel", rgb: [110, 70, 40], glyph: "pump" },
  { id: "supermarket", rgb: [230, 160, 0], glyph: "basket" },
];

/**
 * La leyenda de los packs del constructor 2 (el primer Tucson publicado):
 * siete clases, solo color y cruz. Se enseña tal cual para que la leyenda
 * diga la verdad sobre lo que ese pack dibuja.
 */
export const POI_KINDS_V2: readonly PoiKind[] = [
  { id: "hospital", rgb: [200, 40, 40], glyph: "cross" },
  { id: "clinic", rgb: [200, 40, 40], glyph: "cross" },
  { id: "pharmacy", rgb: [40, 150, 70], glyph: "cross" },
  { id: "police", rgb: [60, 60, 70], glyph: "none" },
  { id: "fire_station", rgb: [220, 90, 30], glyph: "none" },
  { id: "defibrillator", rgb: [0, 140, 110], glyph: "none" },
  { id: "drinking_water", rgb: [0, 100, 100], glyph: "none" },
];

export function poiKind(id: string): PoiKind | undefined {
  return POI_KINDS.find((k) => k.id === id);
}

/** La versión del constructor que escribió el pack («NIDO build-map-pack.py 3, …»), o null. */
export function builderVersionOf(builder: string | null | undefined): number | null {
  const m = /build-map-pack\.py\s+(\d+)/.exec(builder ?? "");
  return m ? Number(m[1]) : null;
}

/** La leyenda que corresponde a lo que el pack dibuja de verdad. */
export function legendFor(builderVersion: number | null): readonly PoiKind[] {
  if (builderVersion !== null && builderVersion >= 3) return POI_KINDS;
  // Los packs del constructor 1 y 2 (y uno sin la clave) dibujan las siete
  // clases de antes, solo con color.
  return POI_KINDS_V2;
}

export interface Place {
  kind: string;
  name: string;
  lat: number;
  lon: number;
}

export interface PlaceNear extends Place {
  /** Metros en línea recta. */
  distanceM: number;
  /** Rumbo inicial desde la posición, en grados verdaderos (0 = norte). */
  bearingDeg: number;
}

const R = 6371008.8; // radio medio de la Tierra (m), el de la IUGG
const rad = (d: number) => (d * Math.PI) / 180;

/** Distancia en línea recta (gran círculo), en metros. */
export function distanceM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Rumbo inicial de 1 a 2, en grados verdaderos [0, 360). */
export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/**
 * Hacia dónde girar la flecha en pantalla: el rumbo al lugar menos el rumbo
 * del teléfono, en (-180, 180]. Sin brújula, el rumbo absoluto (norte arriba,
 * como el mapa).
 */
export function arrowAngle(bearing: number, headingDeg: number | null): number {
  const rel = headingDeg === null || !Number.isFinite(headingDeg) ? bearing : bearing - headingDeg;
  let a = ((rel % 360) + 360) % 360;
  if (a > 180) a -= 360;
  return a;
}

/** Los lugares más cercanos, de una clase o de todas, ordenados por distancia. */
export function nearestPlaces(
  places: readonly Place[],
  lat: number,
  lon: number,
  opts: { kind?: string | null; limit?: number } = {},
): PlaceNear[] {
  const limit = opts.limit ?? 5;
  const out: PlaceNear[] = [];
  for (const p of places) {
    if (opts.kind && p.kind !== opts.kind) continue;
    out.push({ ...p, distanceM: distanceM(lat, lon, p.lat, p.lon), bearingDeg: bearingDeg(lat, lon, p.lat, p.lon) });
  }
  out.sort((a, b) => a.distanceM - b.distanceM || a.name.localeCompare(b.name));
  return out.slice(0, limit);
}

/** Las clases presentes en un pack, en el orden de la leyenda. */
export function kindsPresent(places: readonly Place[]): string[] {
  const have = new Set(places.map((p) => p.kind));
  return POI_KINDS.map((k) => k.id).filter((id) => have.has(id));
}

/**
 * Llegada: dentro de 25 m, o dentro del error del GPS si es mayor (hasta
 * 60 m), se da por llegado. Más cerca de eso la flecha ya no es fiable.
 */
export function arrived(distance: number, accuracyM: number | null | undefined): boolean {
  const acc = accuracyM !== null && accuracyM !== undefined && Number.isFinite(accuracyM) ? accuracyM : 0;
  return distance <= Math.max(25, Math.min(60, acc));
}

/** Filas de la tabla `pois` a lugares válidos (se descarta lo que no cuadra). */
export function placesFromRows(rows: ReadonlyArray<{ kind: unknown; name: unknown; lat: unknown; lon: unknown }>): Place[] {
  const out: Place[] = [];
  for (const r of rows) {
    const kind = typeof r.kind === "string" ? r.kind : "";
    const lat = Number(r.lat);
    const lon = Number(r.lon);
    if (!poiKind(kind) || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    out.push({ kind, name: typeof r.name === "string" ? r.name.trim() : "", lat, lon });
  }
  return out;
}
