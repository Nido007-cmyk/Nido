/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/// <reference types="node" />
/**
 * Buscar por su nombre cualquier cosa de un mapa, contra las filas que escribe
 * el constructor de verdad (scripts/check-map-pack-builder.py comprueba que
 * expected-named.json es lo que sale de la villa de prueba).
 */
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeAll, describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { NAMED_KINDS, namedScore, searchNamed, type NamedQuery, type NamedRow } from "./named";
import { fold, orderHits } from "./search";
import { at } from "../testing/at";

type Row = [string, string, string, number, number];
const FIX = "scripts/fixtures/map-pack";
const read = <T>(f: string) => JSON.parse(readFileSync(`${FIX}/${f}`, "utf8")) as T;

const db = new DatabaseSync(":memory:");
const run: NamedQuery = async (sql, params) => db.prepare(sql).all(...params) as unknown as NamedRow[];
const add = (rows: Row[]) => {
  const put = db.prepare("INSERT INTO named VALUES (?, ?, ?, ?, ?)");
  for (const r of rows) put.run(...r);
};
const label = (k: string) => (es.mapScreen.poi as Record<string, string>)[k];
const here = { lat: 0.006, lon: 0.008 };
const find = async (q: string, from: { lat: number; lon: number } | null = here) =>
  orderHits(await searchNamed(run, q, label, from), from).map((h) => h.name);

beforeAll(() => {
  db.exec("CREATE TABLE named (kind TEXT, name TEXT, key TEXT, lat REAL, lon REAL)");
  add(read<Row[]>("expected-named.json"));
  add([
    ["park", "Balboa Park", " balboa park | parque balboa", 0.0101, 0.0101],
    ["shop", "Balboa Park Cleaners", " balboa park cleaners", 0.0061, 0.0081],
    ["area", "San Diego", " san diego", 0.011, 0.019],
    ["shop", "San Diego Nails", " san diego nails", 0.006, 0.008],
    ["school", "University of San Diego", " university of san diego | usd", 0.0062, 0.0082],
  ]);
});

describe("lo que tiene nombre en el mapa", () => {
  it("«balboa park» es el parque, no la tintorería de al lado; y en otro orden o con su otro nombre, también", async () => {
    expect((await find("balboa park"))[0]).toBe("Balboa Park");
    expect((await find("Balboa  PARK"))[0]).toBe("Balboa Park");
    expect(await find("park balboa")).toContain("Balboa Park");
    expect((await find("parque balboa"))[0]).toBe("Balboa Park");
    expect((await find("usd"))[0]).toBe("University of San Diego");
  });

  it("una ciudad antes que una tienda que lleva su nombre, aunque esté más cerca", async () => {
    // La universidad lleva «san diego» entero en su nombre y es un sitio al que se va: también delante de la tienda.
    expect((await find("san diego")).slice(0, 3)).toEqual(["San Diego", "University of San Diego", "San Diego Nails"]);
  });

  it("«zoo» es el zoo, no la cafetería que empieza por «zoo» (relevo 0.1.159)", async () => {
    const zoo: Row[] = [
      ["food", "Zoo Brew", " zoo brew", 0.0061, 0.0081],
      ["attraction", "Reid Park Zoo", " reid park zoo", 0.0301, 0.0301],
      ["attraction", "Zoológico Parque Morelos", " zoologico parque morelos | tijuana zoo", 0.0401, 0.0401],
      ["shop", "Zoomies Pet Shop", " zoomies pet shop", 0.0062, 0.0081],
    ];
    add(zoo);
    try {
      // Con la palabra entera en su nombre, o en otro de sus nombres, el sitio va delante aunque esté más lejos.
      expect((await find("zoo")).slice(0, 3)).toEqual(["Reid Park Zoo", "Zoológico Parque Morelos", "Zoo Brew"]);
      // Un nombre exacto sigue mandando, y lo que solo empieza por la palabra no sube.
      const shop = namedScore({ kind: "shop", name: "Zoo", key: " zoo", lat: 0, lon: 0 }, "zoo");
      const landmark = namedScore({ kind: "area", name: "Reid Park Zoo", key: " reid park zoo", lat: 0, lon: 0 }, "zoo");
      expect(shop).toBeGreaterThan(landmark);
      const all = await find("zoo");
      expect(at(all, "Zoo Brew")).toBeLessThan(at(all, "Zoomies Pet Shop"));
    } finally {
      db.prepare(`DELETE FROM named WHERE name IN (${zoo.map(() => "?").join(",")})`).run(...zoo.map((r) => r[1]));
    }
  });

  it("sin acentos, por su nombre antiguo o por el código del aeropuerto", async () => {
    expect((await find("aerodromo nandu"))[0]).toBe("Aeródromo Ñandú");
    expect((await find("ndu"))[0]).toBe("Aeródromo Ñandú");
    expect((await find("palacio viejo"))[0]).toBe("Museo de la Villa");
  });

  it("por lo que es: las más cercanas de esa clase", async () => {
    expect((await find("cruce de frontera"))[0]).toBe("Garita del Este");
    const food = orderHits(await searchNamed(run, "restaurante", label, here), here);
    expect(food.map((h) => h.name)).toEqual(["Tacos El Güero", "Tacos El Güero"]);
    expect(food[0].distanceM!).toBeLessThan(food[1].distanceM!);
    // Con dos letras no se entiende como clase: sería medio mapa.
    expect(await find("re")).not.toContain("Tacos El Güero");
  });

  it("nada que buscar o nada que casar: vacío; y ningún símbolo rompe la consulta", async () => {
    expect(await find("%")).toEqual([]);
    expect(await find("a")).toEqual([]);
    expect(await find("no existe esto")).toEqual([]);
    expect(await find("' OR 1=1 --")).toEqual([]);
    expect(await find("balboa", null)).toContain("Balboa Park");
  });

  it("igual, empieza igual, contiene: en ese orden", () => {
    const row = (name: string): NamedRow => ({ kind: "shop", name, key: ` ${fold(name)}`, lat: 0, lon: 0 });
    const s = ["Balboa", "Balboa Park", "The Balboa", "Rebalboa"].map((n) => namedScore(row(n), "balboa"));
    expect([...s].sort((a, b) => b - a)).toEqual(s);
  });
});

describe("la app y el constructor hablan igual", () => {
  it("pliegan igual: la clave de cada fila empieza por el nombre plegado aquí", () => {
    for (const [text, folded] of read<[string, string][]>("fold.json")) expect(fold(text)).toBe(folded);
    for (const [, name, key] of read<Row[]>("expected-named.json")) expect(key.startsWith(` ${fold(name)}`)).toBe(true);
  });

  it("las mismas clases, y cada una con su palabra en los tres idiomas", () => {
    const rules = /^NAMED = \(([\s\S]*?)^\)/m.exec(readFileSync("scripts/build-map-pack.py", "utf8"))![1];
    const built = [...rules.matchAll(/^ {4}\("(\w+)", /gm)].map((m) => m[1]);
    expect([...NAMED_KINDS].sort()).toEqual(built.sort());
    for (const l of [es, en, pt]) for (const k of NAMED_KINDS) expect((l.mapScreen.poi as Record<string, string>)[k]?.length).toBeGreaterThan(1);
  });
});
