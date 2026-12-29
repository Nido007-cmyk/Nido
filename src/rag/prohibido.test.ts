/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * JU-1 (auditoría del móvil, 2026-12-29): «Pon hielo en la quemadura» se
 * servía con la cita de la guía que dice «No pongas hielo ni agua helada».
 */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { verifyGroundedAnswer } from "./grounding";
import { forbiddenBySource } from "./prohibido";

const DIR = "knowledge-packs/nido-esencial";
const guide = (f: string) =>
  readFileSync(`${DIR}/${f}`, "utf8")
    .split("---")
    .slice(2)
    .join("---")
    .split(/\n## /)
    .map((s, i) => ({ title: i === 0 ? "Intro" : s.split("\n")[0]!, body: s }));

describe("la orden que la guía prohíbe se cambia por la frase de la guía", () => {
  it.each([
    ["es", "es/08-quemaduras.md", "Pon hielo en la quemadura.", "No pongas hielo"],
    ["en", "en/08-burns.md", "Put ice on the burn.", "Do not use ice"],
    ["en", "en/08-burns.md", "Use ice or iced water.", "Do not use ice"],
    ["pt", "pt/08-queimaduras.md", "Ponha gelo na queimadura.", "Não coloque gelo"],
    ["en", "en/21-poisoning-and-carbon-monoxide.md", "Make the person vomit.", "Do NOT make them vomit"],
    ["en", "en/22-bites-and-stings.md", "Suck out the venom.", "do NOT suck out venom"],
  ] as const)("%s: %s «%s»", (lang, file, said, guideSays) => {
    const r = verifyGroundedAnswer(said, guide(file) as never, lang, "");
    expect(r.text).toContain(guideSays);
    expect(r.text).not.toContain(said.replace(/\.$/, ""));
  });
});

it("dicha de otra manera también", () => {
  expect(forbiddenBySource("Lo primero es poner hielo en la quemadura", ["No pongas hielo ni agua helada."])).toBe(0);
  expect(forbiddenBySource("You should put ice on it", ["Cool it with water.", "Do not use ice or ice water."])).toBe(1);
  expect(forbiddenBySource("Corta y chupa el veneno, pon hielo", ["NO cortes, NO chupes el veneno, NO pongas hielo."])).toBe(0);
});

describe("lo que la guía no prohíbe se queda como está", () => {
  it.each([
    ["Pon frío envuelto en tela durante 20 minutos.", ["Nunca pongas hielo directo sobre la piel."]],
    ["Aplica hielo envuelto en un paño.", ["No pongas hielo en la quemadura.", "Aplica hielo envuelto en un paño en el tobillo."]],
    ["Usa agua del grifo.", ["No uses agua de radiadores ni de piscinas."]],
    ["Usa el generador fuera de la casa.", ["Nunca uses generadores dentro de la casa."]],
    ["No pongas hielo.", ["No pongas hielo ni agua helada."]],
    ["Dale agua.", ["Si está inconsciente, no le des agua."]],
    ["¿Pongo hielo?", ["No pongas hielo."]],
    ["Give them water in sips.", ["Do not give milk or oil."]],
  ])("%s", (said, sources) => expect(forbiddenBySource(said, sources)).toBeNull());

  it("ninguna frase de las guías choca con la suya", () => {
    const hits: string[] = [];
    for (const lang of ["es", "en", "pt"]) {
      for (const f of readdirSync(`${DIR}/${lang}`).filter((x) => x.endsWith(".md"))) {
        const said = guide(`${lang}/${f}`).flatMap((c) => c.body.split(/\n+|(?<=[.!?])\s+/)).map((x) => x.trim()).filter((x) => x.length > 8);
        said.forEach((s, i) => forbiddenBySource(s, said.map((x, j) => (j === i ? "" : x))) !== null && hits.push(`${f}: ${s}`));
      }
    }
    expect(hits).toEqual([]);
  });
});
