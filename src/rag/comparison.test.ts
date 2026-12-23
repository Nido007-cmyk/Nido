/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type DefineDeps, topicNamed } from "../agent/instant/define";
import { foldName } from "../agent/instant/define";
import { comparedSides, withBothSides } from "./comparison";
import type { RetrievedChunk } from "./retrieve.types";

describe("los dos lados de una comparación", () => {
  it.each([
    ["¿Qué diferencia hay entre un alacrán y una araña?", "alacrán", "araña"],
    ["diferencias entre la gripe y el resfriado", "gripe", "resfriado"],
    ["¿En qué se diferencia el león del tigre?", "león", "tigre"],
    ["compara Brasil con Argentina", "Brasil", "Argentina"],
    ["¿Qué planeta es más grande, Júpiter o Saturno?", "Júpiter", "Saturno"],
    ["¿El Sol es más grande que la Tierra?", "Sol", "Tierra"],
    ["What's the difference between a virus and a bacterium?", "virus", "bacterium"],
    ["Which is bigger, the Sun or the Moon?", "Sun", "Moon"],
    ["Is Mars colder than the Earth?", "Mars", "Earth"],
    ["Qual a diferença entre o vírus e a bactéria?", "vírus", "bactéria"],
    ["Compare o Brasil com a Argentina", "Brasil", "Argentina"],
    ["Qual é maior, o Sol ou a Lua?", "Sol", "Lua"],
    ["Python vs Java", "Python", "Java"],
  ])("%s", (q, a, b) => expect(comparedSides(q)).toEqual([a, b]));

  it("lo que no compara dos cosas sigue como siempre", () => {
    for (const q of ["¿Qué es un volcán?", "¿Quién fue Benito Juárez?", "¿quieres café o té?", "explícame la diferencia", "recuérdame comprar pan y leche", "el que ríe último ríe mejor", "What is a black hole?", "tell me about cats and dogs", "o que é a inflação?"]) expect(comparedSides(q), q).toBeNull();
  });
});

const all = Object.fromEntries((["es", "en", "pt"] as const).map((l) => [l, JSON.parse(readFileSync(new URL(`../../assets/essentials/${l}.json`, import.meta.url), "utf8")) as Array<{ q: string; t: string; b: string; n?: string[] }>]));
const deps = {
  topics: async (words: string[], l: "es" | "en" | "pt") =>
    all[l].map((e) => ({ id: `wiki-${l}-${e.q}`, title: e.t, names: [e.t, ...(e.n ?? [])], body: e.b })).filter((t) => words.every((w) => ` ${foldName(t.names.join(" "))} `.includes(` ${w}`))),
  known: async () => true,
  names: async () => [],
} as unknown as DefineDeps;
const lookup = (l: "es" | "en" | "pt") => (name: string) => topicNamed(name, l, deps);
const chunk = (id: string, sourceKind: "user" | "builtin" = "builtin"): RetrievedChunk => ({ chunkId: id, docId: id, title: id, body: id, score: 0.4, matchType: "lexical", sourceKind });

describe("la enciclopedia de verdad pone los dos", () => {
  it.each([
    ["es", "¿Qué planeta es más grande, Júpiter o Saturno?", ["Júpiter", "Saturno"]],
    ["en", "Which is bigger, the Sun or the Moon?", ["Sun", "Moon"]],
    ["pt", "Compare o Brasil com a Argentina", ["Brasil", "Argentina"]],
  ] as const)("%s · %s", async (l, q, titles) => {
    const out = await withBothSides(q, [1, 2, 3, 4, 5, 6].map((n) => chunk(`x${n}`)), 6, lookup(l));
    expect(out.slice(0, 2).map((c) => c.title.replace(/ \(.*/, ""))).toEqual(titles);
    expect(out).toHaveLength(6);
  });

  it("si falta un lado no se toca nada, y lo de la persona nunca se cae", async () => {
    const had = [chunk("a"), chunk("b")];
    expect(await withBothSides("compara Júpiter con Zorblax", had, 6, lookup("es"))).toBe(had);
    const mine = [1, 2, 3, 4, 5, 6].map((n) => chunk(`mio${n}`, "user"));
    const out = await withBothSides("compara Júpiter con Saturno", mine, 6, lookup("es"));
    expect(out.filter((c) => c.sourceKind === "user")).toHaveLength(6);
  });
});
