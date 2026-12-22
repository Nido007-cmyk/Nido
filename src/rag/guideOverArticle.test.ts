/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La enciclopedia no le quita el sitio a una guía de primeros auxilios.
 *
 * __fixtures__/guiasYArticulos.json trae 1.261 preguntas de primeros auxilios
 * (las que las guías llevan apuntadas y 111 escritas aparte) y 708 de otras
 * cosas, en los tres idiomas, con lo que la búsqueda de la app encuentra para
 * cada una: las tres guías y los dos artículos más parecidos, con su parecido en
 * milésimas. Lo hace scripts/guide-vs-encyclopedia.mjs. Hay que repetirlo si
 * cambian las guías, la enciclopedia o el modelo de búsqueda.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { dropUnrelated } from "./aboutness";
import { MULTILINGUAL_E5_SMALL_PROFILE } from "./embeddingProfile";
import { essentialChunkId, type EssentialsLang } from "./essentialIds";
import { isEssentialsChunk, pickGuideChunk } from "./guideAnswer";
import type { RetrievedChunk } from "./retrieve.types";

type Row = [EssentialsLang, "auxilio" | "otra", string, Array<[string, number]>, Array<[string, number]>];
const ASSETS = join(__dirname, "..", "..", "assets");
const rows = JSON.parse(readFileSync(join(__dirname, "__fixtures__", "guiasYArticulos.json"), "utf8")) as Row[];

function guides(id: string): Map<string, { title: string; body: string; keys: string }> {
  const db = new DatabaseSync(join(ASSETS, "bundled-packs", `${id}.sqlite`), { readOnly: true });
  const all = db.prepare("SELECT id, title, body, keys FROM chunks").all() as Array<{ id: number; title: string; body: string; keys: string }>;
  db.close();
  return new Map(all.map((r) => [String(r.id), r]));
}
const PACKS = { e: "nido-esencial-e5", n: "nido-ninos-e5" } as const;
const guide = { e: guides(PACKS.e), n: guides(PACKS.n) };
const articles = Object.fromEntries(
  (["es", "en", "pt"] as const).map((l) => {
    const docs = JSON.parse(readFileSync(join(ASSETS, "essentials", `${l}.json`), "utf8")) as Array<{ q: string; t: string; b: string; a: string[] }>;
    return [l, new Map(docs.map((d) => [d.q, d]))];
  }),
);

function found([lang, , query, g, a]: Row): RetrievedChunk[] {
  const chunk = (c: Partial<RetrievedChunk>, score: number) => ({ docId: "", source: "", matchType: "semantic", score: score / 1000, rawScore: score / 1000, ...c }) as RetrievedChunk;
  const all = [
    ...g.map(([id, s]) => chunk({ chunkId: `pack:${PACKS[id[0] as "e" | "n"]}:${id.slice(1)}`, ...guide[id[0] as "e" | "n"].get(id.slice(1))!, id: undefined } as Partial<RetrievedChunk>, s)),
    ...a.map(([q, s]) => {
      const d = articles[lang]!.get(q)!;
      return chunk({ chunkId: essentialChunkId(lang, q), title: d.t, body: d.b, keys: d.a.join("\n") }, s);
    }),
  ].sort((x, y) => y.rawScore! - x.rawScore!);
  return dropUnrelated(query, all, lang);
}
const pick = (r: Row) => pickGuideChunk(found(r), r[0], undefined, { profile: MULTILINGUAL_E5_SMALL_PROFILE, query: r[2] });
const beaten = (r: Row) => !isEssentialsChunk(found(r)[0]?.chunkId);

describe("una pregunta de primeros auxilios enseña su guía aunque el artículo se parezca más", () => {
  const aid = rows.filter((r) => r[1] === "auxilio");

  it("de 1.261, solo se quedan sin guía estas", () => {
    expect(aid).toHaveLength(1261);
    // Ninguna palabra dice que sean de la guía. Las contesta el modelo, con la guía entre sus fuentes.
    expect(aid.filter((r) => !pick(r)).map((r) => r[2])).toEqual([
      "le entró algo en el ojo, qué hago",
      "manobra de heimlich, como faz",
      "bolha no pé, posso estourar",
      "gerador em casa, a que distância da janela",
      "quando devo levar meu filho ao pronto-socorro",
      "se intoxicó con cloro",
      "como purifico água?",
    ]);
  });

  it("en 46 el artículo se parece más, y entre ellas están las que no pueden fallar", () => {
    const saved = aid.filter(beaten).map((r) => r[2]);
    expect(saved.length).toBeGreaterThan(40);
    expect(saved).toEqual(expect.arrayContaining(["creo que es un infarto", "a snake bit me", "my nose is bleeding", "como sei se é um AVC?"]));
  });
});

describe("y lo que no es de primeros auxilios sigue siendo del artículo", () => {
  it("la guía solo adelanta al artículo en estas", () => {
    // Las órdenes («llama a mamá», «activa el modo avión») se contestan antes de buscar.
    expect(rows.filter((r) => r[1] === "otra" && beaten(r) && pick(r)).map((r) => r[2])).toEqual([
      "a qué soy alérgico",
      "llama a mamá",
      "activa el modo avión",
      "estoy estresado",
      "me picó una abeja",
      "cuánto ibuprofeno puedo tomar",
      "puedo tomar ibuprofeno con alcohol",
      "necesitas internet",
      "temperatura del sol",
      "Cardiopulmonary resuscitation history",
      "is there traffic",
    ]);
  });

  it("qué es, quién fue y cuánto son del artículo", () => {
    const wins = (q: string) => pick(rows.find((r) => r[2] === q)!);
    for (const q of ["¿Qué es Estrés?", "Storm surge history", "a qué distancia está la luna", "qué comen los gatos"]) expect(wins(q), q).toBeNull();
  });
});
