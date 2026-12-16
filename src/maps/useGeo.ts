/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, PermissionsAndroid, Platform } from "react-native";
import * as NidoGeo from "nido-geo";
import type { GeoFix, GpsStatus, CompassAccuracy } from "nido-geo";
import { geoStatusOf, permissionFromAndroid, type GeoStatus, type PermissionState, type StartResult } from "./geoStatus";
import { smoothHeading, trueHeading } from "./heading";

/**
 * Mapas sin red: el GPS y la brújula mientras la pantalla del mapa está
 * abierta y en primer plano. Al cerrarla, o al pasar la app a segundo
 * plano, se apagan los dos: NIDO no sigue la posición en segundo plano,
 * no la guarda y no la envía. Todo lo de aquí vive en memoria.
 */

export interface HeadingState {
  /** Rumbo verdadero (el del mapa), suavizado. */
  trueDeg: number;
  /** Rumbo magnético, suavizado. */
  magneticDeg: number;
  /** Declinación usada (este positivo); NaN si aún no hay posición. */
  declinationDeg: number;
  accuracy: CompassAccuracy;
}

export interface GeoState {
  status: GeoStatus;
  permission: PermissionState;
  fix: GeoFix | null;
  gps: GpsStatus | null;
  heading: HeadingState | null;
  hasCompass: boolean;
  /** Pide el permiso (precisa y aproximada juntas, como exige Android 12+). */
  requestPermission: () => Promise<void>;
  /** Abre los ajustes de ubicación del sistema (para encender el GPS). */
  openGpsSettings: () => void;
  /** Abre los ajustes de la app (permiso bloqueado). */
  openAppSettings: () => void;
}

const FINE = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
const COARSE = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
const HEADING_ALPHA = 0.25;

async function currentPermission(): Promise<PermissionState> {
  if (Platform.OS !== "android") return "denied";
  try {
    const [fine, coarse] = await Promise.all([PermissionsAndroid.check(FINE), PermissionsAndroid.check(COARSE)]);
    if (fine) return "granted";
    return coarse ? "approximate" : "denied";
  } catch (e) {
    console.warn(`[maps] no se pudo leer el permiso de ubicación: ${e instanceof Error ? e.message : String(e)}`);
    return "denied";
  }
}

export function useGeo(active: boolean): GeoState {
  const [permission, setPermission] = useState<PermissionState>("unknown");
  const [start, setStart] = useState<StartResult>(null);
  const [fix, setFix] = useState<GeoFix | null>(null);
  const [gps, setGps] = useState<GpsStatus | null>(null);
  const [heading, setHeading] = useState<HeadingState | null>(null);
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [hasCompass] = useState(() => NidoGeo.hasCompass());
  const declination = useRef<number>(Number.NaN);
  const lastDeclAt = useRef<{ lat: number; lon: number } | null>(null);
  const smooth = useRef<{ mag: number | null }>({ mag: null });

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setForeground(s === "active"));
    return () => sub.remove();
  }, []);

  // Al volver a primer plano se relee el permiso: la persona pudo darlo en Ajustes.
  useEffect(() => {
    if (!active || !foreground) return;
    let cancelled = false;
    void currentPermission().then((p) => {
      if (!cancelled) setPermission(p);
    });
    return () => {
      cancelled = true;
    };
  }, [active, foreground]);

  const running = active && foreground;

  // GPS: solo con permiso preciso, solo con la pantalla abierta y delante.
  useEffect(() => {
    if (!running || permission !== "granted") {
      setStart(null);
      return;
    }
    const subs = [
      NidoGeo.addLocationListener((f) => {
        setFix(f);
        const prev = lastDeclAt.current;
        // La declinación cambia despacio: se recalcula al moverse unos 10 km.
        if (!prev || Math.abs(prev.lat - f.latitude) > 0.1 || Math.abs(prev.lon - f.longitude) > 0.1) {
          declination.current = NidoGeo.declination(f.latitude, f.longitude, f.ellipsoidAltitudeM ?? 0, f.timeMs);
          lastDeclAt.current = { lat: f.latitude, lon: f.longitude };
        }
      }),
      NidoGeo.addGpsStatusListener(setGps),
    ];
    setStart(NidoGeo.startLocation(1000));
    return () => {
      NidoGeo.stopLocation();
      for (const s of subs) s.remove();
      // M-1: el fijo que queda ya no está en directo; al volver, la
      // pantalla lo enseña como último conocido hasta que llegue otro.
      setFix((f) => (f ? { ...f, live: false } : f));
    };
  }, [running, permission]);

  // Brújula: no necesita permiso.
  useEffect(() => {
    if (!running || !hasCompass) return;
    const sub = NidoGeo.addHeadingListener((r) => {
      const mag = smoothHeading(smooth.current.mag, r.magneticDeg, HEADING_ALPHA);
      smooth.current.mag = mag;
      setHeading({
        magneticDeg: mag,
        trueDeg: trueHeading(mag, declination.current),
        declinationDeg: declination.current,
        accuracy: r.accuracy,
      });
    });
    NidoGeo.startHeading();
    return () => {
      NidoGeo.stopHeading();
      sub.remove();
      smooth.current.mag = null;
    };
  }, [running, hasCompass]);

  const requestPermission = useCallback(async () => {
    if (Platform.OS !== "android") return;
    try {
      const r = await PermissionsAndroid.requestMultiple([FINE, COARSE]);
      setPermission(permissionFromAndroid(r[FINE], r[COARSE]));
    } catch (e) {
      console.warn(`[maps] la petición de permiso falló: ${e instanceof Error ? e.message : String(e)}`);
      setPermission("denied");
    }
  }, []);

  const openGpsSettings = useCallback(() => {
    NidoGeo.openLocationSettings();
  }, []);

  const openAppSettings = useCallback(() => {
    void Linking.openSettings().catch((e: unknown) => {
      console.warn(`[maps] no se pudieron abrir los ajustes: ${e instanceof Error ? e.message : String(e)}`);
    });
  }, []);

  const gpsEnabled = gps ? gps.enabled : running && permission === "granted" ? NidoGeo.isGpsEnabled() : null;
  const status = geoStatusOf({
    permission,
    start: NidoGeo.isAvailable() ? start : "unavailable",
    gpsEnabled,
    hasFix: fix !== null,
    fixLive: fix?.live === true,
    fixAgeMs: fix ? Date.now() - fix.timeMs : null,
  });

  return { status, permission, fix, gps, heading, hasCompass, requestPermission, openGpsSettings, openAppSettings };
}
