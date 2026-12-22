/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Image, PanResponder, PixelRatio, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import { useTranslation } from "react-i18next";
import type { GeoFix } from "nido-geo";
import type { OpenMapPack } from "../../maps/mbtiles";
import type { Place } from "../../maps/places";
import { followStage } from "../../maps/navMath";
import { OVERZOOM_LEVELS } from "../../maps/mapPackMeta";
import {
  boundsContain,
  clampCenterToBounds,
  lonLatToWorld,
  metersPerPixel,
  niceScale,
  tileIntersectsBounds,
  visibleTiles,
  worldToLonLat,
} from "../../maps/tileMath";
import { Pressable } from "../components/Pressable";
import { useTheme } from "../theme";
import { scaledFont } from "../theme/scaledFont";

/**
 * Mapas sin red: el visor. Pinta las teselas del pack abierto (todas del
 * disco), con arrastre, pellizco y doble toque, el punto azul del GPS con
 * su círculo de precisión, el cono hacia donde mira el teléfono, la barra
 * de escala y la atribución de OpenStreetMap, que no se puede ocultar.
 *
 * Las teselas de 512 px se dibujan a 256 puntos (doble densidad), como los
 * mapas web: los niveles de zoom significan lo mismo que en OpenStreetMap.
 */

const DISPLAY_TILE = 256;
const DOUBLE_TAP_MS = 300;
const PIN_W = 34;
const PIN_H = 44;
const DOT = 18;
const CONE = 64;
const GOAL = 40;
const GOAL_RED = "#B42318";
const DONE_LINE = "#5B6672";
const DONE_CASING = "#C9CED4";
const ROUTE_CASING = 9;
const ROUTE_LINE = 5.5;
/** El zoom con el que se sigue a la persona: ahí el mapa ya nombra las calles. */
const FOLLOW_ZOOM = 16;
const LAND = "#F2EFE9";
const BLUE = "#1A73E8";

export interface TileMapViewProps {
  pack: OpenMapPack;
  fix: GeoFix | null;
  /** Rumbo verdadero del teléfono, o null sin brújula. */
  headingDeg: number | null;
  /** Cada cambio pide centrar en la posición (botón «Centrar en mí»). */
  recenterSignal: number;
  attribution: string;
  onOpenCredits: () => void;
  /**
   * 0.1.151, «Lugares cerca»: el lugar al que se va. Se marca con un anillo
   * rojo y una línea roja desde la posición (nunca azul: azul es «tú»).
   */
  target?: Place | null;
  /** Cada cambio encuadra la posición y el destino (o solo el destino). */
  focusSignal?: number;
  /** La ruta por calles (en lugar de la línea recta), si la hay. */
  route?: ReadonlyArray<{ lat: number; lon: number }> | null;
  /**
   * Mantener pulsado un punto del mapa (medio segundo sin mover): «llévame
   * aquí», como en los mapas de siempre.
   */
  onLongPress?: (lat: number, lon: number) => void;
  /** El tramo ya andado de la ruta, en gris; `route` es lo que falta. */
  routeDone?: ReadonlyArray<{ lat: number; lon: number }> | null;
  /**
   * Navegación: la cámara sigue a la persona. Con `rotateDeg` el mapa gira
   * para que ese rumbo quede arriba; con null, el norte queda arriba.
   */
  follow?: { rotateDeg: number | null } | null;
  /** La persona arrastró el mapa: el seguimiento se suelta. */
  onFollowBreak?: () => void;
  /** En navegación el destino lleva un pin, no el aro. */
  goalPin?: boolean;
}

const LONG_PRESS_MS = 550;

interface ViewState {
  lon: number;
  lat: number;
  zoom: number;
}

function formatScale(meters: number): string {
  return meters >= 1000 ? `${meters / 1000} km` : `${meters} m`;
}

/**
 * El zoom que deja ver dos puntos con margen, en un mapa de w x h puntos.
 * Con un solo punto (o los dos casi juntos), `fallback`.
 */
export function zoomToFit(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number } | null,
  width: number,
  height: number,
  fallback: number,
  tileSize = DISPLAY_TILE,
): number {
  if (!b || !(width > 0 && height > 0)) return fallback;
  const p = lonLatToWorld(a.lon, a.lat, 0, tileSize);
  const q = lonLatToWorld(b.lon, b.lat, 0, tileSize);
  const dx = Math.abs(p.x - q.x);
  const dy = Math.abs(p.y - q.y);
  if (dx < 1e-9 && dy < 1e-9) return fallback;
  const z = Math.log2(Math.min((width * 0.7) / Math.max(dx, 1e-9), (height * 0.7) / Math.max(dy, 1e-9)));
  return Math.min(fallback, Math.floor(z * 2) / 2);
}

/**
 * Los trozos de la ruta que caen en pantalla, como barras giradas (casco y
 * línea) de puntas redondas. Se saltan los puntos a menos de 4 px del anterior.
 */
function routeSegments(
  route: ReadonlyArray<{ lat: number; lon: number }>,
  zoom: number,
  left0: number,
  top0: number,
  width: number,
  height: number,
  id: string,
  casing: string,
  line: string,
): React.ReactNode[] {
  const pts: Array<{ x: number; y: number }> = [];
  for (const p of route) {
    const w = lonLatToWorld(p.lon, p.lat, zoom, DISPLAY_TILE);
    const q = { x: w.x - left0, y: w.y - top0 };
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(q.x - last.x, q.y - last.y) >= 4) pts.push(q);
  }
  const lastRaw = route[route.length - 1];
  const lw = lonLatToWorld(lastRaw.lon, lastRaw.lat, zoom, DISPLAY_TILE);
  pts.push({ x: lw.x - left0, y: lw.y - top0 });
  const casings: React.ReactNode[] = [];
  const lines: React.ReactNode[] = [];
  const margin = 60;
  const bar = (key: string, mx: number, my: number, len: number, thick: number, color: string, ang: number) => (
    <View
      key={key}
      style={{
        position: "absolute",
        left: mx - (len + thick) / 2,
        top: my - thick / 2,
        width: len + thick,
        height: thick,
        borderRadius: thick / 2,
        backgroundColor: color,
        transform: [{ rotate: `${ang}deg` }],
      }}
    />
  );
  for (let i = 0; i + 1 < pts.length && lines.length < 600; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (Math.max(a.x, b.x) < -margin || Math.min(a.x, b.x) > width + margin) continue;
    if (Math.max(a.y, b.y) < -margin || Math.min(a.y, b.y) > height + margin) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.5) continue;
    const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    // Cada barra acaba en media luna de su propio grosor: dos seguidas se
    // tapan en el vértice y la esquina sale redonda sin piezas de más.
    casings.push(bar(`${id}c${i}`, (a.x + b.x) / 2, (a.y + b.y) / 2, len, ROUTE_CASING, casing, ang));
    lines.push(bar(`${id}l${i}`, (a.x + b.x) / 2, (a.y + b.y) / 2, len, ROUTE_LINE, line, ang));
  }
  // Los cascos primero, las líneas encima: los cruces quedan limpios.
  return [...casings, ...lines];
}

function TileMapViewBase({
  pack,
  fix,
  headingDeg,
  recenterSignal,
  attribution,
  onOpenCredits,
  target = null,
  focusSignal = 0,
  route = null,
  onLongPress,
  routeDone = null,
  follow = null,
  onFollowBreak,
  goalPin = false,
}: TileMapViewProps) {
  const longPressRef = useRef(onLongPress);
  longPressRef.current = onLongPress;
  const { t } = useTranslation();
  const { typography } = useTheme();
  const smallFont = { fontSize: scaledFont(typography, 12) };
  const meta = pack.meta;
  const minZoom = meta.minZoom;
  const maxZoom = meta.maxZoom + OVERZOOM_LEVELS;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<ViewState>(() => ({ lon: meta.center.lon, lat: meta.center.lat, zoom: meta.center.zoom }));
  const [, setTick] = useState(0);
  const uris = useRef(new Map<string, string | null>());
  const pending = useRef(new Set<string>());
  const centeredOnce = useRef(false);

  // Normaliza un estado: zoom en rango y encuadre dentro del pack.
  const settle = (v: ViewState, w = size.width, h = size.height): ViewState => {
    const zoom = Math.max(minZoom, Math.min(maxZoom, v.zoom));
    if (!(w > 0 && h > 0)) return { ...v, zoom };
    const c = lonLatToWorld(v.lon, v.lat, zoom, DISPLAY_TILE);
    const cl = clampCenterToBounds(c.x, c.y, zoom, w, h, DISPLAY_TILE, meta.bounds);
    const ll = worldToLonLat(cl.x, cl.y, zoom, DISPLAY_TILE);
    return { lon: ll.lon, lat: ll.lat, zoom };
  };
  const settleRef = useRef(settle);
  settleRef.current = settle;
  const viewRef = useRef(view);
  viewRef.current = view;

  // La cámara en seguimiento manda sobre el encuadre a mano.
  const following = follow !== null && fix !== null;
  const rotateDeg = following && follow.rotateDeg !== null && Number.isFinite(follow.rotateDeg) ? follow.rotateDeg : null;
  const stage = following
    ? followStage(size.width, size.height, rotateDeg !== null)
    : { width: size.width, height: size.height, left: 0, top: 0, userX: size.width / 2, userY: size.height / 2 };
  const fixWorld = following ? lonLatToWorld(fix.longitude, fix.latitude, view.zoom, DISPLAY_TILE) : null;
  const followingRef = useRef(following);
  followingRef.current = following;
  const breakRef = useRef(onFollowBreak);
  breakRef.current = onFollowBreak;
  // El encuadre equivalente (norte arriba) al que se ve siguiendo: de ahí
  // sale el mapa libre cuando la persona lo arrastra.
  const looseView = (): ViewState => {
    if (!fixWorld) return viewRef.current;
    const flat = followStage(size.width, size.height, false);
    const ll = worldToLonLat(fixWorld.x + size.width / 2 - flat.userX, fixWorld.y + size.height / 2 - flat.userY, view.zoom, DISPLAY_TILE);
    return { lon: ll.lon, lat: ll.lat, zoom: view.zoom };
  };
  const looseRef = useRef(looseView);
  looseRef.current = looseView;

  useEffect(() => {
    if (following) setView((v) => ({ ...v, zoom: Math.max(v.zoom, Math.min(meta.maxZoom, FOLLOW_ZOOM)) }));
  }, [following, meta.maxZoom]);

  const fixInside = fix ? boundsContain(meta.bounds, fix.longitude, fix.latitude) : false;

  // La primera vez que hay posición dentro del mapa, se centra en ella.
  useEffect(() => {
    if (centeredOnce.current || !fix || !fixInside) return;
    centeredOnce.current = true;
    setView((v) => settleRef.current({ lon: fix.longitude, lat: fix.latitude, zoom: Math.max(v.zoom, Math.min(meta.maxZoom, 15)) }));
  }, [fix, fixInside, meta.maxZoom]);

  useEffect(() => {
    if (recenterSignal === 0 || !fix) return;
    setView((v) => settleRef.current({ lon: fix.longitude, lat: fix.latitude, zoom: Math.max(v.zoom, Math.min(meta.maxZoom, 15)) }));
    // Solo al pulsar: el fijo se lee en ese momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterSignal]);

  // «Ir» a un lugar: se encuadran tu posición y el lugar; sin posición
  // dentro del mapa, solo el lugar.
  useEffect(() => {
    if (focusSignal === 0 || !target) return;
    const from = fix && boundsContain(meta.bounds, fix.longitude, fix.latitude) ? { lat: fix.latitude, lon: fix.longitude } : null;
    const base = Math.min(meta.maxZoom + 1, 17);
    const zoom = zoomToFit({ lat: target.lat, lon: target.lon }, from, sizeRef.current.width, sizeRef.current.height, base);
    const lat = from ? (from.lat + target.lat) / 2 : target.lat;
    const lon = from ? (from.lon + target.lon) / 2 : target.lon;
    setView(settleRef.current({ lon, lat, zoom }));
    // Solo al pedirlo: la posición se lee en ese momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSignal]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ width, height });
    setView((v) => settleRef.current(v, width, height));
  };

  const center = fixWorld
    ? { x: fixWorld.x + stage.width / 2 - stage.userX, y: fixWorld.y + stage.height / 2 - stage.userY }
    : lonLatToWorld(view.lon, view.lat, view.zoom, DISPLAY_TILE);
  const tiles = useMemo(
    () =>
      visibleTiles({
        centerX: center.x,
        centerY: center.y,
        zoom: view.zoom,
        width: stage.width,
        height: stage.height,
        tileSize: DISPLAY_TILE,
        minDataZoom: meta.minZoom,
        maxDataZoom: meta.maxZoom,
        pixelRatio: PixelRatio.get(),
        tilePixels: meta.tileSize,
      }),
    [center.x, center.y, view.zoom, stage.width, stage.height, meta.minZoom, meta.maxZoom]
  );

  // Pide las teselas que faltan; guarda solo las de pantalla y un margen.
  useEffect(() => {
    let alive = true;
    const wanted = new Set(tiles.map((tl) => `${tl.z}/${tl.x}/${tl.y}`));
    for (const tl of tiles) {
      const key = `${tl.z}/${tl.x}/${tl.y}`;
      if (uris.current.has(key) || pending.current.has(key)) continue;
      pending.current.add(key);
      void pack.tile(tl.z, tl.x, tl.y).then((uri) => {
        pending.current.delete(key);
        uris.current.set(key, uri);
        if (alive) setTick((n) => n + 1);
      });
    }
    if (uris.current.size > wanted.size + 48) {
      for (const key of [...uris.current.keys()]) {
        if (!wanted.has(key)) uris.current.delete(key);
        if (uris.current.size <= wanted.size + 24) break;
      }
    }
    return () => {
      alive = false;
    };
  }, [tiles, pack]);

  // Gestos: un dedo mueve, dos dedos acercan o alejan alrededor del punto medio.
  const gesture = useRef<{
    touches: number;
    startView: ViewState;
    startX: number;
    startY: number;
    startDist: number;
    lastTapAt: number;
    moved: boolean;
    longTimer: ReturnType<typeof setTimeout> | null;
    longFired: boolean;
  }>({ touches: 0, startView: view, startX: 0, startY: 0, startDist: 1, lastTapAt: 0, moved: false, longTimer: null, longFired: false });

  const responder = useMemo(() => {
    const begin = (e: GestureResponderEvent) => {
      const ts = e.nativeEvent.touches;
      const g = gesture.current;
      g.touches = ts.length;
      g.startView = viewRef.current;
      if (ts.length >= 2) {
        g.startX = (ts[0].locationX + ts[1].locationX) / 2;
        g.startY = (ts[0].locationY + ts[1].locationY) / 2;
        g.startDist = Math.max(1, Math.hypot(ts[0].pageX - ts[1].pageX, ts[0].pageY - ts[1].pageY));
      } else if (ts.length === 1) {
        g.startX = ts[0].pageX;
        g.startY = ts[0].pageY;
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const g = gesture.current;
        g.moved = false;
        g.longFired = false;
        begin(e);
        if (g.longTimer) clearTimeout(g.longTimer);
        const lx = e.nativeEvent.locationX;
        const ly = e.nativeEvent.locationY;
        g.longTimer = setTimeout(() => {
          g.longTimer = null;
          if (g.moved || g.touches !== 1 || !longPressRef.current) return;
          g.longFired = true;
          const v = viewRef.current;
          const c0 = lonLatToWorld(v.lon, v.lat, v.zoom, DISPLAY_TILE);
          const ll = worldToLonLat(c0.x - sizeRef.current.width / 2 + lx, c0.y - sizeRef.current.height / 2 + ly, v.zoom, DISPLAY_TILE);
          longPressRef.current(ll.lat, ll.lon);
        }, LONG_PRESS_MS);
      },
      onPanResponderTerminate: () => {
        const g = gesture.current;
        if (g.longTimer) clearTimeout(g.longTimer);
        g.longTimer = null;
      },
      onPanResponderMove: (e) => {
        const ts = e.nativeEvent.touches;
        const g = gesture.current;
        if (ts.length !== g.touches) begin(e);
        const sv = g.startView;
        const w = sizeRef.current.width;
        const h = sizeRef.current.height;
        if (ts.length >= 2 && followingRef.current) {
          // Siguiendo, el pellizco acerca o aleja sin mover a la persona de su sitio.
          g.moved = true;
          const dist = Math.max(1, Math.hypot(ts[0].pageX - ts[1].pageX, ts[0].pageY - ts[1].pageY));
          const zoom = Math.max(minZoom, Math.min(maxZoom, sv.zoom + Math.log2(dist / g.startDist)));
          setView((v) => ({ ...v, zoom }));
        } else if (ts.length >= 2) {
          g.moved = true;
          const dist = Math.max(1, Math.hypot(ts[0].pageX - ts[1].pageX, ts[0].pageY - ts[1].pageY));
          const zoom = Math.max(minZoom, Math.min(maxZoom, sv.zoom + Math.log2(dist / g.startDist)));
          // El punto del mapa bajo el centro de los dedos se queda bajo los dedos.
          const c0 = lonLatToWorld(sv.lon, sv.lat, sv.zoom, DISPLAY_TILE);
          const anchor0 = { x: c0.x - w / 2 + g.startX, y: c0.y - h / 2 + g.startY };
          const k = Math.pow(2, zoom - sv.zoom);
          const midX = (ts[0].locationX + ts[1].locationX) / 2;
          const midY = (ts[0].locationY + ts[1].locationY) / 2;
          const cx = anchor0.x * k - midX + w / 2;
          const cy = anchor0.y * k - midY + h / 2;
          const ll = worldToLonLat(cx, cy, zoom, DISPLAY_TILE);
          setView(settleRef.current({ lon: ll.lon, lat: ll.lat, zoom }));
        } else if (ts.length === 1) {
          const dx = ts[0].pageX - g.startX;
          const dy = ts[0].pageY - g.startY;
          if (Math.abs(dx) + Math.abs(dy) > 4) {
            g.moved = true;
            if (g.longTimer) clearTimeout(g.longTimer);
            g.longTimer = null;
          }
          if (followingRef.current) {
            if (!g.moved) return;
            // Arrastrar suelta el seguimiento y el mapa sigue desde donde estaba.
            const loose = looseRef.current();
            g.startView = loose;
            g.startX = ts[0].pageX;
            g.startY = ts[0].pageY;
            followingRef.current = false;
            setView(settleRef.current(loose));
            breakRef.current?.();
            return;
          }
          const c0 = lonLatToWorld(sv.lon, sv.lat, sv.zoom, DISPLAY_TILE);
          const ll = worldToLonLat(c0.x - dx, c0.y - dy, sv.zoom, DISPLAY_TILE);
          setView(settleRef.current({ lon: ll.lon, lat: ll.lat, zoom: sv.zoom }));
        }
      },
      onPanResponderRelease: (e) => {
        const g = gesture.current;
        if (g.longTimer) clearTimeout(g.longTimer);
        g.longTimer = null;
        if (g.moved || g.longFired) return;
        const now = Date.now();
        if (now - g.lastTapAt < DOUBLE_TAP_MS) {
          g.lastTapAt = 0;
          // Doble toque: acerca un nivel hacia el punto tocado.
          const v = viewRef.current;
          if (followingRef.current) {
            setView({ ...v, zoom: Math.min(maxZoom, v.zoom + 1) });
            return;
          }
          const w = sizeRef.current.width;
          const h = sizeRef.current.height;
          const c0 = lonLatToWorld(v.lon, v.lat, v.zoom, DISPLAY_TILE);
          const tx = c0.x - w / 2 + e.nativeEvent.locationX;
          const ty = c0.y - h / 2 + e.nativeEvent.locationY;
          const zoom = Math.min(maxZoom, v.zoom + 1);
          const k = Math.pow(2, zoom - v.zoom);
          // El punto tocado se queda bajo el dedo: c' = T·k − (T − c).
          const nx = tx * k - (tx - c0.x);
          const ny = ty * k - (ty - c0.y);
          const target = worldToLonLat(nx, ny, zoom, DISPLAY_TILE);
          setView(settleRef.current({ lon: target.lon, lat: target.lat, zoom }));
        } else {
          g.lastTapAt = now;
        }
      },
    });
  }, [minZoom, maxZoom]);
  const sizeRef = useRef(size);
  sizeRef.current = size;

  // M-8 (auditoría en solo lectura, 2026-12-16): con TalkBack no se puede
  // arrastrar ni pellizcar, y el mapa quedaba en una sola vista. Las
  // acciones de accesibilidad acercan, alejan y mueven medio mapa hacia
  // cada punto cardinal; deslizar arriba o abajo acerca o aleja.
  const onA11yAction = (actionName: string) => {
    const v = followingRef.current ? looseRef.current() : viewRef.current;
    if (actionName === "increment" || actionName === "decrement") {
      const zoom = Math.max(minZoom, Math.min(maxZoom, v.zoom + (actionName === "increment" ? 1 : -1)));
      setView(settleRef.current({ ...v, zoom }));
      return;
    }
    const step = { moveNorth: [0, -1], moveSouth: [0, 1], moveEast: [1, 0], moveWest: [-1, 0] }[actionName];
    if (!step) return;
    if (followingRef.current) breakRef.current?.();
    const c = lonLatToWorld(v.lon, v.lat, v.zoom, DISPLAY_TILE);
    const ll = worldToLonLat(c.x + (step[0] * sizeRef.current.width) / 2, c.y + (step[1] * sizeRef.current.height) / 2, v.zoom, DISPLAY_TILE);
    setView(settleRef.current({ lon: ll.lon, lat: ll.lat, zoom: v.zoom }));
  };
  const a11yActions = [
    { name: "increment", label: t("mapScreen.map.zoomIn") },
    { name: "decrement", label: t("mapScreen.map.zoomOut") },
    { name: "moveNorth", label: t("mapScreen.map.moveNorth") },
    { name: "moveSouth", label: t("mapScreen.map.moveSouth") },
    { name: "moveEast", label: t("mapScreen.map.moveEast") },
    { name: "moveWest", label: t("mapScreen.map.moveWest") },
  ];

  const left0 = center.x - stage.width / 2;
  const top0 = center.y - stage.height / 2;
  // M-113: los segmentos de la ruta se calculan una vez por (ruta,
  // zoom, ventana): antes se re-proyectaba cada punto de la ruta en
  // cada render, y esta pantalla se repinta con cada evento de la
  // brújula y del GPS.
  const routeSegs = useMemo(
    () => (route && route.length > 1 ? routeSegments(route, view.zoom, left0, top0, stage.width, stage.height, "r", "#FFFFFF", GOAL_RED) : null),
    [route, view.zoom, left0, top0, stage.width, stage.height],
  );
  const doneSegs = useMemo(
    () => (routeDone && routeDone.length > 1 ? routeSegments(routeDone, view.zoom, left0, top0, stage.width, stage.height, "d", DONE_CASING, DONE_LINE) : null),
    [routeDone, view.zoom, left0, top0, stage.width, stage.height],
  );
  const mpp = metersPerPixel(following ? fix.latitude : view.lat, view.zoom, DISPLAY_TILE);
  const scale = niceScale(mpp, 96);

  let dot: React.ReactNode = null;
  if (fix && size.width > 0) {
    const p = lonLatToWorld(fix.longitude, fix.latitude, view.zoom, DISPLAY_TILE);
    const x = p.x - left0;
    const y = p.y - top0;
    const r = Number.isFinite(fix.accuracyM) ? fix.accuracyM / mpp : 0;
    const onScreen = x > -r && y > -r && x < stage.width + r && y < stage.height + r;
    if (onScreen) {
      dot = (
        <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible accessibilityLabel={t("mapScreen.map.you")}>
          {r > DOT / 2 ? (
            <View
              style={[
                styles.accuracy,
                { left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, opacity: fix.live ? 1 : 0.5 },
              ]}
            />
          ) : null}
          {headingDeg !== null && Number.isFinite(headingDeg) ? (
            <View style={[styles.coneWrap, { left: x - CONE / 2, top: y - CONE / 2, transform: [{ rotate: `${headingDeg}deg` }] }]}>
              <View style={styles.cone} />
            </View>
          ) : null}
          <View style={[styles.dot, { left: x - DOT / 2, top: y - DOT / 2, opacity: fix.live ? 1 : 0.55 }]} />
        </View>
      );
    }
  }

  let goal: React.ReactNode = null;
  if (target && size.width > 0) {
    const tp = lonLatToWorld(target.lon, target.lat, view.zoom, DISPLAY_TILE);
    const tx = tp.x - left0;
    const ty = tp.y - top0;
    let line: React.ReactNode = null;
    if (route && route.length > 1) {
      line = <>{routeSegs}</>;
    } else if (fix) {
      const fp = lonLatToWorld(fix.longitude, fix.latitude, view.zoom, DISPLAY_TILE);
      const fx = fp.x - left0;
      const fy = fp.y - top0;
      const len = Math.hypot(tx - fx, ty - fy);
      if (len > 4 && len < 40000) {
        const ang = (Math.atan2(ty - fy, tx - fx) * 180) / Math.PI;
        const mx = (fx + tx) / 2;
        const my = (fy + ty) / 2;
        line = (
          <>
            <View style={[styles.routeCasing, { left: mx - len / 2, top: my - 3, width: len, transform: [{ rotate: `${ang}deg` }] }]} />
            <View style={[styles.routeLine, { left: mx - len / 2, top: my - 1.5, width: len, transform: [{ rotate: `${ang}deg` }] }]} />
          </>
        );
      }
    }
    goal = (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {doneSegs}
        {line}
        {goalPin ? (
          // La caja del pin está centrada en el destino: al girar el mapa, gira
          // al revés sobre la punta y se queda derecho.
          <View testID="goal-pin" style={[styles.pin, { left: tx - PIN_W / 2, top: ty - PIN_H, transform: [{ rotate: `${rotateDeg ?? 0}deg` }] }]}>
            <View style={styles.pinTip} />
            <View style={styles.pinHead}>
              <View style={styles.pinHole} />
            </View>
          </View>
        ) : (
          <View style={[styles.goalRing, { left: tx - GOAL / 2, top: ty - GOAL / 2 }]} />
        )}
      </View>
    );
  }

  return (
    <View
      style={styles.root}
      onLayout={onLayout}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t("mapScreen.map.a11y", { name: meta.name })}
      accessibilityValue={{ text: t("mapScreen.map.zoomValue", { zoom: Math.round(view.zoom) }) }}
      accessibilityActions={a11yActions}
      onAccessibilityAction={(e) => onA11yAction(e.nativeEvent.actionName)}
      {...responder.panHandlers}
    >
      {/* Sin eventos en las capas: así las coordenadas del toque son siempre las del mapa. */}
      <View
        pointerEvents="none"
        testID="map-stage"
        style={{
          position: "absolute",
          left: stage.left,
          top: stage.top,
          width: stage.width,
          height: stage.height,
          transform: [{ rotate: `${rotateDeg === null ? 0 : -rotateDeg}deg` }],
        }}
      >
      {tiles.map((tl) => {
        const key = `${tl.z}/${tl.x}/${tl.y}`;
        const uri = uris.current.get(key);
        if (uri) {
          return (
            <Image
              key={key}
              source={{ uri }}
              fadeDuration={0}
              style={{ position: "absolute", left: Math.floor(tl.left), top: Math.floor(tl.top), width: Math.ceil(tl.size) + 1, height: Math.ceil(tl.size) + 1 }}
            />
          );
        }
        // F5-2: la tesela ya se pidió y el pack no la trae (ausente o
        // dañada). Dentro de los bounds del pack se marca como no
        // disponible, distinguible del fondo tierra: un descampado
        // real es una tesela que el pack SÍ trae y se pinta normal;
        // fuera de los bounds no hay nada que marcar.
        if (uris.current.has(key) && tileIntersectsBounds(tl.z, tl.x, tl.y, meta.bounds)) {
          return (
            <View
              key={key}
              testID="tile-unavailable"
              style={[styles.tileMissing, { left: Math.floor(tl.left), top: Math.floor(tl.top), width: Math.ceil(tl.size) + 1, height: Math.ceil(tl.size) + 1 }]}
            >
              <Text style={[styles.tileMissingText, smallFont]}>{t("mapScreen.map.tileUnavailable")}</Text>
            </View>
          );
        }
        return null;
      })}
      {goal}
      {dot}
      </View>
      {scale.px > 0 ? (
        <View pointerEvents="none" style={styles.scale}>
          <View style={[styles.scaleBar, { width: scale.px }]} />
          <Text style={[styles.scaleText, smallFont]}>{formatScale(scale.meters)}</Text>
        </View>
      ) : null}
      {/* ODbL: la atribución se ve siempre que se ve el mapa. */}
      <Pressable
        onPress={onOpenCredits}
        style={styles.attribution}
        accessibilityRole="button"
        accessibilityLabel={t("mapScreen.action.credits")}
        hitSlop={8}
      >
        <Text style={[styles.attributionText, smallFont]}>{attribution}</Text>
      </Pressable>
    </View>
  );
}

// M-113: con las mismas props el visor no se re-renderiza: la
// pantalla lo repinta a la cadencia de la brújula y del GPS, y
// cada render re-proyectaba teselas, cono y ruta.
export const TileMapView = React.memo(TileMapViewBase);

const styles = StyleSheet.create({
  root: { flex: 1, overflow: "hidden", backgroundColor: LAND },
  accuracy: {
    position: "absolute",
    backgroundColor: "rgba(26, 115, 232, 0.15)",
    borderWidth: 1,
    borderColor: "rgba(26, 115, 232, 0.45)",
  },
  dot: {
    position: "absolute",
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: BLUE,
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  coneWrap: { position: "absolute", width: CONE, height: CONE, alignItems: "center" },
  cone: {
    width: 0,
    height: 0,
    borderLeftWidth: 14,
    borderRightWidth: 14,
    borderBottomWidth: CONE / 2,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "rgba(26, 115, 232, 0.55)",
  },
  routeCasing: { position: "absolute", height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.9)" },
  routeLine: { position: "absolute", height: 3, borderRadius: 1.5, backgroundColor: GOAL_RED },
  goalRing: {
    position: "absolute",
    width: GOAL,
    height: GOAL,
    borderRadius: GOAL / 2,
    borderWidth: 4,
    borderColor: GOAL_RED,
    backgroundColor: "rgba(180, 35, 24, 0.08)",
  },
  // El alto del pin va del destino hacia arriba; la caja entera es el doble
  // para que su centro (el eje del giro) sea la punta.
  pin: { position: "absolute", width: PIN_W, height: PIN_H * 2, alignItems: "center" },
  pinHead: {
    position: "absolute",
    top: 0,
    width: PIN_W,
    height: PIN_W,
    borderRadius: PIN_W / 2,
    borderWidth: 3,
    borderColor: "#FFFFFF",
    backgroundColor: GOAL_RED,
    alignItems: "center",
    justifyContent: "center",
  },
  pinHole: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#FFFFFF" },
  pinTip: {
    position: "absolute",
    top: PIN_W - 9,
    width: 0,
    height: 0,
    borderLeftWidth: 9,
    borderRightWidth: 9,
    borderTopWidth: PIN_H - PIN_W + 9,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: GOAL_RED,
  },
  tileMissing: {
    position: "absolute",
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#8A8378",
    backgroundColor: "rgba(21, 32, 26, 0.05)",
    alignItems: "center",
    justifyContent: "center",
    padding: 4,
  },
  tileMissingText: { color: "#5C5648", fontWeight: "700", textAlign: "center" },
  scale: { position: "absolute", left: 12, bottom: 12 },
  scaleBar: { height: 4, borderWidth: 1.5, borderTopWidth: 0, borderColor: "#15201A", backgroundColor: "rgba(255,255,255,0.7)" },
  scaleText: { color: "#15201A", fontWeight: "700", marginTop: 2 },
  attribution: {
    position: "absolute",
    right: 0,
    bottom: 0,
    paddingHorizontal: 6,
    paddingVertical: 3,
    minHeight: 32,
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.85)",
    borderTopLeftRadius: 6,
  },
  attributionText: { color: "#15201A" },
});
