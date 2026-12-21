/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Mapas sin red: cuentas de la proyección Web Mercator (EPSG:3857) que
 * usan las teselas de OpenStreetMap. Todo es aritmética pura: el visor
 * trabaja en «píxeles de mundo» a un zoom dado, donde el mundo entero mide
 * `tileSize * 2^zoom` de lado.
 */

/** Latitud máxima de Web Mercator (el mundo queda cuadrado). */
export const MAX_LAT = 85.0511287798066;

/** Radio de la Tierra que usa Web Mercator (WGS 84, semieje mayor). */
const EARTH_RADIUS_M = 6378137;

export function clampLat(lat: number): number {
  return Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
}

/** Longitud llevada a [-180, 180). */
export function wrapLon(lon: number): number {
  const w = ((((lon + 180) % 360) + 360) % 360) - 180;
  return w === -180 && lon > 0 ? 180 : w;
}

/** Lado del mundo en píxeles a un zoom (que puede ser fraccionario). */
export function worldSize(zoom: number, tileSize: number): number {
  return tileSize * Math.pow(2, zoom);
}

export interface WorldPoint {
  x: number;
  y: number;
}

/** Longitud y latitud a píxeles de mundo (origen arriba a la izquierda). */
export function lonLatToWorld(lon: number, lat: number, zoom: number, tileSize: number): WorldPoint {
  const size = worldSize(zoom, tileSize);
  const sin = Math.sin((clampLat(lat) * Math.PI) / 180);
  const x = ((lon + 180) / 360) * size;
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size;
  return { x, y };
}

/** Píxeles de mundo a longitud y latitud. */
export function worldToLonLat(x: number, y: number, zoom: number, tileSize: number): { lon: number; lat: number } {
  const size = worldSize(zoom, tileSize);
  const lon = (x / size) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / size;
  const lat = (180 / Math.PI) * Math.atan(Math.sinh(n));
  return { lon, lat };
}

/** Metros que mide un píxel en el suelo a esa latitud y zoom. */
export function metersPerPixel(lat: number, zoom: number, tileSize: number): number {
  return (Math.cos((clampLat(lat) * Math.PI) / 180) * 2 * Math.PI * EARTH_RADIUS_M) / worldSize(zoom, tileSize);
}

/** Fila TMS (la de MBTiles, origen abajo) a partir de la fila XYZ (origen arriba). */
export function xyzToTmsRow(z: number, y: number): number {
  return Math.pow(2, z) - 1 - y;
}

export interface TileRef {
  z: number;
  x: number;
  y: number;
  /** Posición de la esquina superior izquierda en pantalla, en píxeles. */
  left: number;
  top: number;
  /** Lado en pantalla, en píxeles (más que el de la tesela cuando hay sobrezoom). */
  size: number;
}

/**
 * Las teselas que cubren una ventana. `centerX/centerY` son píxeles de
 * mundo al zoom `zoom` (fraccionario); `dataZoom` es el zoom entero de
 * las teselas que se piden, que nunca pasa de `maxDataZoom` (por encima
 * se estiran: sobrezoom). Las teselas fuera del mundo no se piden.
 */
export function visibleTiles(opts: {
  centerX: number;
  centerY: number;
  zoom: number;
  width: number;
  height: number;
  tileSize: number;
  minDataZoom: number;
  maxDataZoom: number;
  /**
   * 0.1.151 (el dueño: «que el diseño gráfico sea súper calidad»): píxeles
   * de la pantalla por punto y píxeles de cada tesela guardada. Si la
   * tesela se estiraría más de un 20 % en la pantalla, se usa la del nivel
   * siguiente (más detalle, más nítida), si el pack la trae.
   */
  pixelRatio?: number;
  tilePixels?: number;
}): TileRef[] {
  const { centerX, centerY, zoom, width, height, tileSize } = opts;
  if (!(width > 0 && height > 0 && tileSize > 0) || !Number.isFinite(zoom)) return [];
  let dataZoom = Math.max(opts.minDataZoom, Math.min(opts.maxDataZoom, Math.round(zoom)));
  const pr = opts.pixelRatio ?? 1;
  const tp = opts.tilePixels ?? tileSize;
  if (tileSize * Math.pow(2, zoom - dataZoom) * pr > tp * 1.2 && dataZoom < opts.maxDataZoom) dataZoom += 1;
  const scale = Math.pow(2, zoom - dataZoom);
  const shown = tileSize * scale;
  // Esquina superior izquierda de la ventana en píxeles de mundo (zoom de datos, a escala de pantalla).
  const left = centerX - width / 2;
  const top = centerY - height / 2;
  const count = Math.pow(2, dataZoom);
  const x0 = Math.max(0, Math.floor(left / shown));
  const y0 = Math.max(0, Math.floor(top / shown));
  const x1 = Math.min(count - 1, Math.floor((left + width) / shown));
  const y1 = Math.min(count - 1, Math.floor((top + height) / shown));
  const out: TileRef[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      out.push({ z: dataZoom, x, y, left: x * shown - left, top: y * shown - top, size: shown });
    }
  }
  return out;
}

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export function boundsContain(b: Bounds, lon: number, lat: number): boolean {
  return lon >= b.west && lon <= b.east && lat >= b.south && lat <= b.north;
}

/**
 * F5-2: ¿la tesela (z, x, y) toca los límites del pack? El visor solo
 * marca «tesela no disponible» dentro de ellos: fuera del pack no hay
 * tesela que echar en falta, y dentro, una tesela que el pack no trae
 * no puede disfrazarse de descampado.
 */
export function tileIntersectsBounds(z: number, x: number, y: number, b: Bounds): boolean {
  const nw = worldToLonLat(x * 256, y * 256, z, 256);
  const se = worldToLonLat((x + 1) * 256, (y + 1) * 256, z, 256);
  return se.lon >= b.west && nw.lon <= b.east && nw.lat >= b.south && se.lat <= b.north;
}

/**
 * Lleva un centro (píxeles de mundo) a que la ventana no salga de los
 * límites del pack. Si la ventana es más grande que los límites, centra.
 */
export function clampCenterToBounds(
  centerX: number,
  centerY: number,
  zoom: number,
  width: number,
  height: number,
  tileSize: number,
  b: Bounds
): WorldPoint {
  const nw = lonLatToWorld(b.west, b.north, zoom, tileSize);
  const se = lonLatToWorld(b.east, b.south, zoom, tileSize);
  const clampAxis = (c: number, lo: number, hi: number, span: number): number => {
    if (hi - lo <= span) return (lo + hi) / 2;
    return Math.max(lo + span / 2, Math.min(hi - span / 2, c));
  };
  return {
    x: clampAxis(centerX, nw.x, se.x, width),
    y: clampAxis(centerY, nw.y, se.y, height),
  };
}

/**
 * Distancia en metros entre dos puntos (fórmula del semiverseno). Sirve
 * para la escala y para «a qué distancia está el pack».
 */
export function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Una barra de escala «redonda»: el mayor valor 1, 2 o 5 × 10^n metros
 * que cabe en `maxPx` píxeles. Devuelve metros y su ancho en píxeles.
 */
export function niceScale(metersPerPx: number, maxPx: number): { meters: number; px: number } {
  if (!(metersPerPx > 0) || !(maxPx > 0)) return { meters: 0, px: 0 };
  const maxM = metersPerPx * maxPx;
  const pow = Math.pow(10, Math.floor(Math.log10(maxM)));
  const steps = [5, 2, 1];
  let meters = pow;
  for (const s of steps) {
    if (s * pow <= maxM) {
      meters = s * pow;
      break;
    }
  }
  return { meters, px: meters / metersPerPx };
}
