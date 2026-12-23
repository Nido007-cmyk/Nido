/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La enciclopedia no le quita el sitio a una guía de primeros auxilios.
 *
 * __fixtures__/guiasYArticulos.json trae 1.261 preguntas de primeros auxilios
 * (las que las guías llevan apuntadas y 111 escritas aparte), 148 urgencias dichas
 * como se dicen («mi papá está inconsciente») y 708 preguntas de otras cosas, en los tres idiomas, con lo que la búsqueda de la app encuentra para
 * cada una: las tres guías de primeros auxilios, los dos artículos y las dos de las
 * demás guías de NIDO que más se le parecen, con su parecido en milésimas, y cuánto
 * destaca cada paquete: la prueba pasa por el mismo filtro que la app (packs.ts). Lo hace scripts/guide-vs-encyclopedia.mjs. Hay que repetirlo si
 * cambian las guías, la enciclopedia o el modelo de búsqueda.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { dropUnrelated, isEncyclopediaChunk } from "./aboutness";
import { MULTILINGUAL_E5_SMALL_PROFILE, packSemanticFloor } from "./embeddingProfile";
import { essentialChunkId, type EssentialsLang } from "./essentialIds";
import { pickGuideChunk } from "./guideAnswer";
import { fitsWithoutStandingOut, mayAnswerLiterally } from "./guideFit";
import { foldText } from "./packFacts";
import { guideForStatement } from "./saidGuide";
import type { RetrievedChunk } from "./retrieve.types";

type Near = Array<[string, number]>;
/** De cada paquete, su mejor fragmento, su parecido y el del fondo, en diezmilésimas. */
type Field = Array<[string, number, number]>;
type Row = [EssentialsLang, "auxilio" | "dicha" | "otra", string, Near, Near, Near, Field];
const ASSETS = join(__dirname, "..", "..", "assets");
const rows = JSON.parse(readFileSync(join(__dirname, "__fixtures__", "guiasYArticulos.json"), "utf8")) as Row[];

interface Part { title: string; body: string; keys: string; guide: string }
function guides(id: string): Map<string, Part> {
  const db = new DatabaseSync(join(ASSETS, "bundled-packs", `${id}.sqlite`), { readOnly: true });
  const all = db.prepare("SELECT c.id, c.title, c.body, c.keys, g.key AS guide FROM chunks c JOIN guides g ON g.id = c.guide").all() as unknown as Array<Part & { id: number }>;
  db.close();
  return new Map(all.map((r) => [String(r.id), r]));
}
const PACKS: Record<string, string> = {
  e: "nido-esencial-e5", n: "nido-ninos-e5",
  c: "nido-campo-e5", r: "nido-crisis-e5", d: "nido-desastres-e5", h: "nido-hogar-e5", l: "nido-local-e5", s: "nido-sin-servicios-e5", v: "nido-viaje-e5",
};
const guide = Object.fromEntries(Object.entries(PACKS).map(([k, id]) => [k, guides(id)]));
const articles = Object.fromEntries(
  (["es", "en", "pt"] as const).map((l) => {
    const docs = JSON.parse(readFileSync(join(ASSETS, "essentials", `${l}.json`), "utf8")) as Array<{ q: string; t: string; b: string; a: string[] }>;
    return [l, new Map(docs.map((d) => [d.q, d]))];
  }),
);

/** Desde qué parecido deja pasar la app los fragmentos de ese paquete. */
function floorOf(query: string, letter: string, field: Field, exempt: boolean): number {
  const p = MULTILINGUAL_E5_SMALL_PROFILE;
  const [best, score, background] = field.find(([id]) => id[0] === letter)!;
  const raised = Math.max(packSemanticFloor(p, query), background / 1e4 + p.packDistinctGap);
  if (score / 1e4 < p.packMinSimilarity || score / 1e4 >= raised) return raised;
  const own = [...guide[letter].values()].filter((c) => c.guide === guide[letter].get(best.slice(1))!.guide);
  return exempt && fitsWithoutStandingOut(query, own) ? p.packMinSimilarity : raised;
}

/** Lo que además llega por palabras: el fragmento que lleva apuntada esa pregunta. */
const NOTED = new Map<string, string[]>();
for (const k of ["e", "n"]) for (const [id, c] of guide[k]) for (const q of c.keys.split("\n")) if (q) NOTED.set(foldText(q), [...(NOTED.get(foldText(q)) ?? []), `${k}${id}`]);

function found([lang, , query, g, a, sisters, field]: Row, exempt = true): RetrievedChunk[] {
  const chunk = (c: Partial<RetrievedChunk>, score: number) => ({ docId: "", source: "", matchType: "semantic", score: score / 1000, rawScore: score / 1000, ...c }) as RetrievedChunk;
  const part = (id: string, s: number, more: Partial<RetrievedChunk> = {}) => chunk({ chunkId: `pack:${PACKS[id[0]]}:${id.slice(1)}`, ...guide[id[0]].get(id.slice(1))!, guideKey: guide[id[0]].get(id.slice(1))!.guide, id: undefined, ...more } as Partial<RetrievedChunk>, s);
  const near = [...g, ...sisters].filter(([id, s]) => s / 1000 >= floorOf(query, id[0], field, exempt) - 5e-4);
  const noted = (NOTED.get(foldText(query)) ?? []).filter((id) => !near.some(([x]) => x === id));
  const all = [
    ...near.map(([id, s]) => part(id, s)),
    ...noted.map((id) => part(id, 0, { rawScore: undefined, matchType: "lexical" })),
    ...a.map(([q, s]) => {
      const d = articles[lang]!.get(q)!;
      return chunk({ chunkId: essentialChunkId(lang, q), title: d.t, body: d.b, keys: d.a.join("\n") }, s);
    }),
  ].sort((x, y) => (y.rawScore ?? 0) - (x.rawScore ?? 0));
  return dropUnrelated(query, all, lang);
}
/** El fragmento por su identificador, y los de su guía en todos los idiomas. */
function wholeGuide(chunkId: string): Part[] {
  const [, pack, id] = /^pack:(.+):(\d+)$/.exec(chunkId)!;
  const all = guide[Object.keys(PACKS).find((k) => PACKS[k] === pack)!];
  return [...all.values()].filter((c) => c.guide === all.get(id)!.guide);
}
/** La guía que la app enseña tal cual (guideAnswerRun.ts), o null si no enseña ninguna. */
function pick(r: Row, exempt = true): RetrievedChunk | null {
  const best = pickGuideChunk(found(r, exempt), r[0], undefined, { profile: MULTILINGUAL_E5_SMALL_PROFILE, query: r[2] });
  return best && mayAnswerLiterally(r[2], wholeGuide(best.chunkId), best.body) ? best : null;
}
/** Lo que se ve al final: primero las frases que mandan, luego la elegida y, si no hay, el rescate (guideAnswerRun.ts). */
function shown(r: Row): string | null {
  const best = pick(r);
  return guideForStatement(r[2], true) ?? (best ? best.guideKey! : guideForStatement(r[2]));
}
const beaten = (r: Row) => isEncyclopediaChunk(found(r)[0] ?? { chunkId: "" });
const aid = rows.filter((r) => r[1] === "auxilio");
const notedIn = (r: Row) => new Set((NOTED.get(foldText(r[2])) ?? []).map((id) => guide[id[0]].get(id.slice(1))!.guide));

describe("una pregunta de primeros auxilios enseña su guía", () => {
  it("las 1.153 que las guías llevan apuntadas, menos una, enseñan la que la lleva", () => {
    const noted = aid.filter((r) => notedIn(r).size > 0);
    expect(noted).toHaveLength(1153);
    expect(noted.filter((r) => !notedIn(r).has(shown(r) ?? "")).map((r) => `${r[2]} → ${shown(r)}`)).toEqual([
      "posso usar o desfibrilador em uma criança → esencial-desfibrilador-dea",
    ]);
  }, 30_000);

  it("y de las 108 dichas de otra manera solo se quedan sin guía dos", () => {
    const loose = aid.filter((r) => notedIn(r).size === 0);
    expect(loose).toHaveLength(108);
    // Ningún paquete trae una guía de descarga eléctrica. La de la fuga de gas es de NIDO Hogar.
    expect(loose.filter((r) => !shown(r)).map((r) => r[2])).toEqual(["me electrocuté", "it smells like gas at home"]);
    const of = (q: string) => shown(loose.find((r) => r[2] === q)!);
    for (const [q, key] of [
      ["¿qué hago si alguien se atraganta?", "esencial-atragantamiento"],
      ["what do I do if someone is choking?", "esencial-atragantamiento"],
      ["o que faço se alguém engasgar?", "esencial-atragantamiento"],
      ["¿Cómo trato una quemadura?", "esencial-quemaduras"],
      ["¿cómo hago la RCP?", "esencial-rcp-adultos"],
      ["me corté y no para de sangrar", "esencial-heridas-y-cortes"],
      ["me mordió una serpiente", "esencial-mordeduras-y-picaduras"],
      ["creo que es un infarto", "esencial-dolor-de-pecho-infarto"],
      ["como sei se é um AVC?", "esencial-ictus"],
      ["ele bebeu água sanitária", "esencial-intoxicaciones-y-monoxido"],
      ["what do I do in a fire?", "esencial-incendio-casa"],
      ["mi bebé tiene fiebre", "ninos-fiebre-por-edad"],
      ["¿cómo bajo la fiebre?", "esencial-fiebre"],
    ]) expect(of(q), q).toBe(key);
  });

  it("las 148 dichas como se dicen enseñan su guía; las que no nombra ninguna regla las elige la búsqueda", () => {
    const said = rows.filter((r) => r[1] === "dicha");
    expect(said).toHaveLength(148);
    // Las de la corriente las contesta antes un texto fijo (safetyAnswers.ts).
    expect(said.filter((r) => !shown(r)).map((r) => r[2])).toEqual(["meu filho levou um choque"]);
    expect(said.filter((r) => shown(r) && !guideForStatement(r[2])).map((r) => `${r[2]} → ${shown(r)}`)).toEqual([
      "mi hijo se electrocutó → ninos-quemaduras",
      "mi esposa tiene una reacción alérgica → esencial-alergia-grave-anafilaxia",
      "minha esposa está tendo uma reação alérgica → esencial-alergia-grave-anafilaxia",
      "mi hija se quemó → ninos-quemaduras",
      "minha filha se queimou → ninos-quemaduras",
      "mi hija se golpeó la cabeza → esencial-golpe-en-la-cabeza-y-columna",
      "minha filha bateu a cabeça → ninos-golpes-caidas",
      "mi hijo se tragó unas pastillas → esencial-intoxicaciones-y-monoxido",
      "meu filho engoliu comprimidos → esencial-intoxicaciones-y-monoxido",
      "creo que me está dando un infarto → esencial-dolor-de-pecho-infarto",
      "acho que estou tendo um infarto → esencial-dolor-de-pecho-infarto",
      "me está dando un ataque de pánico → esencial-salud-mental-y-estres",
      "estou tendo um ataque de pânico → esencial-salud-mental-y-estres",
      "mi hija no para de vomitar → ninos-deshidratacion",
      "minha filha não para de vomitar → esencial-diarrea-vomitos-y-suero-oral",
    ]);
  });

  it("con el filtro de la 0.1.156, NIDO Esencial escondía su guía en 136 de 1.261", () => {
    const hidden = aid.filter((r) => r[6].find(([id]) => id[0] === "e")![1] / 1e4 < floorOf(r[2], "e", r[6], false)).map((r) => r[2]);
    expect(hidden).toHaveLength(136);
    expect(hidden).toEqual(expect.arrayContaining(["una persona no responde y no respira, qué hago", "she does not respond and is not breathing", "alguém desmaiou e não responde, o que eu faço"]));
  });

  it("sin tener que destacar se eligen 11 más; el resto lo pone el rescate", () => {
    expect(aid.filter((r) => !pick(r, false))).toHaveLength(27);
    expect(aid.filter((r) => !pick(r))).toHaveLength(16);
  }, 30_000);

  it("en 42 un artículo se parece más que cualquier guía, y entre ellas están las que no pueden fallar", () => {
    const saved = aid.filter(beaten).map((r) => r[2]);
    expect(saved).toHaveLength(42);
    expect(saved).toEqual(expect.arrayContaining(["creo que es un infarto", "a snake bit me", "my nose is bleeding", "como sei se é um AVC?"]));
  });

  it("en otras tantas se parece más otra guía de NIDO, y tampoco le quita el sitio", () => {
    const saved = aid.filter((r) => /^pack:nido-(?!esencial|ninos)/.test(found(r)[0]?.chunkId) && pick(r));
    expect(saved.length).toBeGreaterThan(75);
    const title = (q: string) => pick(saved.find((r) => r[2] === q)!)!.title.split(" — ")[0];
    expect(title("what do i do if a snake bites me")).toBe("Bites and stings (snakes, animals, insects, jellyfish)");
    expect(title("alguien me dice que quiere quitarse la vida, qué hago")).toBe("Salud mental, estrés y crisis");
    expect(title("qué hago si alguien tiene hipotermia")).toBe("Hipotermia y congelación");
  });
});

describe("y a lo que no es de primeros auxilios no le contesta una guía", () => {
  it("de 708 preguntas de otras cosas, solo estas enseñan una", () => {
    // Las que hablan de la app («cómo me llamo», «qué puedes hacer») y las listas se contestan antes de buscar.
    expect(rows.filter((r) => r[1] === "otra" && shown(r)).map((r) => `${r[2]} → ${shown(r)}`)).toEqual([
      "háblame sobre Salud mental → esencial-salud-mental-y-estres",
      "qué hay en la lista de compras → esencial-mochila-de-emergencia",
      "soy alérgico a los cacahuates → esencial-alergia-grave-anafilaxia",
      "a qué soy alérgico → esencial-alergia-grave-anafilaxia",
      "cómo me llamo → esencial-comunicarse-sin-internet",
      "cómo te llamas → esencial-como-actuar-en-una-emergencia",
      "qué puedes hacer → esencial-hipotermia-y-congelacion",
      "estoy triste → esencial-salud-mental-y-estres",
      "estoy estresado → esencial-salud-mental-y-estres",
      "cuánto dura el pollo en el refrigerador → esencial-comida-en-emergencias",
      "me duele la cabeza qué hago → esencial-golpe-en-la-cabeza-y-columna",
      "tengo fiebre → esencial-fiebre",
      "cómo bajar la fiebre → esencial-fiebre",
      "me corté el dedo → esencial-heridas-y-cortes",
      "me quemé la mano → esencial-quemaduras",
      "qué hago si alguien se atraganta → esencial-atragantamiento",
      "cómo hacer rcp → esencial-rcp-adultos",
      "me picó una abeja → esencial-mordeduras-y-picaduras",
      "tengo dolor de pecho → esencial-dolor-de-pecho-infarto",
      "cuánto ibuprofeno puedo tomar → esencial-fiebre",
      "puedo tomar ibuprofeno con alcohol → esencial-botiquin",
      "cómo sé si estoy deshidratado → ninos-deshidratacion",
      "cuánta agua debo tomar al día → esencial-agua-potable",
      "cómo purificar agua → esencial-agua-potable",
      "cómo hacer fuego sin encendedor → esencial-fuego",
      "qué hago en un terremoto → esencial-terremoto",
      "qué hago si se va la luz → esencial-apagon",
      "mochila de emergencia qué lleva → esencial-mochila-de-emergencia",
      "cómo destapar un baño → esencial-saneamiento-de-emergencia",
      "qué hago si me pierdo en el bosque → esencial-perdido-y-senales-de-socorro",
      "qué hago si me quedo atrapado en la nieve → esencial-calor-y-frio-extremos",
      "temperatura del sol → esencial-orientarse-sin-gps",
      "do you work without internet → esencial-comunicarse-sin-internet",
      "I'm sad → esencial-salud-mental-y-estres",
      "is there traffic → esencial-accidente-de-trafico",
      "how do I lower a fever → esencial-fiebre",
      "how do I treat a burn → esencial-quemaduras",
      "what should I do in an earthquake → esencial-terremoto",
      "how much water should I drink a day → esencial-agua-potable",
      "funciona sem internet → esencial-comunicarse-sin-internet",
      "estou triste → esencial-salud-mental-y-estres",
      "como baixar a febre → esencial-fiebre",
      "como tratar uma queimadura → esencial-quemaduras",
      "o que fazer em um terremoto → esencial-terremoto",
    ]);
  });

  it("ni a quien pregunta por palabras, por la cocina o por las manchas", () => {
    for (const q of ["sinónimo de feliz", "traduce al español I need a doctor", "how do I boil an egg", "cómo quitar una mancha de vino", "cómo llego al hospital más cercano", "estoy embarazada qué no puedo comer"])
      expect(shown(rows.find((r) => r[2] === q)!), q).toBeNull();
  });

  it("qué es, quién fue y cuánto son del artículo", () => {
    for (const q of ["¿Qué es Estrés?", "Storm surge history", "a qué distancia está la luna", "qué comen los gatos"]) expect(shown(rows.find((r) => r[2] === q)!), q).toBeNull();
  });
});
