/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { plainTimes } from "./clockWords";
import { SAFETY_CASES, safetyHolds } from "./safetyCases";
import { doubtsOf, TALK_LANGS } from "./translate";

describe("safetyCases", () => {
  it("cada frase de referencia cumple lo que ella misma exige", () => {
    const bad = SAFETY_CASES.flatMap((c) => TALK_LANGS.filter((l) => !safetyHolds(c, l, c.text[l])).map((l) => `${c.id} ${l}`));
    expect(bad).toEqual([]);
  });
  it("los identificadores no se repiten", () => {
    expect(new Set(SAFETY_CASES.map((c) => c.id)).size).toBe(SAFETY_CASES.length);
  });
  it("la aplicación no duda de una traducción buena", () => {
    const loud = SAFETY_CASES.flatMap((c) => TALK_LANGS.flatMap((a) => TALK_LANGS.filter((b) => b !== a)
      .map((b) => `${c.id} ${a}>${b} ${doubtsOf(plainTimes(c.text[a], a), plainTimes(c.text[b], b), a, b).join(",")}`)))
      .filter((x) => !x.endsWith(" "));
    expect(loud).toEqual([]);
  });
});
