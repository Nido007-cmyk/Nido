/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * El formato de la red lo escribe Python (scripts/build-map-pack.py) y lo
 * lee el teléfono (routing.ts). Esta prueba lee la red que el constructor
 * hizo de la zona sintética (scripts/fixtures/map-pack/expected-graph.json,
 * que check-map-pack-builder.py exige al día) con el decodificador real.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { buildAdjacency, decodeGraph, findRoute, indexEdges, snapToStreet } from "./routing";

const raw = JSON.parse(readFileSync("scripts/fixtures/map-pack/expected-graph.json", "utf8")) as Record<string, string>;
const parts = Object.fromEntries(Object.entries(raw).map(([k, b64]) => [k, new Uint8Array(Buffer.from(b64, "base64"))]));
const g = decodeGraph(parts);
const adj = buildAdjacency(g);
const idx = indexEdges(g);

describe("la red que escribe el constructor", () => {
  it("se lee entera, con sus nombres", () => {
    expect(g.names).toEqual(expect.arrayContaining(["Camino Real", "Paseo Sur", "Calle Única", "Avenida Mayor"]));
    expect(g.eFrom.length).toBe(19);
  });

  it("a pie se va directo por la Calle Única; en coche, al revés de su sentido, no hay ruta", () => {
    const a = snapToStreet(g, idx, 0.0025, 0.0139, "foot")!;
    const b = snapToStreet(g, idx, 0.0025, 0.0121, "foot")!;
    const foot = findRoute(g, adj, a, b, "foot")!;
    expect(foot.meters).toBeGreaterThan(190);
    expect(foot.meters).toBeLessThan(205);
    const ac = snapToStreet(g, idx, 0.0025, 0.0139, "car")!;
    const bc = snapToStreet(g, idx, 0.0025, 0.0121, "car")!;
    expect(findRoute(g, adj, ac, bc, "car")).toBeNull();
  });

  it("en coche no hay ruta a la Calle Única; a pie gira a la derecha en el Paseo Sur", () => {
    const a = snapToStreet(g, idx, 0.0015, 0.0155, "car")!;
    const b = snapToStreet(g, idx, 0.0025, 0.0138, "car")!;
    const r = findRoute(g, adj, a, b, "car");
    // De este a oeste por el Camino Real hasta el Paseo Sur, al norte, y la
    // Calle Única solo va al este: hay que entrar por su extremo oeste... que
    // solo se alcanza por el camino peatonal. Sin ruta en coche.
    expect(r).toBeNull();
    const foot = findRoute(g, adj, snapToStreet(g, idx, 0.0015, 0.0155, "foot")!, snapToStreet(g, idx, 0.0025, 0.0138, "foot")!, "foot")!;
    const turn = foot.steps.find((s) => s.street === "Paseo Sur");
    expect(turn?.kind).toBe("right");
  });
});
