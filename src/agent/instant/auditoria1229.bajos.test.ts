/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Auditoría del móvil, 2026-12-29 (LE-1 y LE-2).
 */
import { describe, expect, it } from "vitest";
import { instantAnswer } from "./index";

import { nodeOffset } from "./testkit";
import type { Lang } from "./text";

const NOW = new Date("2026-12-29T14:30:00Z");
const say = (q: string, l: Lang) => instantAnswer(q, { now: NOW, uiLang: l, region: "MX", zone: "America/Phoenix", offset: nodeOffset, random: () => 0.42 })?.text ?? "";

describe("LE-1 · la cuenta con «+» contesta en el idioma de la app", () => {
  it.each([
    ["200 + 10%", "es", "más el 10% son 220"],
    ["200 + 10%", "pt", "mais 10% são 220"],
    ["200 + 10%", "en", "plus 10% is 220"],
  ] as const)("%s (%s)", (q, l, text) => expect(say(q, l)).toContain(text));
});

describe("LE-2 · la edad de quien pregunta, en segunda persona", () => {
  it("con el año", () => {
    expect(say("cuántos años tengo si nací en 1990", "es")).toBe("Tienes 35 o 36 años: 36 si ya cumpliste este año, 35 si todavía no.");
    expect(say("how old am i if i was born in 1990", "en")).toContain("You're 35 or 36");
    expect(say("quantos anos eu tenho se nasci em 1990", "pt")).toContain("Você tem 35 ou 36");
  });
  it("con la fecha", () => {
    expect(say("cuántos años tengo si nací el 5 de mayo de 1990", "es")).toMatch(/^Tienes 36 años\. El .* cumples 37/);
  });
  it("de otra persona sigue en tercera", () => {
    expect(say("cuántos años tiene alguien nacido en 1990", "es")).toContain("si ya cumplió");
  });
});
