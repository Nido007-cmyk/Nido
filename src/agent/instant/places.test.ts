/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { allPlaces, findMany, findPlace } from "./places";
import { nodeOffset } from "./testkit";

describe("la tabla de ciudades", () => {
  it("cada huso existe y cada coordenada cae cerca de su hora", () => {
    const at = Date.UTC(2026, 0, 15);
    for (const p of allPlaces()) {
      const off = nodeOffset(p.zone, at);
      expect(off, p.name.es).not.toBeNull();
      expect(Math.abs(p.lat), p.name.es).toBeLessThanOrEqual(90);
      // El sol y el reloj no se separan más de cuatro horas en ningún sitio habitado.
      const solar = (p.lon / 15) * 60;
      const apart = Math.abs(((off! - solar + 720 + 1440) % 1440) - 720);
      expect(apart, `${p.name.es}: ${p.lon}° y ${off} min`).toBeLessThan(4 * 60);
    }
  });
  it("se encuentra en los tres idiomas y sin acentos", () => {
    for (const n of ["Tokio", "tokyo", "Tóquio", "nueva york", "New York", "nyc", "ciudad de méxico", "cdmx", "sao paulo", "londres", "London"]) expect(findPlace(n), n).not.toBeNull();
    expect(findPlace("Nárnia")).toBeNull();
  });
  it("un país con varios husos da varias ciudades", () => {
    expect(findMany("méxico")!.places.length).toBeGreaterThan(1);
    expect(findMany("estados unidos")!.places.length).toBeGreaterThan(3);
  });
});
