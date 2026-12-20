/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Mapas sin red, rutas por calles (pasada del dueño, 2026-12-16: «mételo
 * como Google», «el mejor mapa del mercado»).
 *
 * El pack del constructor 4 trae la red de calles de su zona (tabla
 * `graph`, formato en scripts/build-map-pack.py). Aquí, en el teléfono y
 * sin red: se pega el origen y el destino a la calle más cercana, se busca
 * la ruta más rápida a pie o en coche (A*, respetando los sentidos únicos
 * en coche) y se convierte en pasos «gira a la derecha en …».
 *
 * Todo es puro y sin dependencias: lo prueban los tests con redes
 * sintéticas.
 */

import { bearingDeg, distanceM } from "./places";

export type TravelMode = "foot" | "car";

/** Clases en el orden del constructor (ROUTE_CLASSES de build-map-pack.py). */
export const ROUTE_CLASSES = [
  "motorway",
  "trunk",
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
  "residential",
  "living_street",
  "pedestrian",
  "service",
  "motorway_link",
  "trunk_link",
  "primary_link",
  "secondary_link",
  "tertiary_link",
  "bridleway",
  "cycleway",
  "footway",
  "path",
  "steps",
  "track",
] as const;

/** Velocidad en coche por clase (km/h), sin tráfico. */
const CAR_KMH: Record<string, number> = {
  motorway: 100,
  trunk: 80,
  primary: 60,
  secondary: 50,
  tertiary: 45,
  unclassified: 35,
  residential: 30,
  living_street: 15,
  service: 15,
  motorway_link: 60,
  trunk_link: 50,
  primary_link: 45,
  secondary_link: 40,
  tertiary_link: 35,
};
const FOOT_SIDE = new Set(["footway", "path", "cycleway", "track", "bridleway", "steps", "service", "pedestrian"]);
/** A pie, 4,8 km/h; las escaleras, más despacio. */
const FOOT_MPS = 1.35;
const MAX_CAR_MPS = 100 / 3.6;

export const FLAG_FOOT = 1;
export const FLAG_CAR_FWD = 2;
export const FLAG_CAR_BWD = 4;

export interface StreetGraph {
  /** lat, lon por vértice, en grados. */
  vLat: Float64Array;
  vLon: Float64Array;
  eFrom: Int32Array;
  eTo: Int32Array;
  eName: Int32Array;
  eGeomStart: Int32Array;
  eGeomCount: Int32Array;
  eClass: Uint8Array;
  eFlags: Uint8Array;
  eLen: Float32Array;
  /** Puntos intermedios (lat, lon en grados, alternados). */
  geom: Float64Array;
  names: string[];
}

function view<T>(bytes: Uint8Array, Ctor: { new (b: ArrayBuffer): T }): T {
  // Copia alineada: el BLOB puede empezar en cualquier byte.
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Ctor(copy.buffer);
}

/**
 * UTF-8 a texto sin depender de TextDecoder (no todas las versiones de
 * Hermes lo traen). Secuencias rotas se cambian por U+FFFD.
 */
export function utf8(bytes: Uint8Array): string {
  if (typeof TextDecoder === "function") {
    try {
      return new TextDecoder("utf-8").decode(bytes);
    } catch {
      /* sigue abajo */
    }
  }
  let out = "";
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i];
    let cp = 0xfffd;
    let n = 1;
    if (b0 < 0x80) cp = b0;
    else if (b0 >= 0xc2 && b0 < 0xe0 && i + 1 < bytes.length) {
      cp = ((b0 & 0x1f) << 6) | (bytes[i + 1] & 0x3f);
      n = 2;
    } else if (b0 >= 0xe0 && b0 < 0xf0 && i + 2 < bytes.length) {
      cp = ((b0 & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f);
      n = 3;
    } else if (b0 >= 0xf0 && b0 < 0xf5 && i + 3 < bytes.length) {
      cp = ((b0 & 0x07) << 18) | ((bytes[i + 1] & 0x3f) << 12) | ((bytes[i + 2] & 0x3f) << 6) | (bytes[i + 3] & 0x3f);
      n = 4;
    }
    out += String.fromCodePoint(cp);
    i += n;
  }
  return out;
}

/**
 * Decodifica las filas de la tabla `graph`. Lanza si no cuadran entre sí:
 * mejor sin rutas que con una red rota.
 */
export function decodeGraph(parts: Record<string, Uint8Array>): StreetGraph {
  const need = ["v", "e", "el", "g", "names"];
  for (const k of need) if (!(parts[k] instanceof Uint8Array)) throw new Error(`graph: falta ${k}`);
  if (parts.v.byteLength % 8 || parts.e.byteLength % 24 || parts.el.byteLength % 4 || parts.g.byteLength % 8)
    throw new Error("graph: tamaños imposibles");
  const v = view(parts.v, Int32Array);
  const e = view(parts.e, Int32Array);
  const el = view(parts.el, Float32Array);
  const g = view(parts.g, Int32Array);
  const nv = v.length / 2;
  const ne = e.length / 6;
  if (el.length !== ne) throw new Error("graph: largos y tramos no cuadran");
  const names = JSON.parse(utf8(parts.names)) as unknown;
  if (!Array.isArray(names) || names.some((n) => typeof n !== "string")) throw new Error("graph: nombres");
  const out: StreetGraph = {
    vLat: new Float64Array(nv),
    vLon: new Float64Array(nv),
    eFrom: new Int32Array(ne),
    eTo: new Int32Array(ne),
    eName: new Int32Array(ne),
    eGeomStart: new Int32Array(ne),
    eGeomCount: new Int32Array(ne),
    eClass: new Uint8Array(ne),
    eFlags: new Uint8Array(ne),
    eLen: new Float32Array(el),
    geom: new Float64Array(g.length),
    names: names as string[],
  };
  for (let i = 0; i < nv; i++) {
    out.vLat[i] = v[2 * i] / 1e7;
    out.vLon[i] = v[2 * i + 1] / 1e7;
  }
  for (let i = 0; i < g.length; i++) out.geom[i] = g[i] / 1e7;
  const npts = g.length / 2;
  for (let i = 0; i < ne; i++) {
    const [a, b, nm, gs, gc, cf] = [e[6 * i], e[6 * i + 1], e[6 * i + 2], e[6 * i + 3], e[6 * i + 4], e[6 * i + 5]];
    if (a < 0 || a >= nv || b < 0 || b >= nv || nm >= names.length || gs < 0 || gc < 0 || gs + gc > npts)
      throw new Error(`graph: tramo ${i} fuera de rango`);
    out.eFrom[i] = a;
    out.eTo[i] = b;
    out.eName[i] = nm;
    out.eGeomStart[i] = gs;
    out.eGeomCount[i] = gc;
    out.eClass[i] = (cf >> 8) & 0xff;
    out.eFlags[i] = cf & 0xff;
  }
  // M-110: finitud y rango, en una pasada al final. `el` viaja en
  // Float32: un largo NaN, infinito o negativo sí puede entrar, y
  // corrompe los costes de Dijkstra en silencio. Vértices y geometría
  // viajan escalados en Int32 (NaN imposible), pero un constructor con
  // un fallo puede escribir una latitud de 91° y el lector la aceptaba.
  // La doctrina de la función manda: mejor sin rutas que con una red
  // rota — el throw lo recoge router() y la guía cae a línea recta.
  for (let i = 0; i < ne; i++) {
    if (!Number.isFinite(out.eLen[i]) || out.eLen[i] < 0) throw new Error(`graph: largo ${i} imposible`);
  }
  for (let i = 0; i < nv; i++) {
    if (out.vLat[i] < -90 || out.vLat[i] > 90 || out.vLon[i] < -180 || out.vLon[i] > 180)
      throw new Error(`graph: vértice ${i} fuera del mundo`);
  }
  for (let i = 0; i < npts; i++) {
    const la = out.geom[2 * i];
    const lo = out.geom[2 * i + 1];
    if (la < -90 || la > 90 || lo < -180 || lo > 180) throw new Error(`graph: geometría ${i} fuera del mundo`);
  }
  return out;
}

/** Puntos de un tramo de principio a fin (lat, lon). */
export function edgePoints(g: StreetGraph, e: number, reverse = false): Array<[number, number]> {
  const pts: Array<[number, number]> = [[g.vLat[g.eFrom[e]], g.vLon[g.eFrom[e]]]];
  const s = g.eGeomStart[e];
  for (let k = 0; k < g.eGeomCount[e]; k++) pts.push([g.geom[2 * (s + k)], g.geom[2 * (s + k) + 1]]);
  pts.push([g.vLat[g.eTo[e]], g.vLon[g.eTo[e]]]);
  return reverse ? pts.reverse() : pts;
}

function canGo(g: StreetGraph, e: number, mode: TravelMode, forward: boolean): boolean {
  const f = g.eFlags[e];
  if (mode === "foot") return (f & FLAG_FOOT) !== 0;
  return (f & (forward ? FLAG_CAR_FWD : FLAG_CAR_BWD)) !== 0;
}

/** Segundos para recorrer `meters` de un tramo. */
export function edgeSeconds(g: StreetGraph, e: number, meters: number, mode: TravelMode): number {
  const cls = ROUTE_CLASSES[g.eClass[e]] ?? "residential";
  if (mode === "foot") {
    // Revisión con la red real de Tucson (2026-12-16): en el centro las
    // aceras están dibujadas aparte, sin nombre, y la ruta a pie iba de
    // acera en acera con 56 pasos «gira a la izquierda» sin calle. Un
    // tramo peatonal o de servicio sin nombre cuesta un 20 % más: la ruta
    // prefiere calles con nombre, que se pueden seguir y anunciar, y sigue
    // usando sendas y atajos cuando ahorran camino de verdad.
    const unnamedSide = g.eName[e] < 0 && FOOT_SIDE.has(cls);
    return (meters / (cls === "steps" ? FOOT_MPS * 0.5 : FOOT_MPS)) * (unnamedSide ? 1.2 : 1);
  }
  return meters / ((CAR_KMH[cls] ?? 30) / 3.6);
}

/** Índice de rejilla de los tramos, para pegar un punto a la calle más cercana. */
export interface EdgeIndex {
  cell: number;
  cells: Map<string, number[]>;
}

const CELL_DEG = 0.004;

export function indexEdges(g: StreetGraph): EdgeIndex {
  const cells = new Map<string, number[]>();
  const ne = g.eFrom.length;
  for (let e = 0; e < ne; e++) {
    const seen = new Set<string>();
    for (const [la, lo] of edgePoints(g, e)) {
      const key = `${Math.floor(la / CELL_DEG)}:${Math.floor(lo / CELL_DEG)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const list = cells.get(key);
      if (list) list.push(e);
      else cells.set(key, [e]);
    }
  }
  return { cell: CELL_DEG, cells };
}

export interface Snap {
  edge: number;
  /** Metros desde el inicio del tramo hasta el punto pegado. */
  along: number;
  lat: number;
  lon: number;
  /** Metros del punto real a la calle. */
  offM: number;
}

/** Proyección local (metros) alrededor de una latitud. */
function local(lat0: number) {
  const k = Math.cos((lat0 * Math.PI) / 180);
  const m = 111195.0798;
  return {
    x: (lon: number) => lon * m * k,
    y: (lat: number) => lat * m,
  };
}

/**
 * La calle más cercana por la que se puede ir en `mode`, a menos de
 * `maxM` metros. null si no hay.
 */
export function snapToStreet(
  g: StreetGraph,
  idx: EdgeIndex,
  lat: number,
  lon: number,
  mode: TravelMode,
  maxM = 400,
): Snap | null {
  const L = local(lat);
  const px = L.x(lon);
  const py = L.y(lat);
  const ci = Math.floor(lat / idx.cell);
  const cj = Math.floor(lon / idx.cell);
  const reach = Math.max(1, Math.ceil(maxM / 111195 / idx.cell / Math.max(0.2, Math.cos((lat * Math.PI) / 180))));
  let best: Snap | null = null;
  const seen = new Set<number>();
  for (let di = -reach; di <= reach; di++) {
    for (let dj = -reach; dj <= reach; dj++) {
      for (const e of idx.cells.get(`${ci + di}:${cj + dj}`) ?? []) {
        if (seen.has(e)) continue;
        seen.add(e);
        if (!canGo(g, e, mode, true) && !canGo(g, e, mode, false)) continue;
        const pts = edgePoints(g, e);
        let walked = 0;
        for (let k = 0; k + 1 < pts.length; k++) {
          const ax = L.x(pts[k][1]);
          const ay = L.y(pts[k][0]);
          const bx = L.x(pts[k + 1][1]);
          const by = L.y(pts[k + 1][0]);
          const dx = bx - ax;
          const dy = by - ay;
          const seg = Math.hypot(dx, dy);
          const t = seg > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (seg * seg))) : 0;
          const qx = ax + t * dx;
          const qy = ay + t * dy;
          const off = Math.hypot(px - qx, py - qy);
          if (off <= maxM && (!best || off < best.offM)) {
            const lat2 = pts[k][0] + t * (pts[k + 1][0] - pts[k][0]);
            const lon2 = pts[k][1] + t * (pts[k + 1][1] - pts[k][1]);
            best = { edge: e, along: walked + t * seg, lat: lat2, lon: lon2, offM: off };
          }
          walked += seg;
        }
      }
    }
  }
  if (best) {
    // El largo guardado manda (haversine); se reescala lo recorrido.
    const geomLen = polylineMeters(edgePoints(g, best.edge));
    if (geomLen > 0) best.along = (best.along / geomLen) * g.eLen[best.edge];
  }
  return best;
}

function polylineMeters(pts: Array<[number, number]>): number {
  let m = 0;
  for (let k = 0; k + 1 < pts.length; k++) m += distanceM(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]);
  return m;
}

/** Montículo binario mínimo de (prioridad, vértice). */
class Heap {
  private p: number[] = [];
  private v: number[] = [];
  get size(): number {
    return this.p.length;
  }
  push(pr: number, val: number): void {
    const p = this.p;
    const v = this.v;
    let i = p.length;
    p.push(pr);
    v.push(val);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (p[up] <= pr) break;
      p[i] = p[up];
      v[i] = v[up];
      i = up;
    }
    p[i] = pr;
    v[i] = val;
  }
  pop(): number {
    const p = this.p;
    const v = this.v;
    const top = v[0];
    const lp = p.pop() as number;
    const lv = v.pop() as number;
    if (p.length > 0) {
      let i = 0;
      const n = p.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && p[c + 1] < p[c]) c++;
        if (p[c] >= lp) break;
        p[i] = p[c];
        v[i] = v[c];
        i = c;
      }
      p[i] = lp;
      v[i] = lv;
    }
    return top;
  }
}

/** Adyacencia por vértice: tramos que salen o entran (CSR). */
export interface Adjacency {
  start: Int32Array;
  edges: Int32Array;
}

export function buildAdjacency(g: StreetGraph): Adjacency {
  const nv = g.vLat.length;
  const ne = g.eFrom.length;
  const deg = new Int32Array(nv + 1);
  for (let e = 0; e < ne; e++) {
    deg[g.eFrom[e] + 1]++;
    deg[g.eTo[e] + 1]++;
  }
  for (let i = 0; i < nv; i++) deg[i + 1] += deg[i];
  const fill = deg.slice(0, nv);
  const edges = new Int32Array(2 * ne);
  for (let e = 0; e < ne; e++) {
    edges[fill[g.eFrom[e]]++] = e;
    edges[fill[g.eTo[e]]++] = e;
  }
  return { start: deg, edges };
}

/** Un trozo recorrido de un tramo: del metro `from` al `to` (from > to es al revés). */
export interface Leg {
  edge: number;
  from: number;
  to: number;
}

export interface Route {
  mode: TravelMode;
  legs: Leg[];
  /** Puntos de la ruta (lat, lon), con su distancia acumulada en metros. */
  points: Array<{ lat: number; lon: number; at: number }>;
  meters: number;
  seconds: number;
  steps: RouteStep[];
}

export type StepKind =
  | "depart"
  | "straight"
  | "slight-left"
  | "slight-right"
  | "left"
  | "right"
  | "sharp-left"
  | "sharp-right"
  | "u-turn"
  | "arrive";

export interface RouteStep {
  kind: StepKind;
  /** Calle a la que se entra (vacío si no tiene nombre). */
  street: string;
  /** Metro de la ruta donde ocurre la maniobra. */
  at: number;
  lat: number;
  lon: number;
}

/**
 * La ruta más rápida entre dos puntos pegados a la calle, o null si no
 * están conectados para ese modo. `maxVisits` evita que una zona enorme
 * congele la pantalla.
 */
export function findRoute(
  g: StreetGraph,
  adj: Adjacency,
  a: Snap,
  b: Snap,
  mode: TravelMode,
  maxVisits = 600_000,
  maxMs = 250,
): Route | null {
  // Mismo tramo y se puede ir directo.
  if (a.edge === b.edge && canGo(g, a.edge, mode, b.along >= a.along)) {
    const direct = assemble(g, mode, [{ edge: a.edge, from: a.along, to: b.along }]);
    // M-109: una «ruta» de menos de 2 puntos no es ruta (origen y
    // destino en el mismo punto del tramo): null, y la guía cae a
    // línea recta señalando al lugar.
    return direct && direct.points.length >= 2 ? direct : null;
  }
  // M-103: presupuesto de tiempo además del de visitas. La búsqueda
  // corre síncrona en el hilo de JS y maxVisits (600.000) supera los
  // cruces del pack: una ruta patológica podía comerse segundos de
  // hilo antes de rendirse. Al agotarse el tiempo se devuelve null
  // (la pantalla ya sabe decir «sin ruta para este modo» y la guía
  // sigue en línea recta): degradación honesta en vez de pantalla
  // congelada. El reloj se consulta cada 4.096 visitas, no en cada
  // paso, y la ruta que hoy sale en tiempo sale idéntica.
  const nowMs = () =>
    typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
  const deadline = nowMs() + maxMs;
  const nv = g.vLat.length;
  const dist = new Float64Array(nv).fill(Infinity);
  const prevEdge = new Int32Array(nv).fill(-1);
  const done = new Uint8Array(nv);
  const maxSpeed = mode === "foot" ? FOOT_MPS : MAX_CAR_MPS;
  const h = (v: number) => distanceM(g.vLat[v], g.vLon[v], b.lat, b.lon) / maxSpeed;
  const heap = new Heap();
  const START = -2;
  const ea = a.edge;
  const lenA = g.eLen[ea];
  // Desde el punto de origen hacia los dos extremos de su tramo.
  if (canGo(g, ea, mode, false)) {
    const t = edgeSeconds(g, ea, a.along, mode);
    const v = g.eFrom[ea];
    if (t < dist[v]) {
      dist[v] = t;
      prevEdge[v] = START - 0;
      heap.push(t + h(v), v);
    }
  }
  if (canGo(g, ea, mode, true)) {
    const t = edgeSeconds(g, ea, lenA - a.along, mode);
    const v = g.eTo[ea];
    if (t < dist[v]) {
      dist[v] = t;
      prevEdge[v] = START - 1;
      heap.push(t + h(v), v);
    }
  }
  const eb = b.edge;
  const lenB = g.eLen[eb];
  // Llegar al destino desde sus extremos.
  const endViaFrom = canGo(g, eb, mode, true) ? edgeSeconds(g, eb, b.along, mode) : Infinity;
  const endViaTo = canGo(g, eb, mode, false) ? edgeSeconds(g, eb, lenB - b.along, mode) : Infinity;
  let best = Infinity;
  let bestVertex = -1;
  let visits = 0;
  while (heap.size > 0) {
    const u = heap.pop();
    if (done[u]) continue;
    done[u] = 1;
    if (++visits > maxVisits) break;
    if (visits % 4096 === 0 && nowMs() > deadline) return null;
    if (dist[u] + h(u) >= best) break;
    if (u === g.eFrom[eb] && dist[u] + endViaFrom < best) {
      best = dist[u] + endViaFrom;
      bestVertex = u;
    }
    if (u === g.eTo[eb] && dist[u] + endViaTo < best) {
      best = dist[u] + endViaTo;
      bestVertex = u;
    }
    for (let k = adj.start[u]; k < adj.start[u + 1]; k++) {
      const e = adj.edges[k];
      const forward = g.eFrom[e] === u;
      if (!canGo(g, e, mode, forward)) continue;
      const w = forward ? g.eTo[e] : g.eFrom[e];
      if (done[w]) continue;
      const nd = dist[u] + edgeSeconds(g, e, g.eLen[e], mode);
      if (nd < dist[w]) {
        dist[w] = nd;
        prevEdge[w] = e;
        heap.push(nd + h(w), w);
      }
    }
  }
  if (bestVertex < 0) return null;
  // Reconstrucción: del destino hacia atrás.
  const legs: Leg[] = [];
  if (bestVertex === g.eFrom[eb] && dist[bestVertex] + endViaFrom === best) legs.push({ edge: eb, from: 0, to: b.along });
  else legs.push({ edge: eb, from: lenB, to: b.along });
  let v = bestVertex;
  for (let guard = 0; guard < nv + 2; guard++) {
    const e = prevEdge[v];
    if (e === START) {
      legs.push({ edge: ea, from: a.along, to: 0 });
      break;
    }
    if (e === START - 1) {
      legs.push({ edge: ea, from: a.along, to: lenA });
      break;
    }
    if (e < 0) return null;
    const forward = g.eTo[e] === v;
    legs.push({ edge: e, from: forward ? 0 : g.eLen[e], to: forward ? g.eLen[e] : 0 });
    v = forward ? g.eFrom[e] : g.eTo[e];
  }
  legs.reverse();
  // M-109: el filtro de tramos sub-centímetro puede vaciar la lista
  // (origen y destino pegados al mismo vértice por dos lados, a menos
  // de 1 cm cada uno): se conserva el tramo de mayor recorrido en vez
  // de ninguno. Y el resultado se exige entero: menos de 2 puntos no
  // es una ruta (routeProgress devolvería offM infinito y GuideCard
  // leería un punto que no existe).
  let kept = legs.filter((l) => Math.abs(l.to - l.from) > 0.01 || legs.length === 1);
  if (kept.length === 0 && legs.length > 0) {
    kept = [legs.reduce((m, l) => (Math.abs(l.to - l.from) > Math.abs(m.to - m.from) ? l : m))];
  }
  const route = assemble(g, mode, kept);
  return route && route.points.length >= 2 ? route : null;
}

/** Los puntos de un trozo de tramo, en el sentido en que se recorre. */
function legPoints(g: StreetGraph, leg: Leg): Array<[number, number]> {
  const forward = leg.to >= leg.from;
  const pts = edgePoints(g, leg.edge);
  const geomLen = polylineMeters(pts);
  const scale = geomLen > 0 ? g.eLen[leg.edge] / geomLen : 1;
  const lo = Math.min(leg.from, leg.to);
  const hi = Math.max(leg.from, leg.to);
  const out: Array<[number, number]> = [];
  let walked = 0;
  const at = (k: number, m: number): [number, number] => {
    const seg = distanceM(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]) * scale;
    const t = seg > 0 ? Math.max(0, Math.min(1, (m - walked) / seg)) : 0;
    return [pts[k][0] + t * (pts[k + 1][0] - pts[k][0]), pts[k][1] + t * (pts[k + 1][1] - pts[k][1])];
  };
  for (let k = 0; k + 1 < pts.length; k++) {
    const seg = distanceM(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]) * scale;
    const s0 = walked;
    const s1 = walked + seg;
    if (s1 >= lo && s0 <= hi) {
      if (out.length === 0) out.push(at(k, Math.max(lo, s0)));
      if (s1 <= hi) out.push(pts[k + 1]);
      else out.push(at(k, hi));
    }
    walked = s1;
    if (walked > hi) break;
  }
  if (out.length === 0) out.push(at(0, lo));
  return forward ? out : out.reverse();
}

const DIRECTIONS = new Set(["n", "s", "e", "w", "north", "south", "east", "west", "norte", "sur", "este", "oeste", "ne", "nw", "se", "sw"]);
const ROAD_TYPES = new Set([
  "road", "rd", "street", "st", "boulevard", "blvd", "avenue", "ave", "av", "drive", "dr", "lane", "ln", "way",
  "place", "pl", "court", "ct", "parkway", "pkwy", "highway", "hwy", "calle", "avenida", "camino", "paseo", "rua",
]);

/** El nombre propio de una calle, sin dirección ni tipo: «W Speedway Blvd» → «speedway». */
export function streetCore(name: string): string {
  const words = name
    .normalize("NFD")
    // M-111: la misma expresión que fold (search.ts): toda la
    // categoría de marcas fuera, y ß a «ss» tras las minúsculas.
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const core = words.filter((w) => !DIRECTIONS.has(w) && !ROAD_TYPES.has(w));
  return (core.length > 0 ? core : words).join(" ");
}

/** ¿La misma vía? Igual nombre, o igual nombre propio con otra dirección o tipo. */
export function sameStreet(a: string, b: string): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return streetCore(a) === streetCore(b);
}

/** Qué maniobra es un giro de `delta` grados (positivo, a la derecha). */
export function turnKind(delta: number): StepKind {
  const a = Math.abs(delta);
  if (a < 20) return "straight";
  if (a < 55) return delta > 0 ? "slight-right" : "slight-left";
  if (a < 135) return delta > 0 ? "right" : "left";
  if (a < 170) return delta > 0 ? "sharp-right" : "sharp-left";
  return "u-turn";
}

function normDelta(d: number): number {
  let x = ((d % 360) + 360) % 360;
  if (x > 180) x -= 360;
  return x;
}

/** Rumbo al salir de un punto mirando unos metros más allá (no el primer milímetro). */
function headingFrom(points: Array<{ lat: number; lon: number; at: number }>, i: number, forward: boolean, look = 15): number {
  const p = points[i];
  if (forward) {
    for (let j = i + 1; j < points.length; j++) {
      if (points[j].at - p.at >= look || j === points.length - 1) return bearingDeg(p.lat, p.lon, points[j].lat, points[j].lon);
    }
  } else {
    for (let j = i - 1; j >= 0; j--) {
      if (p.at - points[j].at >= look || j === 0) return bearingDeg(points[j].lat, points[j].lon, p.lat, p.lon);
    }
  }
  return 0;
}

function assemble(g: StreetGraph, mode: TravelMode, legs: Leg[]): Route | null {
  // M-109: sin tramos no hay ruta que armar; el contrato lo dice el tipo.
  if (legs.length === 0) return null;
  const points: Route["points"] = [];
  const legStartIdx: number[] = [];
  let at = 0;
  let seconds = 0;
  for (const leg of legs) {
    const pts = legPoints(g, leg);
    legStartIdx.push(Math.max(0, points.length - 1));
    for (let k = 0; k < pts.length; k++) {
      const [la, lo] = pts[k];
      if (points.length > 0) {
        const last = points[points.length - 1];
        const d = distanceM(last.lat, last.lon, la, lo);
        if (d < 0.01) continue;
        at += d;
      }
      points.push({ lat: la, lon: lo, at });
    }
    seconds += edgeSeconds(g, leg.edge, Math.abs(leg.to - leg.from), mode);
  }
  const nameOf = (leg: Leg) => (g.eName[leg.edge] >= 0 ? g.names[g.eName[leg.edge]] : "");
  const steps: RouteStep[] = [];
  if (points.length > 0) {
    steps.push({ kind: "depart", street: legs.length ? nameOf(legs[0]) : "", at: 0, lat: points[0].lat, lon: points[0].lon });
  }
  let lastNamed = legs.length ? nameOf(legs[0]) : "";
  for (let i = 1; i < legs.length; i++) {
    const prevName = nameOf(legs[i - 1]);
    if (prevName) lastNamed = prevName;
    const idx = legStartIdx[i];
    if (idx <= 0 || idx >= points.length - 1) continue;
    const before = nameOf(legs[i - 1]);
    const after = nameOf(legs[i]);
    const delta = normDelta(headingFrom(points, idx, true) - headingFrom(points, idx, false));
    const kind = turnKind(delta);
    // Seguir recto por la misma calle no es un paso. Revisión con la red
    // real de Tucson (2026-12-16): «West Speedway» → «East Speedway» y
    // «South Freeway» → «North Freeway Road» son la misma vía con otro
    // tramo de nombre; tampoco son un paso.
    // Tras un tramo sin nombre (un enlace, un cruce partido), se compara
    // con la última calle con nombre: «South Freeway Road» → enlace →
    // «South Freeway» sigue siendo la misma vía.
    const same = after === before || sameStreet(after, before || lastNamed);
    if (kind === "straight" && (same || !after)) continue;
    // Un giro leve sin cambiar de calle es la curva de la calle.
    if ((kind === "slight-left" || kind === "slight-right") && same) continue;
    const prev = steps[steps.length - 1];
    // Dos maniobras a menos de 8 m (un cruce partido en dos vértices) son
    // una; y un giro a un tramo sin nombre seguido de otro a menos de 30 m
    // (la entrada a una vía rápida) también: se dice el primero con la
    // calle a la que lleva.
    const gap = prev ? points[idx].at - prev.at : Infinity;
    if (prev && prev.kind !== "depart" && (gap < 8 || (!prev.street && gap < 30))) {
      prev.street = after;
      continue;
    }
    steps.push({ kind, street: after, at: points[idx].at, lat: points[idx].lat, lon: points[idx].lon });
  }
  const end = points[points.length - 1];
  if (end) steps.push({ kind: "arrive", street: "", at: end.at, lat: end.lat, lon: end.lon });
  return { mode, legs, points, meters: at, seconds, steps };
}

export interface Progress {
  /** Metros recorridos de la ruta (proyección de la posición). */
  along: number;
  /** Metros de la posición a la ruta. */
  offM: number;
  remaining: number;
  /** El próximo paso (después de `along`) y cuántos metros faltan para él. */
  next: RouteStep | null;
  toNext: number;
}

/** Dónde vas en la ruta. `hint` es el `along` anterior, para no saltar atrás en un cruce. */
export function routeProgress(route: Route, lat: number, lon: number, hint = 0): Progress {
  const pts = route.points;
  const L = local(lat);
  const px = L.x(lon);
  const py = L.y(lat);
  let bestOff = Infinity;
  let bestAlong = 0;
  for (let k = 0; k + 1 < pts.length; k++) {
    const ax = L.x(pts[k].lon);
    const ay = L.y(pts[k].lat);
    const bx = L.x(pts[k + 1].lon);
    const by = L.y(pts[k + 1].lat);
    const dx = bx - ax;
    const dy = by - ay;
    const seg2 = dx * dx + dy * dy;
    const t = seg2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / seg2)) : 0;
    const off = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    const along = pts[k].at + t * (pts[k + 1].at - pts[k].at);
    // Penaliza volver atrás: con dos tramos igual de cerca, gana el de delante.
    const score = off + (along < hint - 30 ? 25 : 0);
    if (score < bestOff) {
      bestOff = score;
      bestAlong = along;
    }
  }
  if (pts.length === 1) {
    bestOff = distanceM(lat, lon, pts[0].lat, pts[0].lon);
    bestAlong = 0;
  }
  const off = pts.length > 1 ? Math.min(bestOff, offAt(pts, bestAlong, lat, lon)) : bestOff;
  const next = route.steps.find((s) => s.at > bestAlong + 1) ?? null;
  return {
    along: bestAlong,
    offM: off,
    remaining: Math.max(0, route.meters - bestAlong),
    next,
    toNext: next ? Math.max(0, next.at - bestAlong) : 0,
  };
}

function offAt(pts: Route["points"], along: number, lat: number, lon: number): number {
  for (let k = 0; k + 1 < pts.length; k++) {
    if (pts[k + 1].at >= along) {
      const span = pts[k + 1].at - pts[k].at;
      const t = span > 0 ? (along - pts[k].at) / span : 0;
      return distanceM(lat, lon, pts[k].lat + t * (pts[k + 1].lat - pts[k].lat), pts[k].lon + t * (pts[k + 1].lon - pts[k].lon));
    }
  }
  const last = pts[pts.length - 1];
  return distanceM(lat, lon, last.lat, last.lon);
}

/** ¿Hay que recalcular? Fuera de la ruta más de 40 m, o más del error del GPS. */
export function offRoute(offM: number, accuracyM: number | null | undefined): boolean {
  const acc = accuracyM !== null && accuracyM !== undefined && Number.isFinite(accuracyM) ? accuracyM : 0;
  return offM > Math.max(40, Math.min(100, acc * 1.5));
}

/** Segundos que faltan, a la velocidad media de la ruta. */
export function remainingSeconds(route: Route, remaining: number): number {
  return route.meters > 0 ? (route.seconds * remaining) / route.meters : 0;
}
