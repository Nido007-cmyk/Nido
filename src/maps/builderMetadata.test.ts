/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseMapPackMeta } from "./mapPackMeta";

/**
 * Mapas sin red: la metadata que escribe scripts/build-map-pack.py (la
 * misma que comprueba scripts/check-map-pack-builder.py en CI) la acepta
 * el validador real de la app. Si una de las dos partes cambia de formato,
 * esta prueba o la de Python se ponen en rojo.
 */
describe("metadata del constructor de packs", () => {
  const rows = JSON.parse(
    readFileSync(join(__dirname, "../../scripts/fixtures/map-pack/expected-metadata.json"), "utf8")
  ) as Record<string, string>;

  it("la app la acepta y lee bien zona, zooms, atribución y licencia", () => {
    const res = parseMapPackMeta(rows);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.meta.bounds).toEqual({ west: 0, south: 0, east: 0.02, north: 0.012 });
    expect(res.meta.minZoom).toBe(12);
    expect(res.meta.maxZoom).toBe(17);
    expect(res.meta.tileSize).toBe(512);
    expect(res.meta.attribution).toMatch(/OpenStreetMap/);
    expect(res.meta.license).toMatch(/ODbL/);
    expect(res.meta.osmDataDate).toBe("2026-12-01");
    expect(res.meta.tileCount).toBe(59);
    expect(res.meta.center).toEqual({ lon: 0.01, lat: 0.006, zoom: 14 });
  });

  it("sin la atribución a OpenStreetMap la app no lo abre", () => {
    expect(parseMapPackMeta({ ...rows, attribution: "" })).toEqual({ ok: false, reason: "no-attribution" });
  });
});
