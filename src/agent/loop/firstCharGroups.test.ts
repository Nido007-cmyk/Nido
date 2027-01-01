/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La prueba repartida por primera letra (firstCharGroups.ts) dice lo mismo
 * que la unión entera: frase a frase, sobre las plantillas del generador de
 * crisis, pegadas y sin pegar, y sobre trozos al azar de ellas.
 */
import { describe, expect, it } from "vitest";
import { firstChars, firstCharTester } from "./firstCharGroups";
import { CRISIS_SPEECH_PATTERNS } from "./crisisHabla";
import { CRISIS_FORM_NEGATIONS, CRISIS_FORM_PATTERNS } from "./crisisForms";
import plantillas from "./crisisGenerador.plantillas.json";

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const strings = (x: unknown): string[] => (typeof x === "string" ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === "object" ? Object.values(x).flatMap(strings) : []);

describe("la primera letra de un patrón", () => {
  it.each<[string, string[] | null]>([
    ["me (?:voy a|quiero) matar", ["m"]],
    ["(?:ya )?no quiero vivir", ["y", "n"]],
    ["(?:hart[oa]|aburrid[oa]) de vivir", ["h", "a"]],
    ["^(?:y )?para que vivir", ["y", "p"]],
    ["\\bcuant[oa]s? pastillas", ["c"]],
    ["[a-c]x", ["a", "b", "c"]],
    ["(?=\\s*$)x", ["x"]],
    ["(?:a)?", null],
    [".x", null],
    ["\\wx", null],
    ["[^a]x", null],
  ])("«%s»", (src, want) => {
    const got = firstChars(src);
    expect(got === null ? null : [...got].sort()).toEqual(want === null ? null : [...want].sort());
  });
});

describe("la prueba repartida dice lo mismo que la unión", () => {
  const texts = new Set<string>();
  const base = strings(plantillas).map(fold);
  for (const t of base) {
    texts.add(t);
    texts.add(t.replace(/ /g, ""));
  }
  // Trozos y empalmes: lo que viene antes y después de una señal.
  let seed = 7;
  const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648) % n);
  for (let i = 0; i < 6000; i++) {
    const a = base[rnd(base.length)];
    const b = base[rnd(base.length)];
    texts.add(`${a.slice(rnd(a.length))} ${b.slice(0, rnd(b.length + 1))}`);
  }
  const lists: Array<[string, string[], (alts: string) => string]> = [
    ["cara A con fronteras", [...CRISIS_FORM_PATTERNS, ...CRISIS_SPEECH_PATTERNS], (alts) => "\\b(?:" + alts + ")\\b"],
    ["negaciones", CRISIS_FORM_NEGATIONS, (alts) => "\\b(?:" + alts + ")"],
    ["vía pegada", [...CRISIS_FORM_PATTERNS, ...CRISIS_SPEECH_PATTERNS].map((p) => p.replace(/\s+/g, "").replace(/\\b\)/g, ")")), (alts) => alts],
  ];
  it.each(lists)("%s", (_name, patterns, wrap) => {
    const union = new RegExp(wrap(patterns.join("|")));
    const any = firstCharTester(patterns, wrap);
    const wrong = [...texts].filter((t) => any(t) !== union.test(t));
    expect(wrong).toEqual([]);
    expect(texts.size).toBeGreaterThan(6000);
  }, 30_000);
  it("casi ningún patrón queda sin primera letra conocida", () => {
    const unknown = [...CRISIS_FORM_PATTERNS, ...CRISIS_SPEECH_PATTERNS].filter((p) => firstChars(p) === null);
    expect(unknown.length).toBeLessThan(5);
  });
});

describe("la cara A entera: señales, vetos y vía pegada", () => {
  it("las búsquedas por primera letra dan los mismos tramos que las uniones", async () => {
    const { crisisMatchersAgree } = await import("./safetyAnswers");
    const texts = strings(plantillas);
    const mixed = texts.flatMap((t, i) => [t, t.replace(/ /g, ""), `${t} ${texts[(i * 7) % texts.length]}`, `no ${t} pero ${texts[(i * 13) % texts.length]}`]);
    expect(mixed.filter((t) => !crisisMatchersAgree(t))).toEqual([]);
    // Las plantillas suman las frases del 2026-12-23 (amenazas y frases
    // ambiguas): con la máquina cargada pasan de los 5 s de fábrica.
  }, 60_000);
});
