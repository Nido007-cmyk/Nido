/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, PermissionsAndroid, Platform } from "react-native";
import * as NidoGeo from "nido-geo";
import type { GeoFix, GpsStatus, CompassAccuracy } from "nido-geo";
import { geoStatusOf, permissionFromAndroid, rereadPermission, type GeoStatus, type PermissionState, type StartResult } from "./geoStatus";
import { signedDelta, smoothHeading, trueHeading } from "./heading";
import { createSource, type Source } from "./source";
import { askPermissions, openAndExpectReturn } from "../utils/systemDialogs";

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
  /** El rumbo, como fuente: solo se repinta quien lo lee (ver source.ts). */
  heading: Source<HeadingState | null>;
  hasCompass: boolean;
  /**
   * B-2: en qué punto está la brújula. «waiting» mientras no llega la
   * primera lectura; «none» si el aparato no tiene sensor (o el build no
   * trae el módulo); «failed» si el sensor no arrancó.
   */
  compass: CompassState;
  /**
   * Pide el permiso. "needs-settings" si Android ya no enseña el diálogo
   * y solo los ajustes de la app lo arreglan: la pantalla lo explica y
   * ofrece abrirlos (no se salta a los ajustes sin avisar).
   */
  requestPermission: () => Promise<"asked" | "needs-settings">;
  /** Abre los ajustes de ubicación del sistema (para encender el GPS). */
  openGpsSettings: () => void;
  /** Abre los ajustes de la app (permiso bloqueado). */
  openAppSettings: () => void;
  /** La precisa quedó en «no volver a preguntar» con la aproximada dada: solo Ajustes la da. */
  preciseBlocked: boolean;
  /**
   * M-115: ¿el fijo es el vivo? Los mismos valores que geoStatusOf
   * recibe por dentro, expuestos para quien guía con la posición.
   */
  fixLive: boolean;
  /**
   * M-115: edad del fijo en ms DESDE QUE LLEGÓ (reloj del teléfono,
   * la vara de M-2: nunca restando la hora de los satélites, que en
   * un teléfono con la hora mal puesta mentiría siempre).
   */
  fixAgeMs: number | null;
}

export type CompassState = "off" | "waiting" | "none" | "failed";

/** B-2: lo que devolvió startHeading(), en el estado que la pantalla enseña. */
export function compassStateOf(started: NidoGeo.StartHeadingResult): CompassState {
  if (started === "started") return "waiting";
  if (started === "no-sensor" || started === "unavailable") return "none";
  return "failed";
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

/** El rumbo con el norte de verdad, si ya se sabe cuánto se desvía aquí la aguja. */
function corrected(r: Pick<HeadingState, "magneticDeg" | "accuracy"> | null, declinationDeg: number): HeadingState | null {
  return r && { ...r, trueDeg: trueHeading(r.magneticDeg, declinationDeg), declinationDeg };
}

export function useGeo(active: boolean): GeoState {
  const [permission, setPermission] = useState<PermissionState>("unknown");
  const [start, setStart] = useState<StartResult>(null);
  const [fix, setFix] = useState<GeoFix | null>(null);
  // M-2 (auditoría en solo lectura, 2026-12-16): la edad del fijo se mide
  // con el reloj del teléfono desde que llegó, no restando la hora de los
  // satélites al reloj del sistema: en un teléfono sin red con la hora mal
  // puesta, el fijo salía siempre «en directo» o siempre «último conocido».
  const fixReceivedAt = useRef<number | null>(null);
  const [preciseBlocked, setPreciseBlocked] = useState(false);
  const [, setAgeTick] = useState(0);
  const [gps, setGps] = useState<GpsStatus | null>(null);
  const [heading] = useState(() => createSource<HeadingState | null>(null));
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [hasCompass] = useState(() => NidoGeo.hasCompass());
  const [compass, setCompass] = useState<CompassState>(hasCompass ? "off" : "none");
  // B-5: si el GPS está encendido se pregunta al módulo nativo (síncrono)
  // una vez al arrancar el GPS y al volver a primer plano, no en cada
  // render; después lo dice el propio receptor (onGpsStatus).
  const [gpsProbe, setGpsProbe] = useState<boolean | null>(null);
  const declination = useRef<number>(Number.NaN);
  const lastDeclAt = useRef<{ lat: number; lon: number } | null>(null);
  const smooth = useRef<{ mag: number | null }>({ mag: null });
  // M-113: el último rumbo magnético ya pintado; el suelo de 0,5°
  // se mide contra él, no contra el evento anterior.
  const paintedMag = useRef<number | null>(null);
  const lastHeading = useRef<Pick<HeadingState, "magneticDeg" | "accuracy"> | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setForeground(s === "active"));
    return () => sub.remove();
  }, []);

  // Al volver a primer plano se relee el permiso: la persona pudo darlo en Ajustes.
  useEffect(() => {
    if (!active || !foreground) return;
    let cancelled = false;
    void currentPermission().then((p) => {
      if (!cancelled) setPermission((prev) => rereadPermission(prev, p));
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
      setGpsProbe(null);
      return;
    }
    const subs = [
      NidoGeo.addLocationListener((f) => {
        fixReceivedAt.current = Date.now();
        setFix(f);
        const prev = lastDeclAt.current;
        // La declinación cambia despacio: se recalcula al moverse unos 10 km.
        if (!prev || Math.abs(prev.lat - f.latitude) > 0.1 || Math.abs(prev.lon - f.longitude) > 0.1) {
          declination.current = NidoGeo.declination(f.latitude, f.longitude, f.ellipsoidAltitudeM ?? 0, f.timeMs);
          lastDeclAt.current = { lat: f.latitude, lon: f.longitude };
          // Con el teléfono quieto el sensor no avisa y la brújula seguía
          // diciendo «norte magnético» aunque ya hubiera posición: se repinta aquí.
          heading.set(corrected(lastHeading.current, declination.current));
        }
      }),
      NidoGeo.addGpsStatusListener(setGps),
    ];
    setStart(NidoGeo.startLocation(1000));
    setGpsProbe(NidoGeo.isGpsEnabled());
    return () => {
      NidoGeo.stopLocation();
      for (const s of subs) s.remove();
      // M-1: el fijo que queda ya no está en directo; al volver, la
      // pantalla lo enseña como último conocido hasta que llegue otro.
      setFix((f) => (f ? { ...f, live: false } : f));
    };
  }, [running, permission, heading]);

  // Brújula: no necesita permiso.
  useEffect(() => {
    if (!running || !hasCompass) return;
    const sub = NidoGeo.addHeadingListener((r) => {
      const mag = smoothHeading(smooth.current.mag, r.magneticDeg, HEADING_ALPHA);
      smooth.current.mag = mag;
      // M-113: el oyente nativo llama unas 20 veces por segundo. Si el
      // rumbo suavizado se movió menos de 0,5° desde el último
      // pintado, no se avisa a nadie: la aguja quieta no repinta por
      // ruido. El sensor y su cadencia NO se tocan.
      if (paintedMag.current !== null && Math.abs(signedDelta(paintedMag.current, mag)) < 0.5) return;
      paintedMag.current = mag;
      lastHeading.current = { magneticDeg: mag, accuracy: r.accuracy };
      heading.set(corrected(lastHeading.current, declination.current));
    });
    // B-2: si el sensor no arranca, la tarjeta lo dice en vez de quedarse esperando.
    const started = compassStateOf(NidoGeo.startHeading());
    setCompass(started);
    return () => {
      NidoGeo.stopHeading();
      sub.remove();
      setCompass((c) => (c === "waiting" ? "off" : c));
      smooth.current.mag = null;
      lastHeading.current = null;
    };
  }, [running, hasCompass, heading]);

  // Sin fijos nuevos (se perdió la señal) nada vuelve a pintar la pantalla
  // y el estado se quedaba en «en directo»: se repasa cada pocos segundos.
  const fixIsLive = fix?.live === true;
  useEffect(() => {
    if (!running || !fixIsLive) return;
    const timer = setInterval(() => setAgeTick((n) => n + 1), 5000);
    return () => clearInterval(timer);
  }, [running, fixIsLive]);

  const requestPermission = useCallback(async (): Promise<"asked" | "needs-settings"> => {
    if (Platform.OS !== "android") return "asked";
    try {
      const r = await askPermissions([FINE, COARSE]);
      setPermission(permissionFromAndroid(r[FINE], r[COARSE]));
      // M-6 (auditoría en solo lectura, 2026-12-16): con la aproximada dada
      // y la precisa en «no volver a preguntar», Android ya no enseña el
      // diálogo: solo los ajustes de la app lo arreglan.
      // 0.1.151 (pasada del dueño en la Tab A9+: «dio un error, cerró el
      // app, pero cuando la abrí funcionó»): aquí se abrían los ajustes sin
      // aviso, y salir de golpe de NIDO a Ajustes parecía un cierre. El
      // informe de fallos del aparato no registra ninguna muerte del
      // proceso ese día. Ahora la pantalla explica primero y la persona
      // decide abrir los ajustes. Lo mismo si ya no deja pedir ninguna.
      const blocked =
        (r[COARSE] === "granted" && r[FINE] === "never_ask_again") ||
        (r[COARSE] === "never_ask_again" && r[FINE] === "never_ask_again");
      if (blocked) {
        setPreciseBlocked(true);
        return "needs-settings";
      }
      return "asked";
    } catch (e) {
      console.warn(`[maps] la petición de permiso falló: ${e instanceof Error ? e.message : String(e)}`);
      setPermission("denied");
      return "asked";
    }
  }, []);

  const openGpsSettings = useCallback(() => {
    void openAndExpectReturn(() => NidoGeo.openLocationSettings()).catch((e: unknown) => {
      console.warn(`[maps] no se pudieron abrir los ajustes de ubicación: ${e instanceof Error ? e.message : String(e)}`);
    });
  }, []);

  const openAppSettings = useCallback(() => {
    void openAndExpectReturn(() => Linking.openSettings()).catch((e: unknown) => {
      console.warn(`[maps] no se pudieron abrir los ajustes: ${e instanceof Error ? e.message : String(e)}`);
    });
  }, []);

  const gpsEnabled = gps ? gps.enabled : running && permission === "granted" ? gpsProbe : null;
  const status = geoStatusOf({
    permission,
    start: NidoGeo.isAvailable() ? start : "unavailable",
    gpsEnabled,
    hasFix: fix !== null,
    fixLive: fix?.live === true,
    fixAgeMs: fix && fixReceivedAt.current !== null ? Date.now() - fixReceivedAt.current : null,
  });

  return {
    status,
    permission,
    fix,
    gps,
    heading,
    hasCompass,
    compass,
    requestPermission,
    openGpsSettings,
    openAppSettings,
    preciseBlocked,
    fixLive: fix?.live === true,
    fixAgeMs: fix && fixReceivedAt.current !== null ? Date.now() - fixReceivedAt.current : null,
  };
}
