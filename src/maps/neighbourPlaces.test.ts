/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import type { CatalogModel } from "../models/manifest";
import { nearestAcross, placesAround, type NeighbourDeps } from "./neighbourPlaces";
import { nearestPlaces, type Place } from "./places";

const map = (id: string, mapBounds: [number, number, number, number]) => ({ id, label: id, kind: "map", mapBounds }) as unknown as CatalogModel;
const h = (name: string, lat: number, lon: number): Place => ({ kind: "hospital", name, lat, lon });
/** La persona está en A, cerca del borde este; B empieza a 10 km y C a más de 100. */
const HERE = { lat: 21.5, lon: -77.1 };
const A = map("a", [-78, 21, -77, 22]);
const B = map("b", [-77.05, 21, -76, 22]);
const C = map("c", [-75.5, 21, -75, 22]);
const PLACES: Record<string, Place[]> = {
  a: [h("Lejano", 21.5, -77.6)],
  b: [h("Vecino", 21.5, -76.95), h("Lejano", 21.5, -77.6001)],
  c: [h("Remoto", 21.5, -75.4)],
};

function deps(installed: string[]): NeighbourDeps & { opened: string[]; closed: string[] } {
  const opened: string[] = [];
  const closed: string[] = [];
  return {
    opened,
    closed,
    packs: [C, B, A],
    installed: async (p) => installed.includes(p.id),
    openPack: async (p) => {
      opened.push(p.id);
      return { places: async () => PLACES[p.id]!, close: async () => void closed.push(p.id) };
    },
  };
}
const opts = { kind: "hospital", limit: 3 };
const inA = (places = PLACES.a!) => nearestPlaces(places, HERE.lat, HERE.lon, opts);

describe("lo más cercano está en el mapa de al lado", () => {
  it("sale primero el del vecino y el mismo hospital no se repite", async () => {
    const d = deps(["a", "b", "c"]);
    expect((await nearestAcross(inA(), "a", HERE, opts, d)).map((p) => p.name)).toEqual(["Vecino", "Lejano"]);
    expect(d.opened).toEqual(["b"]);
    expect(d.closed).toEqual(["b"]);
  });
  it("sin el vecino en el teléfono, queda lo del mapa abierto", async () => {
    expect((await nearestAcross(inA(), "a", HERE, opts, deps(["a"]))).map((p) => p.name)).toEqual(["Lejano"]);
  });
  it("no abre un mapa que empieza más lejos que lo ya encontrado", async () => {
    const d = deps(["a", "b"]);
    const near = inA([h("1", 21.5, -77.101), h("2", 21.5, -77.102), h("3", 21.5, -77.103)]);
    expect(await nearestAcross(near, "a", HERE, opts, d)).toEqual(near);
    expect(d.opened).toEqual([]);
  });
  it("un vecino que no se abre no quita lo encontrado", async () => {
    const d = { ...deps(["a", "b"]), openPack: async () => null };
    expect((await nearestAcross(inA(), "a", HERE, opts, d)).map((p) => p.name)).toEqual(["Lejano"]);
  });
  it("para la pantalla trae los de fuera del mapa abierto, dentro del alcance", async () => {
    const d = deps(["a", "b", "c"]);
    const out = await placesAround("a", HERE, (p) => p.lon <= -77, 100_000, d);
    expect(out.map((p) => p.name)).toEqual(["Vecino"]);
    expect(d.closed).toEqual(["b"]);
  });
});
