/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import {
  MAX_LAT,
  boundsContain,
  clampCenterToBounds,
  distanceMeters,
  lonLatToWorld,
  metersPerPixel,
  niceScale,
  mapCanvas,
  tileRange,
  worldToLonLat,
  wrapLon,
  xyzToTmsRow,
} from "./tileMath";

describe("Web Mercator", () => {
  it("el origen (0,0) cae en el centro del mundo", () => {
    const p = lonLatToWorld(0, 0, 0, 256);
    expect(p.x).toBeCloseTo(128, 9);
    expect(p.y).toBeCloseTo(128, 9);
  });

  it("las esquinas del mundo son ±180 y ±MAX_LAT", () => {
    expect(lonLatToWorld(-180, MAX_LAT, 2, 512).x).toBeCloseTo(0, 6);
    expect(lonLatToWorld(-180, MAX_LAT, 2, 512).y).toBeCloseTo(0, 4);
    expect(lonLatToWorld(180, -MAX_LAT, 2, 512).y).toBeCloseTo(2048, 4);
  });

  it("ida y vuelta conserva el punto (Madrid, Quito, Sídney)", () => {
    for (const [lon, lat] of [
      [-3.70379, 40.41678],
      [-78.4678, -0.1807],
      [151.2093, -33.8688],
    ]) {
      const w = lonLatToWorld(lon, lat, 14.3, 512);
      const back = worldToLonLat(w.x, w.y, 14.3, 512);
      expect(back.lon).toBeCloseTo(lon, 9);
      expect(back.lat).toBeCloseTo(lat, 9);
    }
  });

  it("los polos se recortan a MAX_LAT en vez de dar infinito", () => {
    expect(Number.isFinite(lonLatToWorld(0, 90, 3, 256).y)).toBe(true);
  });

  it("wrapLon deja la longitud en [-180, 180]", () => {
    expect(wrapLon(190)).toBeCloseTo(-170, 9);
    expect(wrapLon(-190)).toBeCloseTo(170, 9);
    expect(wrapLon(180)).toBe(180);
  });

  it("un píxel mide unos 156 km en el ecuador a z0 con teselas de 256", () => {
    expect(metersPerPixel(0, 0, 256)).toBeCloseTo(156543.03, 1);
    expect(metersPerPixel(60, 0, 256)).toBeCloseTo(156543.03 / 2, 1);
  });

  it("la fila TMS invierte la XYZ", () => {
    expect(xyzToTmsRow(0, 0)).toBe(0);
    expect(xyzToTmsRow(3, 0)).toBe(7);
    expect(xyzToTmsRow(3, 7)).toBe(0);
  });
});

describe("tileRange", () => {
  const madrid = (zoom: number) => lonLatToWorld(-3.7, 40.4, zoom, 512);
  it("a zoom entero cubre la ventana sin huecos y sin sobrar", () => {
    const c = madrid(10);
    const r = tileRange({ centerX: c.x, centerY: c.y, zoom: 10, width: 1080, height: 1920, tileSize: 512, minDataZoom: 0, maxDataZoom: 14 })!;
    expect(r.z).toBe(10);
    expect(r.x0 * 512).toBeLessThanOrEqual(c.x - 540);
    expect((r.x0 + 1) * 512).toBeGreaterThan(c.x - 540);
    expect((r.x1 + 1) * 512).toBeGreaterThan(c.x + 540);
    expect(r.x1 * 512).toBeLessThanOrEqual(c.x + 540);
    expect(r.y0 * 512).toBeLessThanOrEqual(c.y - 960);
    expect((r.y1 + 1) * 512).toBeGreaterThan(c.y + 960);
  });

  it("el margen pide la orilla de más", () => {
    const c = madrid(10);
    const at = { centerX: c.x, centerY: c.y, zoom: 10, width: 512, height: 512, tileSize: 512, minDataZoom: 0, maxDataZoom: 14 };
    const near = tileRange(at)!;
    const wide = tileRange({ ...at, margin: 512 })!;
    expect([wide.x0, wide.y0, wide.x1, wide.y1]).toEqual([near.x0 - 1, near.y0 - 1, near.x1 + 1, near.y1 + 1]);
  });

  it("por encima del zoom máximo estira la última capa (sobrezoom)", () => {
    const c = lonLatToWorld(0, 0, 16, 512);
    const r = tileRange({ centerX: c.x, centerY: c.y, zoom: 16, width: 500, height: 500, tileSize: 512, minDataZoom: 0, maxDataZoom: 14 });
    // Una tesela del 14 mide 2048 a ese zoom: el centro es una esquina de cuatro.
    expect(r).toEqual({ z: 14, x0: 8191, y0: 8191, x1: 8192, y1: 8192 });
  });

  it("no pide teselas fuera del mundo", () => {
    const r = tileRange({ centerX: 0, centerY: 0, zoom: 0, width: 2000, height: 2000, tileSize: 256, minDataZoom: 0, maxDataZoom: 5, margin: 300 });
    expect(r).toEqual({ z: 0, x0: 0, y0: 0, x1: 0, y1: 0 });
  });

  it("una ventana vacía no pide nada", () => {
    expect(tileRange({ centerX: 0, centerY: 0, zoom: 3, width: 0, height: 10, tileSize: 256, minDataZoom: 0, maxDataZoom: 5 })).toBeNull();
  });
});

describe("mapCanvas", () => {
  it("un punto del lienzo se ve donde lo pone la proyección, a cualquier zoom", () => {
    for (const zoom of [11, 13.4, 13.5, 14.49, 16.73]) {
      const p = lonLatToWorld(-110.97, 32.22, zoom, 256);
      const left = p.x - 137.25;
      const top = p.y - 402.5;
      const c = mapCanvas(left, top, zoom);
      expect(Number.isInteger(c.zoom)).toBe(true);
      const w = lonLatToWorld(-110.97, 32.22, c.zoom, 256);
      expect((w.x - c.originX) * c.scale + c.translateX).toBeCloseTo(137.25, 5);
      expect((w.y - c.originY) * c.scale + c.translateY).toBeCloseTo(402.5, 5);
      // Lo que se pinta queda cerca del origen: ni un número enorme.
      expect(w.x - c.originX).toBeLessThan(1024 + 200);
    }
  });

  it("al arrastrar, el lienzo se mueve y su contenido no cambia de sitio", () => {
    const a = mapCanvas(500_100, 300_300, 14.3);
    const b = mapCanvas(500_160, 300_220, 14.3);
    expect([b.zoom, b.originX, b.originY, b.scale]).toEqual([a.zoom, a.originX, a.originY, a.scale]);
    expect(b.translateX - a.translateX).toBeCloseTo(-60, 6);
    expect(b.translateY - a.translateY).toBeCloseTo(80, 6);
  });
});

describe("límites y distancias", () => {
  const madrid = { west: -3.9, south: 40.3, east: -3.5, north: 40.6 };

  it("boundsContain", () => {
    expect(boundsContain(madrid, -3.7, 40.4)).toBe(true);
    expect(boundsContain(madrid, -4.0, 40.4)).toBe(false);
  });

  it("el encuadre no sale de los límites del pack", () => {
    const z = 12;
    const far = lonLatToWorld(10, 50, z, 512);
    const c = clampCenterToBounds(far.x, far.y, z, 400, 400, 512, madrid);
    const ll = worldToLonLat(c.x, c.y, z, 512);
    expect(boundsContain(madrid, ll.lon, ll.lat)).toBe(true);
  });

  it("si la ventana es mayor que el pack, centra el pack", () => {
    const c = clampCenterToBounds(0, 0, 3, 5000, 5000, 512, madrid);
    const ll = worldToLonLat(c.x, c.y, 3, 512);
    expect(ll.lon).toBeCloseTo(-3.7, 6);
  });

  it("Madrid a Barcelona son unos 505 km", () => {
    expect(distanceMeters(40.41678, -3.70379, 41.38879, 2.15899) / 1000).toBeCloseTo(505, -1);
  });

  it("la barra de escala usa 1, 2 o 5 por potencia de diez", () => {
    expect(niceScale(1, 120)).toEqual({ meters: 100, px: 100 });
    expect(niceScale(3, 120).meters).toBe(200);
    expect(niceScale(0.5, 120).meters).toBe(50);
    expect(niceScale(0, 120)).toEqual({ meters: 0, px: 0 });
  });
});

describe("teselas nítidas en pantallas densas (0.1.151)", () => {
  const base = { centerX: 1000, centerY: 1000, width: 400, height: 800, tileSize: 256, minDataZoom: 10, maxDataZoom: 16, tilePixels: 512 };
  it("a 1,5 px por punto basta el nivel redondeado", () => {
    expect(tileRange({ ...base, zoom: 15.4, pixelRatio: 1.5 })!.z).toBe(15);
  });
  it("a 3 px por punto, con la tesela estirada, se usa el nivel siguiente", () => {
    expect(tileRange({ ...base, zoom: 15.4, pixelRatio: 3 })!.z).toBe(16);
  });
  it("sin nivel siguiente en el pack, el último", () => {
    expect(tileRange({ ...base, zoom: 16.4, pixelRatio: 3 })!.z).toBe(16);
  });
  it("sin pixelRatio, como antes", () => {
    expect(tileRange({ ...base, zoom: 15.4 })!.z).toBe(15);
  });
});
