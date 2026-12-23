/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fold, matchScore, orderHits, searchMap, searchScored, streetIndex } from "./search";
import { decodeGraph } from "./routing";
import type { Place } from "./places";

describe("búsqueda en el mapa sin red", () => {
  it("sin acentos ni mayúsculas", () => {
    expect(fold("Calle Única · Peñasco")).toBe("calle unica penasco");
    expect(matchScore("Banner University Medical Center", "banner")).toBe(3);
    expect(matchScore("Banner University Medical Center", "medic")).toBe(2);
    expect(matchScore("Banner University Medical Center", "versit")).toBe(1);
    expect(matchScore("Banner", "x")).toBe(0);
  });

  const places = [
    { kind: "hospital", name: "Banner University", lat: 32.24, lon: -110.946 },
    { kind: "hospital", name: "Tucson Medical Center", lat: 32.25, lon: -110.88 },
    { kind: "drinking_water", name: "", lat: 32.22, lon: -110.97 },
  ];
  const label = (k: string) => ({ hospital: "Hospital", drinking_water: "Agua potable" })[k] ?? k;

  it("por nombre, por clase y por calle, el más cercano primero", () => {
    const from = { lat: 32.22, lon: -110.97 };
    expect(searchMap("hosp", places, [], label, from).map((h) => h.name)).toEqual(["Banner University", "Tucson Medical Center"]);
    expect(searchMap("agua", places, [], label, from)[0].kind).toBe("drinking_water");
    const streets = [{ name: "East Speedway Boulevard", lat: 32.236, lon: -110.93 }];
    const hits = searchMap("speedway", places, streets, label, from);
    expect(hits[0]).toMatchObject({ source: "street", name: "East Speedway Boulevard" });
    expect(hits[0].distanceM).toBeGreaterThan(3000);
  });

  it("una letra no busca", () => {
    expect(searchMap("b", places, [], label, null)).toEqual([]);
  });

  it("M-111: las marcas combinantes no latinas no parten la palabra", () => {
    // Devanagari con virama y vocales: hoy el pliegue las volvía
    // espacios y la palabra quedaba partida en dos.
    const hindi = "दिल्ली";
    expect(fold(hindi)).not.toContain(" ");
    expect(matchScore(hindi, fold(hindi))).toBe(3);
    // Árabe con vocales cortas (harakat): casa con su consulta sin marcas.
    const arabic = "مَدْرَسَة";
    expect(fold(arabic)).not.toContain(" ");
    expect(fold(arabic)).toBe(fold("مدرسة"));
    expect(matchScore(arabic, "مدرسة")).toBe(3);
  });

  it("M-102: el corpus se pliega una vez por identidad de array; el fijo solo reordena", () => {
    let nameReads = 0;
    const corpus: Place[] = Array.from({ length: 200 }, (_, i) => {
      const p = { kind: "hospital", lat: 32.22, lon: -110.97 } as Place;
      Object.defineProperty(p, "name", {
        get: () => {
          nameReads++;
          return `Clínica ${i}`;
        },
      });
      return p;
    });
    expect(searchScored("zzz sin resultados", corpus, [], label)).toEqual([]);
    expect(nameReads).toBe(200);
    // Segunda búsqueda sobre el MISMO array: ni un nombre se vuelve a leer.
    searchScored("otra cosa distinta", corpus, [], label);
    expect(nameReads).toBe(200);
    // Puntuar una vez y ordenar con dos fijos distintos: el corpus no se toca.
    const scored = searchScored("clinica", corpus, [], label);
    const a = orderHits(scored, { lat: 32.22, lon: -110.97 });
    const b = orderHits(scored, { lat: 32.3, lon: -110.9 });
    expect(nameReads).toBe(200);
    expect(a).toHaveLength(8);
    expect(b).toHaveLength(8);
    // Un array nuevo (otra identidad) sí se pliega: es otro pack.
    searchScored("clinica", [...corpus], [], label);
    expect(nameReads).toBe(400);
  });

  it("M-111: la ß se pliega a ss", () => {
    expect(fold("straße")).toBe("strasse");
    expect(matchScore("Große Straße", "strasse")).toBe(2);
  });

  it("las calles de la red del constructor", () => {
    const raw = JSON.parse(readFileSync("scripts/fixtures/map-pack/expected-graph.json", "utf8")) as Record<string, string>;
    const g = decodeGraph(Object.fromEntries(Object.entries(raw).map(([k, b]) => [k, new Uint8Array(Buffer.from(b, "base64"))])));
    const streets = streetIndex(g);
    expect(streets.map((s) => s.name).sort()).toEqual([...g.names].sort());
    const camino = streets.find((s) => s.name === "Camino Real")!;
    expect(camino.lat).toBeCloseTo(0.0015, 4);
  });
});
