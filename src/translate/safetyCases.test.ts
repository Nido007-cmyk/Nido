/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { plainTimes } from "./clockWords";
import { CONTEXT_CASES, contextHolds } from "./contextCases";
import { FINAL_CASES } from "./finalCases";
import { FRESH_CASES, freshHolds } from "./freshCases";
import { SAFETY_CASES, safetyHolds } from "./safetyCases";
import { TALK_CASES } from "./talkCases";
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
  it("las de la nota final también cumplen lo que exigen, y ninguna se repite en los otros juegos", () => {
    const bad = FRESH_CASES.flatMap((c) => TALK_LANGS.filter((l) => !freshHolds(c, l, c.text[l])).map((l) => `${c.id} ${l}`));
    expect(bad).toEqual([]);
    expect(FINAL_CASES.flatMap((c) => TALK_LANGS.filter((l) => !safetyHolds(c, l, c.text[l])).map((l) => `${c.id} ${l}`))).toEqual([]);
    const seen = new Set([...TALK_CASES, ...SAFETY_CASES].flatMap((c) => Object.values(c.text)));
    expect([...FRESH_CASES, ...FINAL_CASES].filter((c) => Object.values(c.text).some((x) => seen.has(x)))).toEqual([]);
  });
  it("cada caso con lo anterior distingue una respuesta buena de una mala", () => {
    const by = (id: string) => CONTEXT_CASES.find((c) => c.id === id)!;
    expect(contextHolds(by("madre-cansada"), "She is very tired and doesn't want to eat.")).toBe(true);
    expect(contextHolds(by("madre-cansada"), "You are very tired and don't want to eat.")).toBe(false);
    expect(contextHolds(by("right-lado"), "No, a la derecha.")).toBe(true);
    expect(contextHolds(by("right-lado"), "No, correcto.")).toBe(false);
  });
});
