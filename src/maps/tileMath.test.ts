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
  visibleTiles,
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

describe("visibleTiles", () => {
  it("a zoom entero cubre la ventana sin huecos", () => {
    const c = lonLatToWorld(-3.7, 40.4, 10, 512);
    const tiles = visibleTiles({ centerX: c.x, centerY: c.y, zoom: 10, width: 1080, height: 1920, tileSize: 512, minDataZoom: 0, maxDataZoom: 14 });
    expect(tiles.length).toBeGreaterThanOrEqual(6);
    expect(tiles.every((t) => t.z === 10 && t.size === 512)).toBe(true);
    const minLeft = Math.min(...tiles.map((t) => t.left));
    const maxRight = Math.max(...tiles.map((t) => t.left + t.size));
    expect(minLeft).toBeLessThanOrEqual(0);
    expect(maxRight).toBeGreaterThanOrEqual(1080);
  });

  it("por encima del zoom máximo estira la última capa (sobrezoom)", () => {
    const c = lonLatToWorld(0, 0, 16, 512);
    const tiles = visibleTiles({ centerX: c.x, centerY: c.y, zoom: 16, width: 500, height: 500, tileSize: 512, minDataZoom: 0, maxDataZoom: 14 });
    expect(tiles.every((t) => t.z === 14 && t.size === 2048)).toBe(true);
  });

  it("no pide teselas fuera del mundo", () => {
    const tiles = visibleTiles({ centerX: 0, centerY: 0, zoom: 0, width: 2000, height: 2000, tileSize: 256, minDataZoom: 0, maxDataZoom: 5 });
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toMatchObject({ z: 0, x: 0, y: 0 });
  });

  it("una ventana vacía no pide nada", () => {
    expect(visibleTiles({ centerX: 0, centerY: 0, zoom: 3, width: 0, height: 10, tileSize: 256, minDataZoom: 0, maxDataZoom: 5 })).toEqual([]);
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

describe("teselas nítidas en pantallas densas (0.1.150)", () => {
  const base = { centerX: 1000, centerY: 1000, width: 400, height: 800, tileSize: 256, minDataZoom: 10, maxDataZoom: 16, tilePixels: 512 };
  it("a 1,5 px por punto basta el nivel redondeado", () => {
    expect(visibleTiles({ ...base, zoom: 15.4, pixelRatio: 1.5 })[0].z).toBe(15);
  });
  it("a 3 px por punto, con la tesela estirada, se usa el nivel siguiente", () => {
    expect(visibleTiles({ ...base, zoom: 15.4, pixelRatio: 3 })[0].z).toBe(16);
  });
  it("sin nivel siguiente en el pack, el último", () => {
    expect(visibleTiles({ ...base, zoom: 16.4, pixelRatio: 3 })[0].z).toBe(16);
  });
  it("sin pixelRatio, como antes", () => {
    expect(visibleTiles({ ...base, zoom: 15.4 })[0].z).toBe(15);
  });
});
