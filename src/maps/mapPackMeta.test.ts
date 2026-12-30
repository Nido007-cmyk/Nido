/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseMapPackMeta } from "./mapPackMeta";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { depthInside, groupMapPacks, mapCountry, mapPacks, mapPackBounds, packCovers, rankMapPacks, distanceToBounds } from "./mapPacks";
import type { CatalogModel } from "../models/manifest";

const GOOD: Record<string, string> = {
  name: "Madrid",
  format: "png",
  type: "baselayer",
  version: "1",
  nido_format: "nido-map-pack",
  nido_format_version: "1",
  bounds: "-3.9,40.3,-3.5,40.6",
  center: "-3.7,40.42,12",
  minzoom: "6",
  maxzoom: "15",
  tile_size: "512",
  attribution: "© OpenStreetMap contributors",
  license: "Map data: Open Database License (ODbL) 1.0, https://www.openstreetmap.org/copyright",
  osm_data_date: "2026-12-01",
  source: "Geofabrik extract",
  tile_count: "1234",
};

describe("parseMapPackMeta", () => {
  it("acepta un pack bien construido", () => {
    const r = parseMapPackMeta(GOOD);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.meta).toMatchObject({
      name: "Madrid",
      minZoom: 6,
      maxZoom: 15,
      tileSize: 512,
      center: { lon: -3.7, lat: 40.42, zoom: 12 },
      osmDataDate: "2026-12-01",
      tileCount: 1234,
    });
    expect(r.meta.bounds).toEqual({ west: -3.9, south: 40.3, east: -3.5, north: 40.6 });
  });

  it.each([
    ["nido_format", "boar", "not-a-map-pack"],
    ["nido_format_version", "2", "unsupported-version"],
    ["format", "pbf", "not-png"],
    ["tile_size", "300", "bad-tile-size"],
    ["maxzoom", "19", "bad-zoom"],
    ["minzoom", "16", "bad-zoom"],
    ["minzoom", "1.5", "bad-zoom"],
    ["bounds", "-3.5,40.3,-3.9,40.6", "bad-bounds"],
    ["bounds", "-3.9,40.3,-3.5", "bad-bounds"],
    ["bounds", "-3.9,-89,-3.5,40.6", "bad-bounds"],
    ["attribution", "Map tiles", "no-attribution"],
    ["license", "", "no-license"],
  ])("rechaza %s=%j (%s)", (key, value, reason) => {
    expect(parseMapPackMeta({ ...GOOD, [key]: value })).toEqual({ ok: false, reason });
  });

  it("sin la atribución de OpenStreetMap no abre (ODbL)", () => {
    const { attribution: _drop, ...rest } = GOOD;
    expect(parseMapPackMeta(rest)).toEqual({ ok: false, reason: "no-attribution" });
  });

  it("nombrar a OpenStreetMap sin la forma canónica tampoco abre (ODbL)", () => {
    expect(parseMapPackMeta({ ...GOOD, attribution: "Datos de OpenStreetMap" })).toEqual({
      ok: false,
      reason: "no-attribution",
    });
    expect(parseMapPackMeta({ ...GOOD, attribution: "OpenStreetMap contributors" })).toEqual({
      ok: false,
      reason: "no-attribution",
    });
  });

  it("B-15: los documentos piden lo mismo que el código (la forma canónica, no nombrarlo de pasada)", () => {
    for (const doc of ["docs/MAPS.md", "docs/es/MAPS.md"]) {
      const row = readFileSync(doc, "utf8").split("\n").find((l) => l.startsWith("| `attribution` |")) ?? "";
      expect(row).toContain("`© OpenStreetMap contributors`");
      // Lo que el documento da por bueno, el código también.
      expect(parseMapPackMeta({ ...GOOD, attribution: "© OpenStreetMap contributors" }).ok).toBe(true);
    }
  });

  it("un centro fuera del pack se sustituye por el centro de la zona", () => {
    const r = parseMapPackMeta({ ...GOOD, center: "10,50,3" });
    expect(r.ok && r.meta.center).toEqual({ lon: -3.7, lat: 40.45, zoom: 8 });
  });

  it("fecha y número de teselas raros quedan en null", () => {
    const r = parseMapPackMeta({ ...GOOD, osm_data_date: "ayer", tile_count: "-1" });
    expect(r.ok && r.meta.osmDataDate).toBeNull();
    expect(r.ok && r.meta.tileCount).toBeNull();
  });
});

function entry(id: string, mapBounds?: [number, number, number, number], extra: Partial<CatalogModel> = {}): CatalogModel {
  return {
    id,
    kind: "map",
    label: id,
    filename: `${id}.mbtiles`,
    sizeBytes: 1,
    sha256: "0".repeat(64),
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v1/x.mbtiles",
    license: "ODbL-1.0",
    description: "",
    required: false,
    format: "mbtiles-raster",
    mapBounds,
    ...extra,
  } as CatalogModel;
}

describe("packs de mapa del catálogo", () => {
  const madrid = entry("map-madrid", [-3.9, 40.3, -3.5, 40.6]);
  const spain = entry("map-spain", [-9.4, 35.9, 3.4, 43.8]);
  const lima = entry("map-lima", [-77.2, -12.3, -76.8, -11.9]);

  it("solo cuenta las entradas de mapa visibles", () => {
    const llm = { ...entry("x"), kind: "llm" } as CatalogModel;
    const hidden = entry("map-old", [-1, -1, 1, 1], { hidden: true });
    expect(mapPacks([madrid, llm, hidden]).map((m) => m.id)).toEqual(["map-madrid"]);
  });

  it("packCovers mira la zona firmada del catálogo", () => {
    expect(packCovers(madrid, 40.42, -3.7)).toBe(true);
    expect(packCovers(madrid, 41.39, 2.16)).toBe(false);
    expect(packCovers(entry("sin-zona"), 0, 0)).toBe(false);
  });

  it("primero lo que te cubre, y de eso donde quedas más adentro; luego por cercanía", () => {
    expect(rankMapPacks([lima, madrid, spain], { lat: 40.42, lon: -3.7 }).map((m) => m.id)).toEqual([
      "map-spain",
      "map-madrid",
      "map-lima",
    ]);
    expect(rankMapPacks([spain, lima, madrid], null).map((m) => m.id)).toEqual(["map-spain", "map-lima", "map-madrid"]);
  });

  it("entre dos vecinos que se solapan gana el que te deja lejos del borde, aunque sea el más grande", () => {
    // Dos cajas de la lista de Cuba: Pinar del Río (ciudad) está en las dos, a 5 km del borde de la pequeña.
    const guane = entry("map-cuba-guane", [-84.48, 22.02, -83.64, 22.78]);
    const pinar = entry("map-cuba-pinar", [-83.86, 22.08, -82.7, 23.06]);
    const first = (lat: number, lon: number) => rankMapPacks([guane, pinar], { lat, lon })[0]!.id;
    expect(first(22.417, -83.698)).toBe("map-cuba-pinar");
    expect(first(22.4, -83.82)).toBe("map-cuba-guane");
  });

  it("a la misma distancia del borde, el más pequeño", () => {
    const big = entry("map-grande", [-1, -1, 5, 1]);
    const small = entry("map-pequeno", [-1, -1, 1, 1]);
    expect(rankMapPacks([big, small], { lat: 0, lon: 0 })[0]!.id).toBe("map-pequeno");
  });

  it("depthInside mide hasta el borde más cercano, y es 0 fuera", () => {
    const b = { west: -1, south: -1, east: 1, north: 1 };
    expect(depthInside(b, 0.9, 0)).toBeGreaterThan(11_000);
    expect(depthInside(b, 0.9, 0)).toBeLessThan(11_300);
    expect(depthInside(b, 2, 0)).toBe(0);
  });

  it("los mapas salen agrupados por país, en el orden en que llegan", () => {
    const packs = ["map-cuba-moa-sagua-de-tanamo", "map-tucson", "map-cuba-guantanamo-baracoa", "map-san-diego", "map-lima"].map((id) => entry(id));
    expect(groupMapPacks(packs).map((g) => [g.country, g.packs.map((p) => p.id)])).toEqual([
      ["cu", ["map-cuba-moa-sagua-de-tanamo", "map-cuba-guantanamo-baracoa"]],
      ["us", ["map-tucson", "map-san-diego"]],
      ["other", ["map-lima"]],
    ]);
  });

  it("todo mapa del catálogo tiene su país, y el país su nombre en los tres idiomas", () => {
    for (const p of mapPacks()) {
      const country = mapCountry(p.id);
      expect(country, `${p.id}: falta su línea en COUNTRY_BY_ID`).not.toBe("other");
      for (const dict of [en, es, pt]) expect(dict.mapScreen.packs.country[country]).toBeTruthy();
    }
  });

  it("la distancia al borde es 0 dentro", () => {
    expect(distanceToBounds({ west: -1, south: -1, east: 1, north: 1 }, 0, 0)).toBe(0);
    expect(distanceToBounds({ west: -1, south: -1, east: 1, north: 1 }, 0, 2)).toBeGreaterThan(100_000);
  });
});

describe("mapPackBounds: el catálogo pasa la misma vara que el pack (M-3)", () => {
  const asset = (mapBounds: [number, number, number, number]) => entry("zona", mapBounds);
  it("dentro de rango pasa; fuera de rango no", () => {
    expect(mapPackBounds(asset([-3.9, 40.3, -3.5, 40.6]))).not.toBeNull();
    expect(mapPackBounds(asset([-190, 40.3, -3.5, 40.6]))).toBeNull();
    expect(mapPackBounds(asset([-3.9, 40.3, 190, 40.6]))).toBeNull();
    expect(mapPackBounds(asset([-3.9, 40.3, -3.5, 89]))).toBeNull();
    expect(mapPackBounds(asset([-3.9, -89, -3.5, 40.6]))).toBeNull();
  });
});
