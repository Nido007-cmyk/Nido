/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { requireNativeModule, requireOptionalNativeModule, EventEmitter } from "expo-modules-core";

/**
 * GPS y brújula en el propio teléfono, sin red.
 *
 * La posición sale solo del receptor de satélites (GPS_PROVIDER de
 * Android). No se usa la ubicación por red ni los servicios de Google, y
 * nada de lo que llega aquí se envía ni se guarda: vive en la pantalla
 * del mapa mientras está abierta.
 */

/** Un fijo del GPS. */
export interface GeoFix {
  latitude: number;
  longitude: number;
  /** Radio de precisión horizontal en metros (68 %). */
  accuracyM: number;
  /** Hora del fijo (ms desde 1970, reloj del GPS). */
  timeMs: number;
  /** false cuando es el último fijo conocido, aún sin uno nuevo. */
  live: boolean;
  /** Altura sobre el elipsoide WGS 84, si el receptor la da. */
  ellipsoidAltitudeM?: number;
  /** Altura sobre el nivel del mar (Android 14+ y solo si el aparato la calcula). */
  mslAltitudeM?: number;
  speedMps?: number;
  /** Rumbo de marcha (no de la brújula), en grados desde el norte verdadero. */
  courseDeg?: number;
}

/** Estado del receptor. -1 = el aparato no lo dice. */
export interface GpsStatus {
  enabled: boolean;
  satellitesUsed: number;
  satellitesVisible: number;
}

export type CompassAccuracy = "unreliable" | "low" | "medium" | "high" | "unknown";

/** Lectura de la brújula: rumbo magnético del borde superior del teléfono. */
export interface HeadingReading {
  magneticDeg: number;
  accuracy: CompassAccuracy;
}

export type LocationPermission = "precise" | "approximate" | "none";
export type StartLocationResult = "started" | "no-permission" | "approximate-only" | "no-gps" | "error" | "unavailable";
export type StartHeadingResult = "started" | "no-sensor" | "error" | "unavailable";

interface NidoGeoNative {
  hasGps(): boolean;
  isGpsEnabled(): boolean;
  locationPermission(): LocationPermission;
  hasCompass(): boolean;
  declination(latitude: number, longitude: number, altitudeM: number, timeMs: number): number;
  startLocation(minIntervalMs: number): StartLocationResult;
  stopLocation(): void;
  startHeading(): StartHeadingResult;
  stopHeading(): void;
  openLocationSettings(): boolean;
  addListener?(eventName: string): void;
  removeListeners?(count: number): void;
}

function load(): NidoGeoNative | null {
  try {
    return requireNativeModule<NidoGeoNative>("NidoGeo");
  } catch {
    // Un build sin el módulo (o las pruebas): todo responde «no hay».
    return null;
  }
}

const Native = load();

/** El módulo nativo está en este build. */
export function isAvailable(): boolean {
  return Native !== null;
}

export function hasGps(): boolean {
  try {
    return Native?.hasGps() ?? false;
  } catch {
    return false;
  }
}

export function isGpsEnabled(): boolean {
  try {
    return Native?.isGpsEnabled() ?? false;
  } catch {
    return false;
  }
}

export function locationPermission(): LocationPermission {
  try {
    return Native?.locationPermission() ?? "none";
  } catch {
    return "none";
  }
}

export function hasCompass(): boolean {
  try {
    return Native?.hasCompass() ?? false;
  } catch {
    return false;
  }
}

/**
 * Declinación magnética en grados (este positivo) según el modelo
 * geomagnético que trae Android (sin red). NaN si no se puede calcular.
 */
export function declination(latitude: number, longitude: number, altitudeM = 0, timeMs = Date.now()): number {
  try {
    const d = Native?.declination(latitude, longitude, altitudeM, timeMs);
    return typeof d === "number" && Number.isFinite(d) ? d : Number.NaN;
  } catch {
    return Number.NaN;
  }
}

export function startLocation(minIntervalMs = 1000): StartLocationResult {
  try {
    return Native ? Native.startLocation(Math.round(minIntervalMs)) : "unavailable";
  } catch {
    return "error";
  }
}

export function stopLocation(): void {
  try {
    Native?.stopLocation();
  } catch {
    /* parar es de mejor esfuerzo: el módulo también para al destruirse */
  }
}

export function startHeading(): StartHeadingResult {
  try {
    return Native ? Native.startHeading() : "unavailable";
  } catch {
    return "error";
  }
}

export function stopHeading(): void {
  try {
    Native?.stopHeading();
  } catch {
    /* parar es de mejor esfuerzo: el módulo también para al destruirse */
  }
}

/** Abre los ajustes de ubicación del sistema para encender el GPS. */
export function openLocationSettings(): boolean {
  try {
    return Native?.openLocationSettings() ?? false;
  } catch {
    return false;
  }
}

type Sub = { remove: () => void };
const NOOP: Sub = { remove: () => undefined };

function listen<T>(eventName: string, listener: (event: T) => void): Sub {
  try {
    if (!Native || typeof Native.addListener !== "function") return NOOP;
    const emitter = new EventEmitter(Native as never);
    const sub = emitter.addListener(eventName as never, listener as never);
    return { remove: () => sub.remove() };
  } catch {
    return NOOP;
  }
}

export function addLocationListener(listener: (fix: GeoFix) => void): Sub {
  return listen("onLocation", listener);
}

export function addGpsStatusListener(listener: (status: GpsStatus) => void): Sub {
  return listen("onGpsStatus", listener);
}

export function addHeadingListener(listener: (reading: HeadingReading) => void): Sub {
  return listen("onHeading", listener);
}

// ------------------------------------------------- red de calles e imágenes
//
// Lo pesado de los mapas, fuera del hilo de la pantalla (StreetEngine.kt,
// NidoStreetsModule.kt). `path` es siempre la de un pack ya verificado.

export interface NativeRoute {
  status: "ok" | "off-network" | "no-route" | "cancelled";
  /** Seis números por tramo: metro inicial, final, largo, clase, permisos y puntos. */
  legs: number[];
  /** lat y lon de los puntos de todos los tramos, seguidos. */
  points: number[];
  /** El nombre de la calle de cada tramo ("" si no tiene). */
  names: string[];
}

export interface NativeStreetHit {
  name: string;
  lat: number;
  lon: number;
  /** 3 empieza igual, 2 una palabra empieza igual, 1 lo contiene. */
  score: number;
}

interface NidoStreetsNative {
  attach(pack: string, path: string): boolean;
  open(pack: string): Promise<number>;
  wantRoute(id: number): boolean;
  route(pack: string, id: number, from: number[], to: number[], mode: "foot" | "car"): Promise<NativeRoute>;
  searchStreets(pack: string, query: string, from: number[] | null, limit: number): Promise<NativeStreetHit[]>;
  tile(pack: string, z: number, x: number, row: number): Promise<string | null>;
  close(pack: string): Promise<boolean>;
}

const Streets = requireOptionalNativeModule<NidoStreetsNative>("NidoStreets");
let routeSeq = 0;
let packSeq = 0;

/** ¿Este build trae el motor de calles? */
export function hasStreets(): boolean {
  return typeof Streets?.route === "function" && typeof Streets?.attach === "function";
}

const streets = (): NidoStreetsNative => {
  if (!Streets) throw new Error("NidoStreets no está en este build");
  return Streets;
};

/**
 * MN-8: cada apertura de un pack tiene su propia llave en el motor nativo.
 * Antes el motor se identificaba por la ruta del fichero, y al reabrir el
 * mismo mapa (tras actualizarlo, o al volver a la pantalla enseguida) el
 * cierre del pack viejo soltaba la red y la conexión de imágenes que ya
 * usaba el nuevo, o el nuevo leía imágenes de la conexión vieja, que
 * apuntaba al fichero anterior. Con una llave por apertura, cerrar una
 * apertura solo suelta lo suyo. Las demás funciones reciben esta llave.
 */
export function attachStreets(path: string): string {
  const pack = `${++packSeq}`;
  streets().attach(pack, path);
  return pack;
}

/** Monta la red de calles de esa apertura. Devuelve cuántos tramos tiene. */
export async function openStreets(pack: string): Promise<number> {
  return streets().open(pack);
}

/** Busca una ruta. Una petición nueva cancela la anterior ("cancelled"). */
export async function streetRoute(
  pack: string,
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  mode: "foot" | "car",
): Promise<NativeRoute> {
  const id = ++routeSeq;
  streets().wantRoute(id);
  return streets().route(pack, id, [from.lat, from.lon], [to.lat, to.lon], mode);
}

export async function searchStreetNames(
  pack: string,
  query: string,
  from: { lat: number; lon: number } | null,
  limit: number,
): Promise<NativeStreetHit[]> {
  return streets().searchStreets(pack, query, from ? [from.lat, from.lon] : null, limit);
}

/** La imagen (z, x, fila TMS) como data URI, o null si el pack no la trae. */
export async function mapTile(pack: string, z: number, x: number, row: number): Promise<string | null> {
  return streets().tile(pack, z, x, row);
}

/** Suelta la red y la conexión de imágenes de esa apertura, y solo de esa. */
export async function closeStreets(pack: string): Promise<void> {
  try {
    await Streets?.close(pack);
  } catch {
    /* cerrar es de mejor esfuerzo: el módulo también suelta todo al destruirse */
  }
}
