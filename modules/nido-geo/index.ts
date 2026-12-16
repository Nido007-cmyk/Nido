/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { requireNativeModule, EventEmitter } from "expo-modules-core";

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
