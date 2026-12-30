/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { caseHolds, TALK_CASES } from "./talkCases";
import { TALK_LANGS } from "./translate";

describe("el juego de frases del traductor", () => {
  it("cada frase bien dicha cumple lo que pide su propio caso, en las tres lenguas", () => {
    const bad = TALK_CASES.flatMap((c) => TALK_LANGS.filter((l) => !caseHolds(c, l, c.text[l])).map((l) => `${c.id} ${l}`));
    expect(bad).toEqual([]);
    expect(new Set(TALK_CASES.map((c) => c.id)).size).toBe(TALK_CASES.length);
  });

  it("caza el error que se vio en la pantalla", () => {
    const c = TALK_CASES.find((x) => x.id === "dueno-te-pagues")!;
    expect(caseHolds(c, "es", "El dueño de la casa quiere que te pagues $1,225.")).toBe(false);
    expect(caseHolds(c, "es", "El dueño de la casa quiere que le pagues $1,225.")).toBe(true);
  });
});
