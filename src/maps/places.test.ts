/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Mapas sin red, «Lugares cerca» (0.1.150, pasada del dueño en la Tab A9+).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  POI_KINDS,
  arrived,
  arrowAngle,
  bearingDeg,
  builderVersionOf,
  distanceM,
  kindsPresent,
  legendFor,
  nearestPlaces,
  placesFromRows,
  POI_KINDS_V2,
} from "./places";

describe("distancia y rumbo", () => {
  it("un grado de latitud son ~111,2 km y apunta al norte", () => {
    expect(distanceM(0, 0, 1, 0)).toBeCloseTo(111195, -1);
    expect(bearingDeg(0, 0, 1, 0)).toBeCloseTo(0, 6);
  });
  it("este, sur y oeste", () => {
    expect(bearingDeg(0, 0, 0, 1)).toBeCloseTo(90, 6);
    expect(bearingDeg(0, 0, -1, 0)).toBeCloseTo(180, 6);
    expect(bearingDeg(0, 0, 0, -1)).toBeCloseTo(270, 6);
  });
  it("Tucson: del centro a la Universidad de Arizona, unos 2,5 km al este-noreste", () => {
    const d = distanceM(32.2217, -110.9742, 32.2319, -110.9501);
    expect(d).toBeGreaterThan(2400);
    expect(d).toBeLessThan(2600);
    const b = bearingDeg(32.2217, -110.9742, 32.2319, -110.9501);
    expect(b).toBeGreaterThan(55);
    expect(b).toBeLessThan(70);
  });
});

describe("la flecha", () => {
  it("resta el rumbo del teléfono y queda en (-180, 180]", () => {
    expect(arrowAngle(90, 0)).toBe(90);
    expect(arrowAngle(90, 90)).toBe(0);
    expect(arrowAngle(10, 350)).toBe(20);
    expect(arrowAngle(350, 10)).toBe(-20);
    expect(arrowAngle(180, 0)).toBe(180);
  });
  it("sin brújula, el rumbo absoluto (norte arriba)", () => {
    expect(arrowAngle(270, null)).toBe(-90);
  });
});

describe("los más cercanos", () => {
  const places = [
    { kind: "hospital", name: "Lejos", lat: 0.05, lon: 0 },
    { kind: "hospital", name: "Cerca", lat: 0.001, lon: 0 },
    { kind: "drinking_water", name: "", lat: 0.002, lon: 0 },
  ];
  it("ordena por distancia y filtra por clase", () => {
    expect(nearestPlaces(places, 0, 0).map((p) => p.name)).toEqual(["Cerca", "", "Lejos"]);
    expect(nearestPlaces(places, 0, 0, { kind: "hospital", limit: 1 }).map((p) => p.name)).toEqual(["Cerca"]);
  });
  it("las clases presentes salen en el orden de la leyenda", () => {
    expect(kindsPresent(places)).toEqual(["hospital", "drinking_water"]);
  });
  it("llegada: 25 m, o el error del GPS hasta 60 m", () => {
    expect(arrived(20, 5)).toBe(true);
    expect(arrived(40, 5)).toBe(false);
    expect(arrived(40, 50)).toBe(true);
    expect(arrived(70, 500)).toBe(false);
  });
});

describe("filas de la tabla pois", () => {
  it("descarta clases desconocidas y coordenadas imposibles", () => {
    const out = placesFromRows([
      { kind: "hospital", name: " Uno ", lat: 32.2, lon: -110.9 },
      { kind: "casino", name: "x", lat: 1, lon: 1 },
      { kind: "police", name: null, lat: 91, lon: 0 },
      { kind: "police", name: null, lat: "32.1", lon: "-110.8" },
    ]);
    expect(out).toEqual([
      { kind: "hospital", name: "Uno", lat: 32.2, lon: -110.9 },
      { kind: "police", name: "", lat: 32.1, lon: -110.8 },
    ]);
  });
});

describe("la leyenda dice lo que el pack dibuja", () => {
  it("lee la versión del constructor", () => {
    expect(builderVersionOf("NIDO build-map-pack.py 3, Pillow 13.0.0")).toBe(3);
    expect(builderVersionOf("NIDO build-map-pack.py 2, Pillow 13.0.0")).toBe(2);
    expect(builderVersionOf(null)).toBeNull();
  });
  it("constructor 3: todas las clases con símbolo; antes, las siete de color", () => {
    expect(legendFor(3)).toBe(POI_KINDS);
    expect(legendFor(2)).toBe(POI_KINDS_V2);
    expect(legendFor(null)).toBe(POI_KINDS_V2);
  });
  it("las clases y colores son los del constructor (scripts/build-map-pack.py)", () => {
    const py = readFileSync("scripts/build-map-pack.py", "utf8");
    const builder = [...py.matchAll(/\): \("(\w+)", \((\d+), (\d+), (\d+)\), "(\w+)"\)/g)].map((m) => ({
      id: m[1],
      rgb: [Number(m[2]), Number(m[3]), Number(m[4])],
      glyph: m[5],
    }));
    const sort = <T extends { id: string }>(a: T[]) => [...a].sort((x, y) => x.id.localeCompare(y.id));
    expect(sort(builder)).toEqual(sort(POI_KINDS.map((k) => ({ id: k.id, rgb: [...k.rgb], glyph: k.glyph }))));
  });
  it("ninguna clase es azul como el punto de la posición", () => {
    for (const k of POI_KINDS) {
      const [r, g, b] = k.rgb;
      expect(b > r + 40 && b > g + 20, k.id).toBe(false);
    }
  });
});

describe("textos de la leyenda y los lugares en es/en/pt", () => {
  it.each(["es", "en", "pt"])("%s tiene nombre para cada clase y sin raya", (lang) => {
    const d = JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, "utf8"));
    for (const k of POI_KINDS) {
      expect(d.mapScreen.poi[k.id], k.id).toBeTruthy();
    }
    const all = JSON.stringify([d.mapScreen.poi, d.mapScreen.places, d.mapScreen.guide, d.mapScreen.legend]);
    expect(all).not.toMatch(/—/);
  });
});
