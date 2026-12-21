/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Fase 2 de mapas (2026-12-21): una zona de frontera sale de dos extractos.
 * Unirlos sin quedarse con la última versión de cada objeto para el recorte
 * con «Node ID twice in input». La unión de verdad la prueba
 * `merge-osm-extracts.sh --self-test` dentro del flujo, donde hay osmium.
 */
const yml = readFileSync(".github/workflows/map-pack.yml", "utf8");
const sh = readFileSync("scripts/merge-osm-extracts.sh", "utf8");

describe("el flujo de mapas con dos extractos", () => {
  it("une, se queda con la última versión y comprueba antes de recortar", () => {
    const merge = sh.indexOf("osmium merge");
    const filter = sh.indexOf("osmium time-filter --overwrite");
    expect(merge).toBeGreaterThan(0);
    expect(filter).toBeGreaterThan(merge);
    expect(sh.indexOf("data.multiple_versions")).toBeGreaterThan(filter);
    expect(yml.indexOf("merge-osm-extracts.sh --self-test")).toBeLessThan(yml.indexOf("fetch \"$EXTRACT_URL\""));
    expect(yml.indexOf('merge-osm-extracts.sh "$W/extract.osm.pbf"')).toBeLessThan(yml.indexOf("osmium extract -b"));
  });
  it("el segundo extracto pasa la misma puerta que el primero y es opcional", () => {
    expect(yml.match(/download\\\.geofabrik\\\.de\|planet\\\.openstreetmap\\\.org/g)).toHaveLength(2);
    expect(yml).toMatch(/extract_url_2:[\s\S]{0,160}required: false/);
    expect(yml).not.toContain("EXTRACT_GOT_SHA256");
  });
});
