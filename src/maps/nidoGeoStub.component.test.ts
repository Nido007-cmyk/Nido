/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * B-19 (auditoría del 19 dic): el doble de nido-geo que usa Jest
 * (jest-mocks/nido-geo.js) devolvía «denied» como permiso, un valor que el
 * módulo de verdad no da nunca. Aquí se exige que cada respuesta del doble
 * sea una de las que declara modules/nido-geo/index.ts.
 */
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const geo = require("nido-geo") as Record<string, () => unknown>;
const source = readFileSync(join(__dirname, "../../modules/nido-geo/index.ts"), "utf8");

/** Los valores de un tipo unión de cadenas de index.ts. */
function union(name: string): string[] {
  const m = new RegExp(`export type ${name} = ([^;]+);`).exec(source);
  if (!m) throw new Error(`${name} no está en index.ts`);
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

describe("el doble de nido-geo dice lo que diría el módulo", () => {
  it("permiso, arranque del GPS y de la brújula, con los valores del módulo", () => {
    expect(union("LocationPermission")).toContain(geo.locationPermission());
    expect(union("StartLocationResult")).toContain(geo.startLocation());
    expect(union("StartHeadingResult")).toContain(geo.startHeading());
  });
});
