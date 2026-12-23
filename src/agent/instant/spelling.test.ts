/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { allowed, typos } from "./spelling";

describe("erratas que comete la gente", () => {
  it.each([
    ["khalo", "kahlo", "dos letras cambiadas de sitio"],
    ["einsten", "einstein", "una que falta"],
    ["volcanoe", "volcano", "una vocal de más"],
    ["messsi", "messi", "una repetida de más"],
    ["juares", "juarez", "suena igual"],
    ["shaquira", "shakira", "suena igual"],
    ["jirafa", "girafa", "suena igual"],
    ["uracan", "huracan", "la h que falta"],
    ["covit", "covid", "suena parecido"],
    ["shakira", "shaquira", "y al revés"],
  ])("%s → %s: %s", (typed, name) => {
    expect(typos(typed, name, 1)).toBe(1);
  });

  it("una que nadie comete no cuenta, aunque sea una sola letra", () => {
    expect(typos("madagastar", "madagascar", 2)).toBe(3);
    expect(typos("corollix", "coromlix", 1)).toBe(2);
    expect(typos("perez", "peron", 2)).toBe(3);
  });

  it("la tecla de al lado, solo si se pide", () => {
    expect(typos("swiff", "swift", 1)).toBe(1);
    expect(typos("pacoca", "pacova", 1, false)).toBe(2);
  });

  it("cuanto más larga la palabra, más se perdona", () => {
    expect(["sal", "mesi", "democrasia"].map(allowed)).toEqual([0, 1, 2]);
    expect(typos("casa", "casa", 0)).toBe(0);
    expect(typos("casa", "caza", 0)).toBe(1);
  });
});
