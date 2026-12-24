/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { useEffect, useRef, useState } from "react";
import type { OpenMapPack } from "../../maps/mbtiles";
import { distanceM, type Place } from "../../maps/places";
import {
  offRoute,
  routeProgress,
  type GeoPoint,
  type Progress,
  type Route,
  type RouteStep,
  type TravelMode,
} from "../../maps/routing";

/**
 * Navegación por calles sin red (2026-12-16, «mételo como Google»): busca
 * la ruta al lugar elegido con la red del pack, sigue la posición por ella,
 * recalcula si te sales y avisa de cada paso (también en voz alta si se
 * pide). Sin red de calles en el pack, `status` es "no-graph" y la guía
 * sigue en línea recta.
 */
export type NavStatus = "idle" | "computing" | "ready" | "no-graph" | "graph-failed" | "no-fix" | "off-network" | "no-route";

export interface NavFix {
  latitude: number;
  longitude: number;
  accuracyM?: number | null;
  /** M-115: ¿la posición es la viva del GPS? (useGeo la pone a falso al parar). */
  live?: boolean;
  /** M-115: edad de la posición en ms, si la pantalla la sabe. */
  ageMs?: number | null;
}

export interface NavState {
  status: NavStatus;
  route: Route | null;
  progress: Progress | null;
  /** M-115: el progreso enseñado no es actual (la posición es vieja). */
  stale?: boolean;
}

/**
 * M-115: la cota de viveza de la guía, asentada con la cura: 10 s
 * (tres ciclos del repaso de 5 s de useGeo más el suyo). No es un
 * umbral sellado; es la vara de esta partida.
 */
export const STALE_FIX_MS = 10_000;

/** M-115: ¿la posición ya no es actual para guiar con ella? */
export function fixIsStale(fix: NavFix | null): boolean {
  return !!fix && (fix.live === false || (fix.ageMs != null && fix.ageMs > STALE_FIX_MS));
}

/** Cuándo se anuncia un paso: a pie 40 m antes; en coche 150 m. */
export function announceDistance(mode: TravelMode): number {
  return mode === "car" ? 150 : 40;
}

/** Recalcular como mucho cada tantos ms, y tras dos posiciones fuera de la ruta. */
const REROUTE_MS = 8000;
/** Sin ruta desde aquí, se vuelve a probar al haber andado esto: quizá ya hay calle. */
const RETRY_MOVE_M = 40;

export function useNavigation(
  pack: OpenMapPack | null,
  target: Place | null,
  fix: NavFix | null,
  mode: TravelMode,
  /** La salida elegida a mano, si la hay: al cambiarla se calcula de nuevo. */
  start: GeoPoint | null,
  onAnnounce?: (step: RouteStep, distance: number, route: Route) => void,
): NavState {
  const [state, setState] = useState<NavState>({ status: "idle", route: null, progress: null });
  const fixRef = useRef(fix);
  fixRef.current = fix;
  const announceRef = useRef(onAnnounce);
  announceRef.current = onAnnounce;
  const gen = useRef(0);
  const offCount = useRef(0);
  const lastRoute = useRef(0);
  const announced = useRef(new Set<number>());
  const along = useRef(0);
  const triedFrom = useRef<GeoPoint | null>(null);
  const hasFix = fix !== null;

  const compute = (why: "start" | "reroute" | "retry") => {
    const my = ++gen.current;
    const f = fixRef.current;
    if (!pack || !target) {
      setState({ status: "idle", route: null, progress: null });
      return;
    }
    if (!f) {
      setState({ status: "no-fix", route: null, progress: null });
      return;
    }
    if (why === "start") setState({ status: "computing", route: null, progress: null });
    lastRoute.current = Date.now();
    void (async () => {
      const router = await pack.router();
      if (my !== gen.current) return;
      if (!router) {
        // MN-2: un pack que trae red de calles y no la pudo leer no es un
        // pack «sin red»: se dice que falló, no que no la trae.
        setState({ status: pack.meta.graphVersion != null ? "graph-failed" : "no-graph", route: null, progress: null });
        return;
      }
      const now = fixRef.current ?? f;
      triedFrom.current = { lat: now.latitude, lon: now.longitude };
      const out = await router.route(triedFrom.current, { lat: target.lat, lon: target.lon }, mode);
      if (my !== gen.current || out.status === "superseded") return;
      if (out.status !== "ready") {
        // Al recalcular sin suerte se conserva la ruta que había (quizá se
        // cruza un parque): a los pocos segundos se vuelve a probar.
        if (why !== "reroute") setState({ status: out.status, route: null, progress: null });
        return;
      }
      const { route } = out;
      const here = fixRef.current ?? now;
      offCount.current = 0;
      along.current = 0;
      announced.current = new Set();
      const progress = routeProgress(route, here.latitude, here.longitude, 0);
      setState({ status: "ready", route, progress });
      // El primer paso se dice al empezar.
      const first = progress.next;
      if (first && why !== "reroute") {
        announced.current.add(first.at);
        announceRef.current?.(first, progress.toNext, route);
      }
    })().catch((e: unknown) => {
      console.warn(`[maps] ruta: ${e instanceof Error ? e.message : String(e)}`);
      if (my === gen.current && why !== "reroute") setState({ status: "no-graph", route: null, progress: null });
    });
  };

  // Ruta nueva al elegir destino o modo, o al tener la primera posición.
  useEffect(() => {
    compute("start");
    return () => {
      gen.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack, target, mode, hasFix, start]);

  // En camino: progreso, anuncios y recálculo.
  useEffect(() => {
    if (fix && (state.status === "off-network" || state.status === "no-route") && !fixIsStale(fix)) {
      // Se empezó lejos de una calle (un aparcamiento, un parque): al
      // acercarse a una, la guía pasa sola de la flecha a la ruta.
      const t = triedFrom.current;
      const moved = t ? distanceM(t.lat, t.lon, fix.latitude, fix.longitude) : Infinity;
      if (moved >= RETRY_MOVE_M && Date.now() - lastRoute.current > REROUTE_MS) compute("retry");
      return;
    }
    if (!fix || state.status !== "ready" || !state.route) return;
    const route = state.route;
    // M-115: con la posición vieja no se anuncia ningún paso ni se
    // recalcula ninguna ruta (sería guiar con la posición de hace un
    // rato, y el recálculo saldría de una ruta fantasma): el progreso
    // se conserva y se marca como no actual para que la tarjeta avise.
    if (fixIsStale(fix)) {
      setState((s) => (s.route === route && s.stale !== true ? { ...s, stale: true } : s));
      return;
    }
    const p = routeProgress(route, fix.latitude, fix.longitude, along.current);
    along.current = Math.max(along.current - 30, p.along);
    if (offRoute(p.offM, fix.accuracyM ?? null)) {
      offCount.current++;
      if (offCount.current >= 2 && Date.now() - lastRoute.current > REROUTE_MS) {
        compute("reroute");
        return;
      }
    } else {
      offCount.current = 0;
    }
    if (p.next && !announced.current.has(p.next.at) && p.toNext <= announceDistance(route.mode)) {
      announced.current.add(p.next.at);
      announceRef.current?.(p.next, p.toNext, route);
    }
    setState((s) => (s.route === route ? { ...s, progress: p, stale: false } : s));
    // M-115: la viveza entra en las dependencias como booleano: el
    // efecto se repite cuando la posición DEJA de ser actual aunque
    // las coordenadas no se muevan (el GPS se paró en el mismo sitio).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fix?.latitude, fix?.longitude, fix?.live, fixIsStale(fix)]);

  return state;
}
