/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Rutas por calles sin red (2026-12-16, «mételo como Google»). Redes
 * sintéticas con el formato binario del constructor 4.
 */
import { describe, it, expect, vi } from "vitest";
import { distanceM } from "./places";
import {
  ROUTE_CLASSES,
  sameStreet,
  streetCore,
  buildAdjacency,
  buildNetwork,
  decodeGraph,
  edgePoints,
  findRoute,
  indexEdges,
  offRoute,
  remainingSeconds,
  routeBetween,
  routeFromLegs,
  routeFromNative,
  routeProgress,
  searchRoute,
  snapToStreet,
  turnKind,
  withTail,
  TAIL_MIN_M,
  FLAG_CAR_BWD,
  FLAG_CAR_FWD,
  FLAG_FOOT,
  type StreetGraph,
} from "./routing";

const LAT0 = 32.22;
const LON0 = -110.97;
const STEP = 0.001; // ~111 m al norte, ~94 m al este

/**
 * Cuadrícula de n x n cruces. Calles este-oeste «Calle k», norte-sur
 * «Avenida k». `oneway` hace la Calle 2 de un solo sentido hacia el este.
 */
function grid(n = 5, opts: { oneway?: boolean; footOnly?: Array<[string, number]> } = {}): Record<string, Uint8Array> {
  const v: number[] = [];
  const id = (i: number, j: number) => i * n + j; // i fila (norte), j columna (este)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) v.push(Math.round((LAT0 + i * STEP) * 1e7), Math.round((LON0 + j * STEP) * 1e7));
  const names: string[] = [];
  const nameId = (s: string) => {
    if (!names.includes(s)) names.push(s);
    return names.indexOf(s);
  };
  const e: number[] = [];
  const el: number[] = [];
  const res = ROUTE_CLASSES.indexOf("residential");
  const add = (a: number, b: number, name: string, flags: number) => {
    e.push(a, b, nameId(name), 0, 0, (res << 8) | flags);
    const la1 = v[2 * a] / 1e7, lo1 = v[2 * a + 1] / 1e7, la2 = v[2 * b] / 1e7, lo2 = v[2 * b + 1] / 1e7;
    const R = 6371008.8, r = Math.PI / 180;
    const h = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2;
    el.push(2 * R * Math.asin(Math.sqrt(h)));
  };
  const all = FLAG_FOOT | FLAG_CAR_FWD | FLAG_CAR_BWD;
  for (let i = 0; i < n; i++)
    for (let j = 0; j + 1 < n; j++) add(id(i, j), id(i, j + 1), `Calle ${i}`, opts.oneway && i === 2 ? FLAG_FOOT | FLAG_CAR_FWD : all);
  for (let j = 0; j < n; j++)
    for (let i = 0; i + 1 < n; i++) {
      const footOnly = opts.footOnly?.some(([nm, k]) => nm === `Avenida ${j}` && k === i);
      add(id(i, j), id(i + 1, j), `Avenida ${j}`, footOnly ? FLAG_FOOT : all);
    }
  const enc = (a: number[], C: typeof Int32Array | typeof Float32Array) => new Uint8Array(new C(a).buffer);
  return {
    v: enc(v, Int32Array),
    e: enc(e, Int32Array),
    el: enc(el, Float32Array),
    g: new Uint8Array(0),
    names: new TextEncoder().encode(JSON.stringify(names)),
  };
}

function setup(parts = grid()) {
  const g: StreetGraph = decodeGraph(parts);
  return { g, adj: buildAdjacency(g), idx: indexEdges(g) };
}

const at = (i: number, j: number) => ({ lat: LAT0 + i * STEP, lon: LON0 + j * STEP });

describe("decodeGraph", () => {
  it("lee la red y rechaza una rota", () => {
    const { g } = setup();
    expect(g.vLat.length).toBe(25);
    expect(g.eFrom.length).toBe(40);
    expect(g.names).toContain("Avenida 3");
    const bad = grid();
    bad.e = bad.e.slice(0, 20);
    expect(() => decodeGraph(bad)).toThrow();
  });

  it("M-110: un largo negativo, NaN o infinito lanza", () => {
    for (const val of [-5, NaN, Infinity]) {
      const p = grid();
      const arr = new Float32Array(p.el.buffer.slice(0));
      arr[3] = val;
      p.el = new Uint8Array(arr.buffer);
      expect(() => decodeGraph(p)).toThrow();
    }
  });

  it("M-110: un vértice o un punto de geometría fuera del mundo lanza", () => {
    const pv = grid();
    const v = new Int32Array(pv.v.buffer.slice(0));
    v[0] = 91 * 1e7;
    pv.v = new Uint8Array(v.buffer);
    expect(() => decodeGraph(pv)).toThrow();

    const pg = grid();
    const e = new Int32Array(pg.e.buffer.slice(0));
    e[3] = 0; // gs del tramo 0
    e[4] = 1; // gc del tramo 0
    pg.e = new Uint8Array(e.buffer);
    pg.g = new Uint8Array(new Int32Array([91 * 1e7, 0]).buffer);
    expect(() => decodeGraph(pg)).toThrow();
  });

  it("M-110: la red válida decodifica con los mismos arrays de siempre", () => {
    const { g } = setup();
    expect(g.vLat[0]).toBeCloseTo(LAT0, 9);
    expect(g.vLon[0]).toBeCloseTo(LON0, 9);
    expect(g.eLen.length).toBe(40);
    expect([...g.eLen].every((x) => Number.isFinite(x) && x > 0)).toBe(true);
  });
});

describe("pegar a la calle", () => {
  it("un punto a 20 m de la Calle 1 se pega a ella", () => {
    const { g, idx } = setup();
    const p = at(1, 1.5);
    const s = snapToStreet(g, idx, p.lat + 0.00018, p.lon, "foot")!;
    expect(g.names[g.eName[s.edge]]).toBe("Calle 1");
    expect(s.offM).toBeGreaterThan(15);
    expect(s.offM).toBeLessThan(25);
  });
  it("lejos de toda calle, nada", () => {
    const { g, idx } = setup();
    expect(snapToStreet(g, idx, LAT0 + 0.5, LON0, "foot", 300)).toBeNull();
  });
});

describe("streetCore", () => {
  it("M-111: el segundo pliegue pliega ß a ss y no parte palabras con marcas", () => {
    expect(streetCore("Straße")).toBe("strasse");
    expect(streetCore("Große Straße")).toBe("grosse strasse");
    expect(sameStreet("Große Straße", "Grosse Strasse")).toBe(true);
  });
});

describe("findRoute", () => {
  it("M-109: origen y destino pegados al mismo vértice por dos lados: nunca una ruta sin puntos", () => {
    const { g, adj, idx } = setup();
    const v = at(2, 2);
    // A ~5 mm al oeste del vértice, sobre la Calle 2; y a ~5 mm al sur,
    // sobre la Avenida 2. Los dos tramos parciales miden menos de 1 cm:
    // el filtro viejo dejaba la lista vacía y assemble devolvía una
    // ruta con points = [] (routeProgress con offM infinito y
    // GuideCard leyendo un punto inexistente).
    const a = snapToStreet(g, idx, v.lat, v.lon - 5e-8, "foot")!;
    const b = snapToStreet(g, idx, v.lat - 4e-8, v.lon, "foot")!;
    expect(a.edge).not.toBe(b.edge);
    const r = findRoute(g, adj, a, b, "foot");
    // MN-1: los dos puntos están a milímetros: es una ruta de 0 m (un
    // punto), no «no hay ruta»; y nunca una ruta sin puntos (M-109).
    expect(r).not.toBeNull();
    expect(r!.points.length).toBeGreaterThanOrEqual(1);
    expect(r!.meters).toBeLessThan(0.05);
    expect(Number.isFinite(routeProgress(r!, v.lat, v.lon).offM)).toBe(true);
  });

  it("de una esquina a la opuesta: distancia de Manhattan y llegada", () => {
    const { g, adj, idx } = setup();
    const a = snapToStreet(g, idx, at(0, 0).lat, at(0, 0).lon, "foot")!;
    const b = snapToStreet(g, idx, at(4, 4).lat, at(4, 4).lon, "foot")!;
    const r = findRoute(g, adj, a, b, "foot")!;
    expect(r).not.toBeNull();
    const manhattan = 4 * 111.2 + 4 * 94.2;
    expect(r.meters).toBeGreaterThan(manhattan - 5);
    expect(r.meters).toBeLessThan(manhattan + 5);
    expect(r.steps[0].kind).toBe("depart");
    expect(r.steps[r.steps.length - 1].kind).toBe("arrive");
    expect(r.seconds).toBeCloseTo(r.meters / 1.35, 0);
  });

  it("los pasos dicen hacia dónde girar y en qué calle", () => {
    const { g, adj, idx } = setup();
    // Por la Calle 0 hacia el este y luego al norte por la Avenida 2: giro a la izquierda.
    const a = snapToStreet(g, idx, at(0, 0.5).lat, at(0, 0.5).lon, "foot")!;
    const b = snapToStreet(g, idx, at(0.5, 2).lat, at(0.5, 2).lon + 0.00001, "foot")!;
    const r = findRoute(g, adj, a, b, "foot")!;
    const turns = r.steps.filter((s) => s.kind !== "depart" && s.kind !== "arrive");
    expect(turns.length).toBeGreaterThanOrEqual(1);
    expect(turns[0].kind).toBe("left");
    expect(turns[0].street).toBe("Avenida 2");
  });

  it("en coche respeta el sentido único; a pie no", () => {
    const { g, adj, idx } = setup(grid(5, { oneway: true }));
    // De este a oeste por la Calle 2 (sentido único al este).
    const a = snapToStreet(g, idx, at(2, 3.5).lat, at(2, 3.5).lon, "car")!;
    const b = snapToStreet(g, idx, at(2, 0.5).lat, at(2, 0.5).lon, "car")!;
    const foot = findRoute(g, adj, a, b, "foot")!;
    const car = findRoute(g, adj, a, b, "car")!;
    expect(foot.meters).toBeLessThan(3 * 94.2 + 2);
    expect(car.meters).toBeGreaterThan(foot.meters + 150);
  });

  it("una calle solo peatonal no sirve en coche", () => {
    // La Avenida 0 entre las filas 0 y 1 solo a pie: en coche hay que dar la vuelta.
    const { g, adj, idx } = setup(grid(5, { footOnly: [["Avenida 0", 0]] }));
    const a = snapToStreet(g, idx, at(0.2, 0).lat, at(0.2, 0).lon, "foot")!;
    const b = snapToStreet(g, idx, at(0.8, 0).lat, at(0.8, 0).lon, "foot")!;
    expect(findRoute(g, adj, a, b, "foot")!.meters).toBeLessThan(70);
  });

  it("sin conexión para ese modo, null", () => {
    const parts = grid(2);
    const g = decodeGraph(parts);
    g.eFlags.fill(FLAG_FOOT);
    const adj = buildAdjacency(g);
    const idx = indexEdges(g);
    const a = snapToStreet(g, idx, at(0, 0.5).lat, at(0, 0.5).lon, "foot")!;
    const b = snapToStreet(g, idx, at(1, 0.5).lat, at(1, 0.5).lon, "foot")!;
    expect(findRoute(g, adj, a, b, "car")).toBeNull();
  });
});

describe("en camino", () => {
  it("avanza, cuenta lo que falta y nombra el próximo paso", () => {
    const { g, adj, idx } = setup();
    const a = snapToStreet(g, idx, at(0, 0).lat, at(0, 0).lon, "foot")!;
    const b = snapToStreet(g, idx, at(2, 2).lat, at(2, 2).lon, "foot")!;
    const r = findRoute(g, adj, a, b, "foot")!;
    const mid = r.points[1];
    const p = routeProgress(r, mid.lat, mid.lon);
    expect(p.offM).toBeLessThan(1);
    expect(p.remaining).toBeCloseTo(r.meters - mid.at, 0);
    expect(p.next).not.toBeNull();
  });
  it("fuera de la ruta: 40 m, o el error del GPS si es mayor", () => {
    expect(offRoute(30, 5)).toBe(false);
    expect(offRoute(45, 5)).toBe(true);
    expect(offRoute(45, 40)).toBe(false);
    expect(offRoute(120, 400)).toBe(true);
  });
});

describe("turnKind", () => {
  it("clasifica los giros", () => {
    expect(turnKind(5)).toBe("straight");
    expect(turnKind(-30)).toBe("slight-left");
    expect(turnKind(90)).toBe("right");
    expect(turnKind(-150)).toBe("sharp-left");
    expect(turnKind(178)).toBe("u-turn");
  });
});

describe("rendimiento", () => {
  it("una cuadrícula de 150 x 150 (22.500 cruces) se resuelve rápido", () => {
    const { g, adj, idx } = setup(grid(150));
    const a = snapToStreet(g, idx, at(0, 0).lat, at(0, 0).lon, "car")!;
    const b = snapToStreet(g, idx, at(149, 149).lat, at(149, 149).lon, "car")!;
    const t0 = Date.now();
    const r = findRoute(g, adj, a, b, "car");
    expect(r).not.toBeNull();
    expect(Date.now() - t0).toBeLessThan(2000);
  });

  it("una búsqueda larga cede el hilo y llega hasta el final: «no hay ruta» solo si no la hay", async () => {
    // Hasta el 2026-12-21 se rendía a los 250 ms (M-103) y en un teléfono
    // eso eran los trayectos largos: decía que no había ruta y la había.
    const net = buildNetwork(decodeGraph(grid(150)));
    const breathe = vi.fn(() => null);
    const out = await routeBetween(net, at(0, 0), at(149, 149), "car", { breathe });
    expect(out.status).toBe("ready");
    expect(breathe.mock.calls.length).toBeGreaterThan(10);
  });

  it("si llega otra petición, la vieja se deja", async () => {
    const net = buildNetwork(decodeGraph(grid(150)));
    let asked = 0;
    const out = await routeBetween(net, at(0, 0), at(149, 149), "car", { stopped: () => ++asked > 2 });
    expect(out).toEqual({ status: "superseded" });
    expect(asked).toBe(3);
  });
});

describe("routeBetween: de un punto cualquiera a otro", () => {
  const net = buildNetwork(decodeGraph(grid()));
  it("la ruta de dos esquinas es la de siempre", async () => {
    const out = await routeBetween(net, at(0, 0), at(4, 4), "foot");
    expect(out.status === "ready" && out.route.meters).toBeCloseTo(4 * 111.2 + 4 * 94.2, -1);
  });

  it("lejos de toda calle lo dice, sin confundirlo con que no haya ruta", async () => {
    expect(await routeBetween(net, { lat: LAT0 + 0.5, lon: LON0 }, at(4, 4), "foot")).toEqual({ status: "off-network" });
  });

  it("un destino a 700 m de la calle (un aeropuerto) se busca más lejos y hay ruta en coche", async () => {
    // Tijuana: el punto del aeropuerto está en medio de la pista, a más de
    // 400 m de la calle; antes salía «fuera de la red» sin mirar a 1 km.
    const airport = { lat: LAT0 + 4 * STEP + 0.0063, lon: LON0 + 2 * STEP };
    const out = await routeBetween(net, at(0, 0), airport, "car");
    expect(out.status).toBe("ready");
    const start = await routeBetween(net, airport, at(0, 0), "car");
    expect(start.status).toBe("ready");
  });

  it("a más de 1 km de toda calle sigue siendo fuera de la red, también en coche", async () => {
    expect(await routeBetween(net, at(0, 0), { lat: LAT0 + 4 * STEP + 0.0125, lon: LON0 }, "car")).toEqual({ status: "off-network" });
  });

  it("si la calle más cercana es un patio cerrado, sale por la de al lado", async () => {
    // Un tramo suelto, sin unir a nada, entre la Calle 0 y la Calle 1.
    const parts = grid();
    const add = (old: Uint8Array, more: Int32Array | Float32Array) => {
      const out = new Uint8Array(old.length + more.byteLength);
      out.set(old);
      out.set(new Uint8Array(more.buffer), old.length);
      return out;
    };
    const p = at(0.4, 1.4);
    const q = at(0.4, 1.6);
    parts.v = add(parts.v, new Int32Array([p.lat, p.lon, q.lat, q.lon].map((x) => Math.round(x * 1e7))));
    parts.e = add(parts.e, new Int32Array([25, 26, 0, 0, 0, (ROUTE_CLASSES.indexOf("service") << 8) | FLAG_FOOT | FLAG_CAR_FWD | FLAG_CAR_BWD]));
    parts.el = add(parts.el, new Float32Array([18.8]));
    const yard = buildNetwork(decodeGraph(parts));
    const inYard = at(0.4, 1.5);
    expect(snapToStreet(yard.graph, yard.index, inYard.lat, inYard.lon, "foot")!.edge).toBe(40);
    const out = await routeBetween(yard, inYard, at(4, 4), "foot");
    expect(out.status).toBe("ready");
  });

  it("una carretera recta y larga también se encuentra a mitad de camino", async () => {
    // Dos cruces separados 5 km y ni un punto entre ellos: la rejilla solo
    // apuntaba los extremos y a mitad «no había calle».
    const enc = (a: number[], C: typeof Int32Array | typeof Float32Array) => new Uint8Array(new C(a).buffer);
    const e7 = (x: number) => Math.round(x * 1e7);
    const far = { lat: LAT0, lon: LON0 + 0.053 };
    const road = buildNetwork(
      decodeGraph({
        v: enc([e7(LAT0), e7(LON0), e7(far.lat), e7(far.lon)], Int32Array),
        e: enc([0, 1, 0, 0, 0, (ROUTE_CLASSES.indexOf("primary") << 8) | FLAG_FOOT | FLAG_CAR_FWD | FLAG_CAR_BWD], Int32Array),
        el: enc([4985], Float32Array),
        g: new Uint8Array(0),
        names: new TextEncoder().encode(JSON.stringify(["Carretera"])),
      }),
    );
    const out = await routeBetween(road, { lat: LAT0 + 0.0002, lon: LON0 + 0.0265 }, far, "car");
    expect(out.status === "ready" && Math.round(out.route.meters / 100)).toBe(25);
  });
});

describe("routeFromNative: los tramos que devuelve el motor nativo", () => {
  it("dan la misma ruta, los mismos pasos y las mismas calles", () => {
    const { g, adj, idx } = setup();
    const a = snapToStreet(g, idx, at(0, 0.5).lat, at(0, 0.5).lon, "foot")!;
    const b = snapToStreet(g, idx, at(3.3, 2).lat, at(3.3, 2).lon, "foot")!;
    const search = searchRoute(g, adj, [a], [b], b, "foot");
    let step = search.next();
    while (!step.done) step = search.next();
    const legs = step.value!;
    const head: number[] = [];
    const points: number[] = [];
    for (const l of legs) {
      const pts = edgePoints(g, l.edge);
      head.push(l.from, l.to, g.eLen[l.edge], g.eClass[l.edge], g.eFlags[l.edge], pts.length);
      for (const [la, lo] of pts) points.push(la, lo);
    }
    const names = legs.map((l) => (g.eName[l.edge] >= 0 ? g.names[g.eName[l.edge]] : ""));
    const mine = routeFromLegs(g, "foot", legs)!;
    const theirs = routeFromNative("foot", head, points, names)!;
    expect(theirs.steps.map((s) => [s.kind, s.street])).toEqual(mine.steps.map((s) => [s.kind, s.street]));
    expect(theirs.points).toEqual(mine.points);
    expect(theirs.meters).toBeCloseTo(mine.meters, 6);
    expect(theirs.seconds).toBeCloseTo(mine.seconds, 6);
  });

  it("una respuesta que no cuadra no es una ruta", () => {
    expect(routeFromNative("foot", [], [], [])).toBeNull();
    expect(routeFromNative("foot", [0, 10, 10, 6, 7, 2], [32, -110], ["Calle"])).toBeNull();
    expect(routeFromNative("foot", [0, 10, 10, 6, 7, 1], [32, -110], ["Calle"])).toBeNull();
    expect(routeFromNative("foot", [0, 10, 10, 6, 7, 2], [32, -110, 32, -111], [])).toBeNull();
  });
});

describe("utf8 sin TextDecoder", () => {
  it("decodifica acentos, eñes y emojis", async () => {
    const { utf8 } = await import("./routing");
    const text = "Calle Única · Peñasco 🚒";
    const bytes = new TextEncoder().encode(text);
    const saved = globalThis.TextDecoder;
    // @ts-expect-error: se quita a propósito
    globalThis.TextDecoder = undefined;
    try {
      expect(utf8(bytes)).toBe(text);
    } finally {
      globalThis.TextDecoder = saved;
    }
  });
});

describe("la misma vía con otro nombre de tramo (red real de Tucson)", () => {
  it("sin dirección ni tipo de vía", () => {
    expect(streetCore("West Speedway Boulevard")).toBe("speedway");
    expect(streetCore("N Oracle Rd")).toBe("oracle");
    expect(streetCore("Calle Única")).toBe("unica");
    expect(streetCore("North Freeway Road")).toBe("freeway");
  });
  it("West/East Speedway y South Freeway/North Freeway Road son la misma; Oracle y Speedway no", () => {
    expect(sameStreet("West Speedway Boulevard", "East Speedway Boulevard")).toBe(true);
    expect(sameStreet("South Freeway", "North Freeway Road")).toBe(true);
    expect(sameStreet("North Oracle Road", "East Speedway Boulevard")).toBe(false);
    expect(sameStreet("", "Speedway")).toBe(false);
  });
});

describe("MN-1: ir al punto exacto donde estás", () => {
  const net = buildNetwork(decodeGraph(grid()));
  const p = { lat: LAT0 + 2.3 * STEP, lon: LON0 + 2 * STEP + 0.00001 };

  it("el motor de aquí da una ruta de 0 m, no «no hay ruta»", async () => {
    const out = await routeBetween(net, p, p, "foot");
    expect(out.status).toBe("ready");
    if (out.status !== "ready") return;
    expect(out.route.meters).toBeLessThan(0.01);
    expect(out.route.points.length).toBeGreaterThanOrEqual(1);
    const progress = routeProgress(out.route, p.lat, p.lon);
    expect(progress.remaining).toBe(0);
    expect(progress.next).toBeNull();
    expect(Number.isFinite(progress.offM)).toBe(true);
  });

  it("el formato del motor nativo, un tramo con metro inicial = final, también", () => {
    const res = ROUTE_CLASSES.indexOf("residential");
    const all = FLAG_FOOT | FLAG_CAR_FWD | FLAG_CAR_BWD;
    const route = routeFromNative("foot", [50, 50, 111, res, all, 2], [LAT0, LON0, LAT0 + STEP, LON0], ["Calle"]);
    expect(route).not.toBeNull();
    expect(route!.meters).toBe(0);
  });

  it("sin tramos sigue sin haber ruta", () => {
    expect(routeFromLegs(decodeGraph(grid()), "foot", [])).toBeNull();
  });
});

describe("MN-7: la ruta acaba en una calle lejos del destino", () => {
  /** La cuadrícula de 3 x 3 y un tramo suelto (una isla) ~190 m al este del borde. */
  function island() {
    const parts = grid(3);
    const enc = (a: number[], C: typeof Int32Array | typeof Float32Array) => new Uint8Array(new C(a).buffer);
    const v = [...new Int32Array(parts.v.buffer.slice(0))];
    const a = v.length / 2;
    v.push(Math.round(LAT0 * 1e7), Math.round((LON0 + 0.004) * 1e7), Math.round((LAT0 + STEP) * 1e7), Math.round((LON0 + 0.004) * 1e7));
    const e = [...new Int32Array(parts.e.buffer.slice(0)), a, a + 1, 0, 0, 0, (ROUTE_CLASSES.indexOf("residential") << 8) | FLAG_FOOT];
    const el = [...new Float32Array(parts.el.buffer.slice(0)), 111];
    return buildNetwork(decodeGraph({ ...parts, v: enc(v, Int32Array), e: enc(e, Int32Array), el: enc(el, Float32Array) }));
  }
  const target = { lat: LAT0 + STEP / 2, lon: LON0 + 0.004 };

  it("lo dice: el último paso deja la calle con lo que falta en recto, y la llegada es en el destino", async () => {
    const out = await routeBetween(island(), at(0, 0), target, "foot");
    expect(out.status).toBe("ready");
    if (out.status !== "ready") return;
    const { route } = out;
    const end = route.points[route.points.length - 1];
    const gap = distanceM(end.lat, end.lon, target.lat, target.lon);
    expect(gap).toBeGreaterThan(150);
    const last = route.steps[route.steps.length - 1];
    const leave = route.steps[route.steps.length - 2];
    // No se anuncia «Llegas a…» al final de la calle.
    expect(leave.offRoadM).toBeCloseTo(gap, 3);
    expect(leave.at).toBeCloseTo(end.at, 6);
    expect(last).toMatchObject({ kind: "arrive", lat: target.lat, lon: target.lon });
    expect(last.at).toBeCloseTo(end.at + gap, 6);
    // La distancia y la hora de llegada cuentan el resto, a paso de peatón.
    expect(route.tail).toMatchObject({ lat: target.lat, lon: target.lon });
    expect(route.meters).toBeCloseTo(end.at + gap, 6);
    expect(route.tail!.seconds).toBeCloseTo(gap / 1.35, 3);
    expect(remainingSeconds(route, route.meters)).toBeCloseTo(route.seconds, 6);
    expect(remainingSeconds(route, gap)).toBeCloseTo(route.tail!.seconds, 6);
  });

  it("andando el trozo en recto no se está fuera de la ruta, y lo que falta baja hasta el destino", async () => {
    const out = await routeBetween(island(), at(0, 0), target, "foot");
    if (out.status !== "ready") throw new Error(out.status);
    const { route } = out;
    const end = route.points[route.points.length - 1];
    const mid = { lat: (end.lat + target.lat) / 2, lon: (end.lon + target.lon) / 2 };
    const p = routeProgress(route, mid.lat, mid.lon, route.tail ? route.meters - route.tail.meters : 0);
    expect(p.offM).toBeLessThan(1);
    expect(p.remaining).toBeCloseTo(route.tail!.meters / 2, 0);
    expect(p.next?.kind).toBe("arrive");
  });

  it("a menos de 30 m no cambia nada: la llegada es el final de la calle", async () => {
    const out = await routeBetween(buildNetwork(decodeGraph(grid())), at(0, 0), { lat: LAT0 + 4 * STEP + 0.0001, lon: LON0 + 4 * STEP }, "foot");
    if (out.status !== "ready") throw new Error(out.status);
    expect(out.route.tail).toBeUndefined();
    expect(out.route.steps.at(-1)?.kind).toBe("arrive");
    expect(out.route.steps.some((s) => s.offRoadM !== undefined)).toBe(false);
    expect(TAIL_MIN_M).toBe(30);
  });

  it("la ruta del motor nativo recibe el mismo trato", () => {
    const route = routeFromNative("foot", [0, 111, 111, ROUTE_CLASSES.indexOf("residential"), FLAG_FOOT, 2], [LAT0, LON0, LAT0 + STEP, LON0], ["Calle"])!;
    const far = withTail(route, { lat: LAT0 + STEP, lon: LON0 + 0.003 });
    expect(far.tail?.meters).toBeGreaterThan(250);
    expect(far.steps.at(-2)?.offRoadM).toBeCloseTo(far.tail!.meters, 6);
    expect(withTail(route, { lat: LAT0 + STEP, lon: LON0 + 0.0001 })).toBe(route);
  });
});
