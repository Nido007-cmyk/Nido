/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// M-115: guiar con la posición de hace un rato. Con un fijo no vivo
// o viejo, useNavigation no anuncia pasos ni recalcula rutas, y el
// estado marca el progreso como no actual; con el fijo vivo, todo
// queda como siempre. La red es la cuadrícula de juguete de
// routing.test.ts, construida con el mismo formato binario.
import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { renderHook, waitFor } from "@testing-library/react-native";
import { createJsRouter } from "../../maps/packRouter";
import { decodeGraph, FLAG_CAR_BWD, FLAG_CAR_FWD, FLAG_FOOT, ROUTE_CLASSES, type RouteOutcome } from "../../maps/routing";
import { fixIsStale, useNavigation, type NavFix } from "./useNavigation";
import type { OpenMapPack } from "../../maps/mbtiles";
import type { Place } from "../../maps/places";

const LAT0 = 32.22;
const LON0 = -110.97;
const STEP = 0.001;

function grid(n = 5): Record<string, Uint8Array> {
  const v: number[] = [];
  const id = (i: number, j: number) => i * n + j;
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
  for (let i = 0; i < n; i++) for (let j = 0; j + 1 < n; j++) add(id(i, j), id(i, j + 1), `Calle ${i}`, all);
  for (let j = 0; j < n; j++) for (let i = 0; i + 1 < n; i++) add(id(i, j), id(i + 1, j), `Avenida ${j}`, all);
  const enc = (a: number[], C: typeof Int32Array | typeof Float32Array) => new Uint8Array(new C(a).buffer);
  return {
    v: enc(v, Int32Array),
    e: enc(e, Int32Array),
    el: enc(el, Float32Array),
    g: new Uint8Array(0),
    names: new TextEncoder().encode(JSON.stringify(names)),
  };
}

const router = createJsRouter(decodeGraph(grid()));
const mockRoute = jest.fn(router.route);
const mockRouter = jest.fn(async () => ({ ...router, route: mockRoute }));
const pack = { id: "doble", router: mockRouter } as unknown as OpenMapPack;
const target: Place = { kind: "hospital", name: "Destino", lat: LAT0 + 4 * STEP, lon: LON0 + 4 * STEP };
const at = (i: number, j: number) => ({ lat: LAT0 + i * STEP, lon: LON0 + j * STEP });
const liveFix = (lat: number, lon: number): NavFix => ({ latitude: lat, longitude: lon, accuracyM: 5, live: true, ageMs: 100 });

describe("useNavigation · M-115", () => {
  beforeEach(() => {
    mockRouter.mockClear();
    mockRoute.mockClear();
    mockRoute.mockImplementation(router.route);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("fixIsStale: la vara es no vivo o más de 10 s", () => {
    expect(fixIsStale(null)).toBe(false);
    expect(fixIsStale({ latitude: 0, longitude: 0 })).toBe(false);
    expect(fixIsStale({ latitude: 0, longitude: 0, live: true, ageMs: 9_999 })).toBe(false);
    expect(fixIsStale({ latitude: 0, longitude: 0, live: false, ageMs: 0 })).toBe(true);
    expect(fixIsStale({ latitude: 0, longitude: 0, live: true, ageMs: 60_000 })).toBe(true);
  });

  it("con el fijo viejo: ni anuncios, ni recálculo, y el estado marca no actual", async () => {
    const onAnnounce = jest.fn();
    const start = at(0, 0);
    const hook = await renderHook(
      ({ fix }: { fix: NavFix }) => useNavigation(pack, target, fix, "foot", null, onAnnounce),
      { initialProps: { fix: liveFix(start.lat, start.lon) } },
    );
    await waitFor(() => expect(hook.result.current.status).toBe("ready"));
    const route = hook.result.current.route!;
    expect(route).not.toBeNull();
    // El punto de la ruta a ~30 m del final (interpolado sobre el
    // último tramo: los puntos de la ruta son los cruces, a ~100 m):
    // con el fijo vivo, el paso que sigue (la llegada, nunca el
    // anunciado al empezar) se anunciaría (anuncio a pie: 40 m).
    const pA = route.points[route.points.length - 2];
    const pB = route.points[route.points.length - 1];
    const seg = pB.at - pA.at;
    const frac = seg > 0 ? (seg - 30) / seg : 0;
    const nearPoint = { lat: pA.lat + frac * (pB.lat - pA.lat), lon: pA.lon + frac * (pB.lon - pA.lon) };
    const announceCalls = onAnnounce.mock.calls.length;
    const routerCalls = mockRouter.mock.calls.length;
    const progressBefore = hook.result.current.progress;

    // El mismo punto, con la posición de hace 60 s: silencio.
    await hook.rerender({ fix: { latitude: nearPoint.lat, longitude: nearPoint.lon, accuracyM: 5, live: true, ageMs: 60_000 } });
    expect(onAnnounce.mock.calls.length).toBe(announceCalls);
    expect(mockRouter.mock.calls.length).toBe(routerCalls);
    expect(hook.result.current.stale).toBe(true);
    expect(hook.result.current.progress).toBe(progressBefore);

    // Y lejos de la ruta (recalcularía), viejo también: ni recálculo.
    const far = at(4, 0);
    jest.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
    await hook.rerender({ fix: { latitude: far.lat, longitude: far.lon, accuracyM: 5, live: false, ageMs: 60_000 } });
    await hook.rerender({ fix: { latitude: far.lat + 0.0005, longitude: far.lon, accuracyM: 5, live: false, ageMs: 61_000 } });
    expect(mockRouter.mock.calls.length).toBe(routerCalls);
    expect(hook.result.current.stale).toBe(true);

    // Con el fijo vivo en el punto del giro: el anuncio llega y la
    // marca de no actual se quita.
    await hook.rerender({ fix: liveFix(nearPoint.lat, nearPoint.lon) });
    expect(onAnnounce.mock.calls.length).toBeGreaterThan(announceCalls);
    expect(hook.result.current.stale).toBe(false);
  });
});

describe("useNavigation · empezar, reintentar y cambiar de idea (2026-12-21)", () => {
  beforeEach(() => {
    mockRoute.mockReset();
    mockRoute.mockImplementation(router.route);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  const show = (fix: NavFix, start: { lat: number; lon: number } | null = null) =>
    renderHook(({ fix, start }: { fix: NavFix; start: { lat: number; lon: number } | null }) => useNavigation(pack, target, fix, "foot", start), {
      initialProps: { fix, start },
    });

  it("quien empieza lejos de una calle pasa solo a la ruta al acercarse a una", async () => {
    const away = { lat: LAT0 - 0.02, lon: LON0 };
    const hook = await show(liveFix(away.lat, away.lon));
    await waitFor(() => expect(hook.result.current.status).toBe("off-network"));
    // Moverse poco, o al momento, no vuelve a preguntar.
    const asked = mockRoute.mock.calls.length;
    await hook.rerender({ fix: liveFix(away.lat + 0.0001, away.lon), start: null });
    expect(mockRoute.mock.calls.length).toBe(asked);
    jest.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
    await hook.rerender({ fix: liveFix(at(0, 0).lat, at(0, 0).lon), start: null });
    await waitFor(() => expect(hook.result.current.status).toBe("ready"));
  });

  it("otra salida elegida en el mapa calcula otra ruta", async () => {
    const from = at(0, 0);
    const hook = await show(liveFix(from.lat, from.lon), from);
    await waitFor(() => expect(hook.result.current.status).toBe("ready"));
    const long = hook.result.current.route!.meters;
    const near = at(4, 3);
    await hook.rerender({ fix: liveFix(near.lat, near.lon), start: near });
    await waitFor(() => expect(hook.result.current.route?.meters ?? long).toBeLessThan(long / 2));
  });

  it("una respuesta que llega tarde no pisa a la nueva, y una dejada a medias no dice nada", async () => {
    let release: (r: RouteOutcome) => void = () => undefined;
    mockRoute.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    const from = at(0, 0);
    const hook = await show(liveFix(from.lat, from.lon), from);
    expect(hook.result.current.status).toBe("computing");
    const near = at(4, 3);
    await hook.rerender({ fix: liveFix(near.lat, near.lon), start: near });
    await waitFor(() => expect(hook.result.current.status).toBe("ready"));
    const route = hook.result.current.route;
    release({ status: "no-route" });
    await new Promise((r) => setTimeout(r, 20));
    expect(hook.result.current.route).toBe(route);

    mockRoute.mockImplementation(async () => ({ status: "superseded" }));
    await hook.rerender({ fix: liveFix(from.lat, from.lon), start: from });
    await new Promise((r) => setTimeout(r, 20));
    expect(hook.result.current.status).toBe("computing");
  });

  it("si el motor de rutas falla, la guía sigue en línea recta", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockRoute.mockRejectedValue(new Error("nativo"));
    const hook = await show(liveFix(at(0, 0).lat, at(0, 0).lon));
    await waitFor(() => expect(hook.result.current.status).toBe("no-graph"));
    expect(warn).toHaveBeenCalled();
  });
});

describe("M-115 · la clave del aviso vive en los tres idiomas", () => {
  it("mapScreen.guide.stale existe y no está vacía en es, en y pt", () => {
    for (const lang of ["es", "en", "pt"]) {
      const locale = require(`../../i18n/locales/${lang}.json`) as {
        mapScreen: { guide: Record<string, string> };
      };
      expect(typeof locale.mapScreen.guide.stale).toBe("string");
      expect(locale.mapScreen.guide.stale.length).toBeGreaterThan(10);
      expect(locale.mapScreen.guide.stale).not.toContain("{{");
    }
  });
});
