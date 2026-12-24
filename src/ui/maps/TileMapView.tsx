/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Image, PanResponder, PixelRatio, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import { useTranslation } from "react-i18next";
import type { GeoFix } from "nido-geo";
import type { OpenMapPack } from "../../maps/mbtiles";
import type { GeoPoint } from "../../maps/routing";
import { followStage } from "../../maps/navMath";
import { OVERZOOM_LEVELS } from "../../maps/mapPackMeta";
import { createSource, useSource, type Source } from "../../maps/source";
import {
  ANCHOR_STEP,
  boundsContain,
  clampCenterToBounds,
  lonLatToWorld,
  mapCanvas,
  metersPerPixel,
  niceScale,
  tileIntersectsBounds,
  tileRange,
  worldToLonLat,
  type Bounds,
  type TileRange,
} from "../../maps/tileMath";
import { Pressable } from "../components/Pressable";
import { M_PER_FOOT, M_PER_MILE } from "../../maps/distance";
import { usesMiles } from "../../utils/phoneFormat";
import { displayLang, type DisplayLang } from "../../utils/safeFormat";
import { useTheme } from "../theme";
import { scaledFont } from "../theme/scaledFont";
import { GOAL_RED, MapPin, pinWidth } from "./MapPin";

/**
 * Mapas sin red: el visor. Pinta las teselas del pack abierto (todas del
 * disco), con arrastre, pellizco y doble toque, el punto azul del GPS con
 * su círculo de precisión, el cono hacia donde mira el teléfono, la barra
 * de escala y la atribución de OpenStreetMap, que no se puede ocultar.
 *
 * Las teselas de 512 px se dibujan a 256 puntos (doble densidad), como los
 * mapas web: los niveles de zoom significan lo mismo que en OpenStreetMap.
 *
 * 2026-12-21 (el dueño: «la parte de mapas anda trabando el app»): las
 * teselas y la ruta van en un lienzo anclado (mapCanvas). Arrastrar o
 * pellizcar mueve ese lienzo y nada más; antes, cada movimiento del dedo
 * recolocaba las 20 o 40 imágenes y todos los trozos de la ruta.
 */

/** MN-7: los puntos del trozo final en línea recta: tamaño y separación, en puntos de pantalla. */
const TAIL_DOT = 7;
const TAIL_GAP = 14;
const DISPLAY_TILE = 256;
const DOUBLE_TAP_MS = 300;
/** Teselas que se piden fuera de la vista, en puntos: al arrastrar ya están. */
const TILE_MARGIN = 64;
/** Teselas ya leídas que se guardan además de las que se ven. */
const SPARE_TILES = 48;
const PIN_H = 44;
const PIN_W = pinWidth(PIN_H);
const DOT = 18;
const START = 22;
const CONE = 64;
const DONE_LINE = "#5B6672";
const DONE_CASING = "#C9CED4";
const ROUTE_CASING = 9;
const ROUTE_LINE = 5.5;
/** El zoom con el que se sigue a la persona: ahí el mapa ya nombra las calles. */
const FOLLOW_ZOOM = 16;
const LAND = "#F2EFE9";
const BLUE = "#1A73E8";

/** Un toque en el mapa: el punto, el zoom y los metros que mide ahí un punto de pantalla. */
export interface MapTap extends GeoPoint {
  zoom: number;
  metersPerPoint: number;
}

export interface TileMapViewProps {
  pack: OpenMapPack;
  fix: GeoFix | null;
  /** Rumbo verdadero del teléfono; null sin brújula. Solo lo lee el cono. */
  heading: Source<number | null>;
  /** Cada cambio pide centrar en la posición (botón «Centrar en mí»). */
  recenterSignal: number;
  attribution: string;
  onOpenCredits: () => void;
  /**
   * 0.1.151, «Lugares cerca»: el lugar al que se va. Lleva un pin rojo y,
   * sin ruta por calles, una línea roja desde la salida (nunca azul: azul
   * es «tú»).
   */
  target?: GeoPoint | null;
  /** El punto que la persona ha tocado y todavía no ha elegido: solo el pin. */
  marked?: GeoPoint | null;
  /** La salida elegida a mano, cuando no se sale de la posición del GPS. */
  start?: GeoPoint | null;
  /** Cada cambio encuadra la salida y el destino (o solo el destino), o el punto tocado. */
  focusSignal?: number;
  /** La ruta por calles (en lugar de la línea recta), entera. */
  route?: ReadonlyArray<GeoPoint> | null;
  /** El tramo ya andado, en gris, por encima de `route`. */
  routeDone?: ReadonlyArray<GeoPoint> | null;
  /**
   * MN-7: el destino, cuando la ruta acaba en una calle lejos de él. Ese
   * resto no es calle: se dibuja en línea recta y de puntos, para que no se
   * confunda con la ruta.
   */
  routeTail?: GeoPoint | null;
  onTap?: (at: MapTap) => void;
  /**
   * Mantener pulsado un punto del mapa (medio segundo sin mover): «llévame
   * aquí», como en los mapas de siempre.
   */
  onLongPress?: (lat: number, lon: number) => void;
  /**
   * Navegación: la cámara sigue a la persona. Con `turn` el mapa gira para
   * que ese rumbo quede arriba; sin él, el norte queda arriba.
   */
  follow?: { turn: Source<number | null> | null } | null;
  /** La persona arrastró el mapa: el seguimiento se suelta. */
  onFollowBreak?: () => void;
  /** Se rellena con una función que da el centro de lo que se ve. */
  centerRef?: React.RefObject<(() => GeoPoint) | null>;
}

const NO_TURN = createSource<number | null>(null);

const LONG_PRESS_MS = 550;

interface ViewState {
  lon: number;
  lat: number;
  zoom: number;
}

/** La escala, en la unidad del teléfono: metros y kilómetros, o pies y millas. */
function mapScale(mpp: number, maxPx: number, lang: DisplayLang): { px: number; label: string } {
  if (!usesMiles()) {
    const s = niceScale(mpp, maxPx);
    return { px: s.px, label: s.meters >= 1000 ? `${s.meters / 1000} km` : `${s.meters} m` };
  }
  const miles = mpp * maxPx >= M_PER_MILE;
  const unit = miles ? M_PER_MILE : M_PER_FOOT;
  const s = niceScale(mpp, maxPx, unit);
  const n = Math.round(s.meters / unit);
  return { px: s.px, label: `${n} ${miles ? "mi" : lang === "es" ? "pies" : lang === "pt" ? "pés" : "ft"}` };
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
  route: ReadonlyArray<GeoPoint>,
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

/** La ruta sobre el lienzo. Solo se rehace si cambia la ruta, el nivel o el ancla. */
const RouteLine = React.memo(function RouteLine({
  points,
  zoom,
  originX,
  originY,
  width,
  height,
  id,
  casing,
  line,
}: {
  points: ReadonlyArray<GeoPoint>;
  zoom: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  id: string;
  casing: string;
  line: string;
}) {
  return <>{routeSegments(points, zoom, originX, originY, width, height, id, casing, line)}</>;
});

interface TileAt {
  z: number;
  x: number;
  y: number;
}
const tileKey = (t: TileAt) => `${t.z}/${t.x}/${t.y}`;

const MapTile = React.memo(function MapTile({ uri, left, top, size }: { uri: string; left: number; top: number; size: number }) {
  const source = useMemo(() => ({ uri }), [uri]);
  // Un punto de más por la derecha y por abajo: al escalar no asoma la costura.
  return <Image source={source} fadeDuration={0} style={{ position: "absolute", left, top, width: size + 1, height: size + 1 }} />;
});

/**
 * Las teselas del lienzo. Pide las que faltan, del centro hacia fuera, y al
 * cambiar de nivel deja debajo las de antes hasta tener las nuevas: acercar no
 * pasa por un mapa en blanco.
 */
const TileLayer = React.memo(function TileLayer({
  pack,
  range,
  zoom,
  originX,
  originY,
  bounds,
}: {
  pack: OpenMapPack;
  range: TileRange;
  zoom: number;
  originX: number;
  originY: number;
  bounds: Bounds;
}) {
  const { t } = useTranslation();
  const { typography } = useTheme();
  const [, paint] = useReducer((n: number) => n + 1, 0);
  const frame = useRef<number | null>(null);
  const uris = useRef(new Map<string, string | null>()).current;
  const pending = useRef(new Set<string>()).current;
  const wanted = useMemo(() => {
    const out: TileAt[] = [];
    for (let y = range.y0; y <= range.y1; y++) for (let x = range.x0; x <= range.x1; x++) out.push({ z: range.z, x, y });
    return out;
  }, [range]);
  const complete = useRef<TileAt[]>([]);
  if (wanted.every((tl) => uris.has(tileKey(tl)))) complete.current = wanted;
  const behind = complete.current === wanted ? [] : complete.current.filter((tl) => tl.z !== range.z);

  useEffect(() => {
    // Las que llegan en el mismo fotograma se pintan juntas.
    const repaint = () => {
      frame.current ??= requestAnimationFrame(() => {
        frame.current = null;
        paint();
      });
    };
    const cx = (range.x0 + range.x1) / 2;
    const cy = (range.y0 + range.y1) / 2;
    const far = (tl: TileAt) => Math.hypot(tl.x - cx, tl.y - cy);
    for (const tl of [...wanted].sort((a, b) => far(a) - far(b))) {
      const key = tileKey(tl);
      if (uris.has(key) || pending.has(key)) continue;
      pending.add(key);
      void pack.tile(tl.z, tl.x, tl.y).then((uri) => {
        pending.delete(key);
        uris.set(key, uri);
        repaint();
      });
    }
    const keep = new Set([...wanted, ...complete.current].map(tileKey));
    for (const key of [...uris.keys()]) {
      if (uris.size <= keep.size + SPARE_TILES) break;
      if (!keep.has(key)) uris.delete(key);
    }
  }, [wanted, range, pack, uris, pending]);
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  return (
    <>
      {[...behind, ...wanted].map((tl) => {
        const key = tileKey(tl);
        const size = DISPLAY_TILE * Math.pow(2, zoom - tl.z);
        const left = tl.x * size - originX;
        const top = tl.y * size - originY;
        const uri = uris.get(key);
        if (uri) return <MapTile key={key} uri={uri} left={left} top={top} size={size} />;
        // F5-2: la tesela ya se pidió y el pack no la trae (ausente o
        // dañada). Dentro de los bounds del pack se marca como no
        // disponible, distinguible del fondo tierra: un descampado
        // real es una tesela que el pack SÍ trae y se pinta normal;
        // fuera de los bounds no hay nada que marcar.
        if (uri === null && tl.z === range.z && tileIntersectsBounds(tl.z, tl.x, tl.y, bounds)) {
          return (
            <View key={key} testID="tile-unavailable" style={[styles.tileMissing, { left, top, width: size + 1, height: size + 1 }]}>
              <Text style={[styles.tileMissingText, { fontSize: scaledFont(typography, 12) }]}>{t("mapScreen.map.tileUnavailable")}</Text>
            </View>
          );
        }
        return null;
      })}
    </>
  );
});

/** Hacia dónde mira el teléfono. Es lo único del mapa que se repinta con la brújula. */
function HeadingCone({ heading, x, y }: { heading: Source<number | null>; x: number; y: number }) {
  const deg = useSource(heading);
  if (deg === null || !Number.isFinite(deg)) return null;
  return (
    <View style={[styles.coneWrap, { left: x - CONE / 2, top: y - CONE / 2, transform: [{ rotate: `${deg}deg` }] }]}>
      <View style={styles.cone} />
    </View>
  );
}

/** El pin, con la punta en (x, y). Al girar el mapa gira al revés sobre la punta y se queda derecho. */
function Pin({ x, y, turnedDeg, testID }: { x: number; y: number; turnedDeg: number; testID: string }) {
  return (
    <View testID={testID} style={[styles.pin, { left: x - PIN_W / 2, top: y - PIN_H, transform: [{ rotate: `${turnedDeg}deg` }] }]}>
      <MapPin height={PIN_H} />
    </View>
  );
}

function TileMapViewBase({
  pack,
  fix,
  heading,
  recenterSignal,
  attribution,
  onOpenCredits,
  target = null,
  marked = null,
  start = null,
  focusSignal = 0,
  route = null,
  routeDone = null,
  routeTail = null,
  onTap,
  onLongPress,
  follow = null,
  onFollowBreak,
  centerRef,
}: TileMapViewProps) {
  const longPressRef = useRef(onLongPress);
  longPressRef.current = onLongPress;
  const tapRef = useRef(onTap);
  tapRef.current = onTap;
  const { t, i18n } = useTranslation();
  const { typography } = useTheme();
  const smallFont = { fontSize: scaledFont(typography, 12) };
  const meta = pack.meta;
  const minZoom = meta.minZoom;
  const maxZoom = meta.maxZoom + OVERZOOM_LEVELS;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<ViewState>(() => ({ lon: meta.center.lon, lat: meta.center.lat, zoom: meta.center.zoom }));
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
  const turn = useSource(follow?.turn ?? NO_TURN);
  const rotateDeg = following && turn !== null && Number.isFinite(turn) ? turn : null;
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
    if (!centerRef) return;
    centerRef.current = () => {
      const v = followingRef.current ? looseRef.current() : viewRef.current;
      return { lat: v.lat, lon: v.lon };
    };
    return () => {
      centerRef.current = null;
    };
  }, [centerRef]);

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

  // «Ir» a un lugar: se encuadran la salida (la elegida, o tu posición) y
  // el lugar; sin salida dentro del mapa, solo el lugar.
  useEffect(() => {
    const to = target ?? marked;
    if (focusSignal === 0 || !to) return;
    // Lo pedido manda: el primer fijo del GPS no se lleva el mapa a otra parte.
    centeredOnce.current = true;
    const from = start ?? (fix && fixInside ? { lat: fix.latitude, lon: fix.longitude } : null);
    const base = Math.min(meta.maxZoom + 1, 17);
    const zoom = zoomToFit({ lat: to.lat, lon: to.lon }, from, sizeRef.current.width, sizeRef.current.height, base);
    const lat = from ? (from.lat + to.lat) / 2 : to.lat;
    const lon = from ? (from.lon + to.lon) / 2 : to.lon;
    setView(settleRef.current({ lon, lat, zoom }));
    // Solo al pedirlo: la posición se lee en ese momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSignal]);

  // B-9: dónde empieza el mapa en la pantalla. Los toques se miden con
  // pageX/pageY menos este origen, nunca con locationX/locationY: esos son
  // relativos a la vista que tocó el dedo, y un dedo que cae sobre la
  // atribución (u otra vista encima) daba un punto del mapa equivocado.
  const rootRef = useRef<View>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ width, height });
    // B-9: el origen en la pantalla también al colocarse (y de nuevo en cada gesto).
    rootRef.current?.measure?.((_x, _y, _w, _h, pageX, pageY) => {
      if (Number.isFinite(pageX) && Number.isFinite(pageY)) originRef.current = { x: pageX, y: pageY };
    });
    setView((v) => settleRef.current(v, width, height));
  };

  const center = fixWorld
    ? { x: fixWorld.x + stage.width / 2 - stage.userX, y: fixWorld.y + stage.height / 2 - stage.userY }
    : lonLatToWorld(view.lon, view.lat, view.zoom, DISPLAY_TILE);
  const want = tileRange({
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
    margin: TILE_MARGIN,
  });
  // El mismo objeto mientras las teselas sean las mismas: arrastrar dentro de
  // ellas no repinta la capa.
  const range = useMemo(() => want, [want?.z, want?.x0, want?.y0, want?.x1, want?.y1]);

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
    tapTimer: ReturnType<typeof setTimeout> | null;
  }>({ touches: 0, startView: view, startX: 0, startY: 0, startDist: 1, lastTapAt: 0, moved: false, longTimer: null, longFired: false, tapTimer: null });
  useEffect(() => {
    const g = gesture.current;
    return () => {
      if (g.longTimer) clearTimeout(g.longTimer);
      if (g.tapTimer) clearTimeout(g.tapTimer);
    };
  }, []);

  const responder = useMemo(() => {
    /** Un punto de la pantalla, en puntos del mapa (B-9). */
    const local = (t: { pageX: number; pageY: number }) => {
      const o = originRef.current ?? { x: 0, y: 0 };
      return { x: t.pageX - o.x, y: t.pageY - o.y };
    };
    const begin = (e: GestureResponderEvent) => {
      const ts = e.nativeEvent.touches;
      const g = gesture.current;
      g.touches = ts.length;
      g.startView = viewRef.current;
      if (ts.length >= 2) {
        const a = local(ts[0]);
        const b = local(ts[1]);
        g.startX = (a.x + b.x) / 2;
        g.startY = (a.y + b.y) / 2;
        g.startDist = Math.max(1, Math.hypot(ts[0].pageX - ts[1].pageX, ts[0].pageY - ts[1].pageY));
      } else if (ts.length === 1) {
        g.startX = ts[0].pageX;
        g.startY = ts[0].pageY;
      }
    };
    /** El punto del mapa bajo un punto de la franja, con el norte arriba. */
    const pointAt = (x: number, y: number): GeoPoint => {
      const v = viewRef.current;
      const c0 = lonLatToWorld(v.lon, v.lat, v.zoom, DISPLAY_TILE);
      return worldToLonLat(c0.x - sizeRef.current.width / 2 + x, c0.y - sizeRef.current.height / 2 + y, v.zoom, DISPLAY_TILE);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const g = gesture.current;
        g.moved = false;
        g.longFired = false;
        // B-9: el origen del mapa en la pantalla, medido ahora (el mapa
        // puede ir dentro de una lista que se desplaza). Hasta que llegue
        // la medida (o donde no se puede medir) vale el del primer dedo,
        // que cae en el propio mapa: las capas no reciben toques.
        if (!originRef.current) {
          originRef.current = { x: e.nativeEvent.pageX - e.nativeEvent.locationX, y: e.nativeEvent.pageY - e.nativeEvent.locationY };
        }
        rootRef.current?.measure?.((_x, _y, _w, _h, pageX, pageY) => {
          if (Number.isFinite(pageX) && Number.isFinite(pageY)) originRef.current = { x: pageX, y: pageY };
        });
        begin(e);
        if (g.longTimer) clearTimeout(g.longTimer);
        if (g.tapTimer) clearTimeout(g.tapTimer);
        g.tapTimer = null;
        const pressed = local(e.nativeEvent);
        const lx = pressed.x;
        const ly = pressed.y;
        g.longTimer = setTimeout(() => {
          g.longTimer = null;
          if (g.moved || g.touches !== 1 || !longPressRef.current) return;
          g.longFired = true;
          const at = pointAt(lx, ly);
          longPressRef.current(at.lat, at.lon);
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
          const a = local(ts[0]);
          const b = local(ts[1]);
          const midX = (a.x + b.x) / 2;
          const midY = (a.y + b.y) / 2;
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
          const up = local(e.nativeEvent);
          const tx = c0.x - w / 2 + up.x;
          const ty = c0.y - h / 2 + up.y;
          const zoom = Math.min(maxZoom, v.zoom + 1);
          const k = Math.pow(2, zoom - v.zoom);
          // El punto tocado se queda bajo el dedo: c' = T·k − (T − c).
          const nx = tx * k - (tx - c0.x);
          const ny = ty * k - (ty - c0.y);
          const target = worldToLonLat(nx, ny, zoom, DISPLAY_TILE);
          setView(settleRef.current({ lon: target.lon, lat: target.lat, zoom }));
        } else {
          g.lastTapAt = now;
          if (!tapRef.current || followingRef.current) return;
          // Se espera por si es el primero de dos toques (acercar).
          const up = local(e.nativeEvent);
          const at = pointAt(up.x, up.y);
          const { zoom } = viewRef.current;
          g.tapTimer = setTimeout(() => {
            g.tapTimer = null;
            tapRef.current?.({ ...at, zoom, metersPerPoint: metersPerPixel(at.lat, zoom, DISPLAY_TILE) });
          }, DOUBLE_TAP_MS);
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
  const canvas = mapCanvas(left0, top0, view.zoom);
  // Los trozos de ruta que se pintan: una vuelta de ancla y la ventana entera.
  const reachX = ANCHOR_STEP + Math.ceil(stage.width * Math.SQRT2);
  const reachY = ANCHOR_STEP + Math.ceil(stage.height * Math.SQRT2);
  const mpp = metersPerPixel(following ? fix.latitude : view.lat, view.zoom, DISPLAY_TILE);
  const scale = mapScale(mpp, 96, displayLang(i18n.language));

  let dot: React.ReactNode = null;
  if (fix && size.width > 0) {
    const p = lonLatToWorld(fix.longitude, fix.latitude, view.zoom, DISPLAY_TILE);
    const x = p.x - left0;
    const y = p.y - top0;
    const r0 = Number.isFinite(fix.accuracyM) ? fix.accuracyM / mpp : 0;
    const onScreen = x > -r0 && y > -r0 && x < stage.width + r0 && y < stage.height + r0;
    // B-8: con poca precisión y mucho zoom el círculo medía miles de
    // puntos (5 km a zoom 16 son ~2.500 de radio). Más allá de la esquina
    // más lejana de la vista no se ve nada más: se dibuja hasta ahí, que
    // en pantalla es lo mismo.
    const r = Math.min(r0, accuracyReach(x, y, stage.width, stage.height));
    if (onScreen) {
      dot = (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {r > DOT / 2 ? (
            <View
              style={[
                styles.accuracy,
                { left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, opacity: fix.live ? 1 : 0.5 },
              ]}
            />
          ) : null}
          <HeadingCone heading={heading} x={x} y={y} />
          {/* M-8: el punto se enfoca solo, con su nombre, del tamaño del punto. */}
          <View
            style={[styles.dot, { left: x - DOT / 2, top: y - DOT / 2, opacity: fix.live ? 1 : 0.55 }]}
            accessible
            accessibilityLabel={t("mapScreen.map.you")}
          />
        </View>
      );
    }
  }

  const onStage = (p: GeoPoint) => {
    const w = lonLatToWorld(p.lon, p.lat, view.zoom, DISPLAY_TILE);
    return { x: w.x - left0, y: w.y - top0 };
  };
  const hasRoute = route !== null && route.length > 1;
  const from = start ?? (fix ? { lat: fix.latitude, lon: fix.longitude } : null);
  let straight: React.ReactNode = null;
  if (target && !hasRoute && from && size.width > 0) {
    const a = onStage(from);
    const b = onStage(target);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > 4 && len < 40000) {
      const transform = [{ rotate: `${(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI}deg` }];
      const left = (a.x + b.x) / 2 - len / 2;
      const mid = (a.y + b.y) / 2;
      straight = (
        <>
          <View style={[styles.routeCasing, { left, top: mid - 3, width: len, transform }]} />
          <View style={[styles.routeLine, { left, top: mid - 1.5, width: len, transform }]} />
        </>
      );
    }
  }
  // MN-7: del final de la calle al destino, de puntos: es línea recta, no calle.
  let tail: React.ReactNode = null;
  if (hasRoute && routeTail && route && size.width > 0) {
    const a = onStage(route[route.length - 1]);
    const b = onStage(routeTail);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > 8 && len < 40000) {
      const dots: React.ReactNode[] = [];
      const n = Math.min(400, Math.floor(len / TAIL_GAP));
      for (let i = 1; i < n; i++) {
        const k = i / n;
        dots.push(
          <View key={`t${i}`} style={[styles.tailDot, { left: a.x + (b.x - a.x) * k - TAIL_DOT / 2, top: a.y + (b.y - a.y) * k - TAIL_DOT / 2 }]} />
        );
      }
      tail = (
        <View pointerEvents="none" testID="route-tail" style={StyleSheet.absoluteFill}>
          {dots}
        </View>
      );
    }
  }
  const startAt = start && size.width > 0 ? onStage(start) : null;
  const pinAt = size.width > 0 ? (target ?? marked) : null;

  return (
    <View ref={rootRef} testID="map-root" style={styles.root} onLayout={onLayout} {...responder.panHandlers}>
      {/* M-8: el mapa como elemento de accesibilidad va en su propia capa, no
          en la raíz: una raíz «accessible» se tragaba a sus hijas, y con
          TalkBack «Tu posición» y los créditos no se podían enfocar. */}
      <View
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t("mapScreen.map.a11y", { name: meta.name })}
        accessibilityValue={{ text: t("mapScreen.map.zoomValue", { zoom: Math.round(view.zoom) }) }}
        accessibilityActions={a11yActions}
        onAccessibilityAction={(e) => onA11yAction(e.nativeEvent.actionName)}
      />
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
        <View
          testID="map-canvas"
          collapsable={false}
          // Sin tamaño: así el origen de la escala es su esquina.
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 0,
            height: 0,
            transform: [{ translateX: canvas.translateX }, { translateY: canvas.translateY }, { scale: canvas.scale }],
          }}
        >
          {range ? (
            <TileLayer key={pack.id} pack={pack} range={range} zoom={canvas.zoom} originX={canvas.originX} originY={canvas.originY} bounds={meta.bounds} />
          ) : null}
          {hasRoute ? (
            <RouteLine points={route} zoom={canvas.zoom} originX={canvas.originX} originY={canvas.originY} width={reachX} height={reachY} id="r" casing="#FFFFFF" line={GOAL_RED} />
          ) : null}
          {routeDone && routeDone.length > 1 ? (
            <RouteLine points={routeDone} zoom={canvas.zoom} originX={canvas.originX} originY={canvas.originY} width={reachX} height={reachY} id="d" casing={DONE_CASING} line={DONE_LINE} />
          ) : null}
        </View>
        {straight}
        {tail}
        {startAt ? <View testID="route-start" style={[styles.start, { left: startAt.x - START / 2, top: startAt.y - START / 2 }]} /> : null}
        {pinAt ? <Pin testID={target ? "goal-pin" : "marked-pin"} {...onStage(pinAt)} turnedDeg={rotateDeg ?? 0} /> : null}
        {dot}
      </View>
      {scale.px > 0 ? (
        <View pointerEvents="none" style={styles.scale}>
          <View style={[styles.scaleBar, { width: scale.px }]} />
          <Text style={[styles.scaleText, smallFont]}>{scale.label}</Text>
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

/**
 * B-8: el radio que basta para cubrir toda la vista desde (x, y): la
 * distancia a su esquina más lejana. Un círculo mayor se ve igual.
 */
export function accuracyReach(x: number, y: number, width: number, height: number): number {
  const dx = Math.max(Math.abs(x), Math.abs(width - x));
  const dy = Math.max(Math.abs(y), Math.abs(height - y));
  return Math.ceil(Math.hypot(dx, dy)) + 1;
}

// M-113: con las mismas props el visor no se re-renderiza.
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
  tailDot: {
    position: "absolute",
    width: TAIL_DOT,
    height: TAIL_DOT,
    borderRadius: TAIL_DOT / 2,
    backgroundColor: GOAL_RED,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  start: {
    position: "absolute",
    width: START,
    height: START,
    borderRadius: START / 2,
    borderWidth: 6,
    borderColor: "#15201A",
    backgroundColor: "#FFFFFF",
  },
  // El alto del pin va del destino hacia arriba; la caja entera es el doble
  // para que su centro (el eje del giro) sea la punta.
  pin: { position: "absolute", width: PIN_W, height: PIN_H * 2 },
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
