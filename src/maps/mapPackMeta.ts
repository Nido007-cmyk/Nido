/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { MAX_LAT, type Bounds } from "./tileMath";

/**
 * Mapas sin red: lo que un pack de mapa dice de sí mismo (la tabla
 * `metadata` de MBTiles 1.3) y lo que NIDO exige antes de enseñarlo.
 * Lo escribe scripts/build-map-pack.py; la app solo lo lee y lo valida.
 * La firma del catálogo ya garantiza que los bytes son los publicados;
 * esta validación protege de un pack bien firmado pero mal construido.
 */

export const MAP_PACK_FORMAT = "nido-map-pack";
export const MAP_PACK_FORMAT_VERSION = 1;
/** Por encima de z17 un pack de región pesaría demasiado; nadie lo construye. */
export const MAX_PACK_ZOOM = 17;
/** Cuánto se deja estirar la última capa (sobrezoom) en el visor. */
export const OVERZOOM_LEVELS = 2;

export interface MapPackMeta {
  name: string;
  bounds: Bounds;
  center: { lon: number; lat: number; zoom: number };
  minZoom: number;
  maxZoom: number;
  tileSize: number;
  /** La línea de atribución que el mapa enseña siempre. */
  attribution: string;
  /** El aviso de licencia de los datos (ODbL) para el panel de créditos. */
  license: string;
  /** Fecha del extracto de OpenStreetMap del que salió el pack (AAAA-MM-DD). */
  osmDataDate: string | null;
  /** De dónde salió el extracto (texto, para los créditos). */
  source: string | null;
  tileCount: number | null;
  /** «NIDO build-map-pack.py 3, Pillow …»: qué constructor lo dibujó (leyenda). */
  builder: string | null;
  /** Puntos de ayuda en la tabla `pois` (constructor 3), o null si no la trae. */
  poiCount: number | null;
  /** Cuántas cosas con nombre trae la tabla `named` (constructor 11); null en los de antes. */
  namedCount: number | null;
  /** Versión de la red de calles (tabla `graph`, constructor 4), o null. */
  graphVersion: number | null;
}

export type MapPackMetaResult = { ok: true; meta: MapPackMeta } | { ok: false; reason: string };

function num(v: string | undefined): number {
  if (v === undefined || v.trim() === "") return Number.NaN;
  return Number(v);
}

function parseBounds(v: string | undefined): Bounds | null {
  if (!v) return null;
  const parts = v.split(",").map((p) => num(p));
  if (parts.length !== 4 || parts.some((p) => !Number.isFinite(p))) return null;
  const [west, south, east, north] = parts;
  if (west < -180 || east > 180 || west >= east) return null;
  if (south < -MAX_LAT - 1e-9 || north > MAX_LAT + 1e-9 || south >= north) return null;
  return { west, south, east, north };
}

/**
 * Valida la tabla `metadata` de un pack. Devuelve el porqué del rechazo
 * en una palabra estable (para el registro, no para la persona).
 */
export function parseMapPackMeta(rows: Record<string, string>): MapPackMetaResult {
  if (rows.nido_format !== MAP_PACK_FORMAT) return { ok: false, reason: "not-a-map-pack" };
  const version = num(rows.nido_format_version);
  if (version !== MAP_PACK_FORMAT_VERSION) return { ok: false, reason: "unsupported-version" };
  if (rows.format !== "png") return { ok: false, reason: "not-png" };
  const tileSize = num(rows.tile_size);
  if (tileSize !== 256 && tileSize !== 512) return { ok: false, reason: "bad-tile-size" };
  const minZoom = num(rows.minzoom);
  const maxZoom = num(rows.maxzoom);
  if (
    !Number.isInteger(minZoom) ||
    !Number.isInteger(maxZoom) ||
    minZoom < 0 ||
    maxZoom > MAX_PACK_ZOOM ||
    minZoom > maxZoom
  ) {
    return { ok: false, reason: "bad-zoom" };
  }
  const bounds = parseBounds(rows.bounds);
  if (!bounds) return { ok: false, reason: "bad-bounds" };
  const attribution = (rows.attribution ?? "").trim();
  // ODbL 4.3: el aviso de OpenStreetMap tiene que verse, y en su forma
  // canónica «© OpenStreetMap contributors», que es la que el constructor
  // escribe dentro de cada pack. Nombrar a OpenStreetMap de pasada no
  // basta: un pack con otra cosa en ese campo no se abre.
  if (!/©\s*openstreetmap\s+contributors/i.test(attribution))
    return { ok: false, reason: "no-attribution" };
  const license = (rows.license ?? "").trim();
  if (!/odbl|open database license/i.test(license)) return { ok: false, reason: "no-license" };

  const c = (rows.center ?? "").split(",").map((p) => num(p));
  const centerOk =
    c.length === 3 &&
    c.every((p) => Number.isFinite(p)) &&
    c[0] >= bounds.west &&
    c[0] <= bounds.east &&
    c[1] >= bounds.south &&
    c[1] <= bounds.north;
  const center = centerOk
    ? { lon: c[0], lat: c[1], zoom: Math.max(minZoom, Math.min(maxZoom, Math.round(c[2]))) }
    : {
        lon: (bounds.west + bounds.east) / 2,
        lat: (bounds.south + bounds.north) / 2,
        zoom: Math.max(minZoom, Math.min(maxZoom, minZoom + 2)),
      };
  const date = (rows.osm_data_date ?? "").trim();
  const tileCount = num(rows.tile_count);
  const poiCount = num(rows.nido_pois);
  const namedCount = num(rows.nido_named);
  const graphVersion = num(rows.nido_graph);
  return {
    ok: true,
    meta: {
      name: (rows.name ?? "").trim(),
      bounds,
      center,
      minZoom,
      maxZoom,
      tileSize,
      attribution,
      license,
      osmDataDate: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
      source: (rows.source ?? "").trim() || null,
      tileCount: Number.isInteger(tileCount) && tileCount >= 0 ? tileCount : null,
      builder: (rows.builder ?? "").trim() || null,
      poiCount: Number.isInteger(poiCount) && poiCount >= 0 ? poiCount : null,
      namedCount: Number.isInteger(namedCount) && namedCount >= 0 ? namedCount : null,
      graphVersion: Number.isInteger(graphVersion) && graphVersion > 0 ? graphVersion : null,
    },
  };
}
