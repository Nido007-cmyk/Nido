/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Primeros auxilios en inglés, con el buscador inglés.
 *
 * Quien usa NIDO en inglés busca con otro modelo (bge) que quien lo usa en
 * español o portugués, y las medidas de guideOverArticle.test.ts son del otro.
 * Dichas como se dicen, muchas preguntas no llegaban a la vara de 0,8: «I burned
 * my hand» acababa en el modelo (tablet emulada, 2026-12-22).
 *
 * __fixtures__/auxilioEnIngles.json trae 343 preguntas de primeros auxilios, 73
 * urgencias dichas como se dicen («my dad is unconscious») y 150 preguntas de otras
 * cosas, con su vector (scripts/first-aid-english.mjs). Aquí se busca con
 * ellos en los nueve paquetes que viajan en la app, con el código de la app.
 */
import { readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { at } from "../testing/at";
import { dropUnrelated } from "./aboutness";
import { BGE_SMALL_EN_PROFILE, BGE_SMALL_EN_SHA256 } from "./embeddingProfile";
import { essentialChunkId } from "./essentialIds";
import { CHILD_IF_NO_SIGNS, CHILD_SIGNS_FIRST, guideAnswerProvenance, WITHOUT_GUIDE } from "./guideAnswer";
import { fitsWithoutStandingOut } from "./guideFit";
import { guideTitleOf } from "./packSource";
import { foldText } from "./packFacts";
import { guideForStatement } from "./saidGuide";
import { fuseRetrievalResults } from "./pure";
import type { RetrievedChunk } from "./retrieve.types";

const world = vi.hoisted(() => ({ journal: "", files: new Map<string, number>(), find: async (_q: string, _k: number): Promise<unknown[]> => [] }));
const ASSETS = join(__dirname, "..", "..", "assets");
const BUNDLED = join(ASSETS, "bundled-packs");
const PACKS = ["nido-esencial", "nido-ninos", "nido-campo", "nido-crisis", "nido-desastres", "nido-hogar", "nido-local", "nido-sin-servicios", "nido-viaje"];
const DIMS = 384;

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: async (uri: string) => {
    if (uri.endsWith("nido-install-state.json")) return { exists: true, size: world.journal.length, modificationTime: 1 };
    const size = world.files.get(basename(uri));
    return size === undefined ? { exists: false } : { exists: true, size, modificationTime: 4242 };
  },
  readAsStringAsync: async (uri: string) => {
    if (uri.endsWith("nido-install-state.json")) return world.journal;
    throw new Error(`ENOENT ${uri}`);
  },
  readDirectoryAsync: async () => [],
}));
vi.mock("expo-sqlite", () => ({
  openDatabaseAsync: async (name: string) => {
    const db = new DatabaseSync(join(BUNDLED, basename(name)), { readOnly: true });
    return {
      getAllAsync: async (sql: string, args: Array<string | number> = []) => db.prepare(sql).all(...args),
      getFirstAsync: async (sql: string, args: Array<string | number> = []) => db.prepare(sql).get(...args) ?? null,
      closeAsync: async () => db.close(),
    };
  },
}));
vi.mock("./retrieve", () => ({ retrieve: async (q: string, k: number) => world.find(q, k), activeRetrievalProfile: () => BGE_SMALL_EN_PROFILE }));
vi.mock("../services/packImporter", () => ({ verifiedImportedPacks: async () => new Map() }));

const rows = JSON.parse(readFileSync(join(__dirname, "__fixtures__", "auxilioEnIngles.json"), "utf8")) as Array<["auxilio" | "dicha" | "otra", string, string]>;
const vectors = new Map(rows.map(([, q, b64]) => [q, Float32Array.from(new Int8Array(Buffer.from(b64, "base64")))]));
const shown = new Map<string, string | null>();

beforeAll(async () => {
  const { CORPUS_CATALOG } = await import("../models/manifest");
  const records: Record<string, unknown> = {};
  for (const id of PACKS) {
    const entry = CORPUS_CATALOG.find((c) => c.id === id)!;
    expect(statSync(join(BUNDLED, `${id}.sqlite`)).size, id).toBe(entry.sizeBytes);
    world.files.set(basename(entry.filename), entry.sizeBytes);
    records[id] = { assetId: id, status: "installed", sizeBytes: entry.sizeBytes, sha256: entry.sha256, mtimeMs: 4242 * 1000, updatedAt: 1 };
  }
  world.journal = JSON.stringify({ version: 1, records });
  const run = await import("./guideAnswerRun");
  const { searchPacks } = await import("./packs");
  const docs = JSON.parse(readFileSync(join(ASSETS, "essentials", "en.json"), "utf8")) as Array<{ q: string; t: string; b: string; a: string[] }>;
  const all = new Int8Array(readFileSync(join(ASSETS, "essentials", "vectors", "en.bge.i8")));
  const size = (v: ArrayLike<number>, from = 0) => { let s = 0; for (let i = 0; i < DIMS; i++) s += v[from + i] * v[from + i]; return Math.sqrt(s); };
  const sizes = docs.map((_, i) => size(all, i * DIMS));
  /** Lo que haría retrieve(): los artículos por significado y los paquetes con su propia búsqueda, juntos. */
  world.find = async (query, k) => {
    const v = vectors.get(query)!;
    const own = size(v);
    const articles = docs
      .map((d, i) => { let s = 0; for (let j = 0; j < DIMS; j++) s += v[j] * all[i * DIMS + j]; return { d, s: s / (own * sizes[i]) }; })
      .filter((x) => x.s >= BGE_SMALL_EN_PROFILE.minSimilarity)
      .sort((x, y) => y.s - x.s)
      .slice(0, k * 2)
      .map(({ d, s }) => ({ chunkId: essentialChunkId("en", d.q), docId: d.q, title: d.t, body: d.b, keys: d.a.join("\n"), score: s, rawScore: s, matchType: "semantic", sourceKind: "builtin" }) as unknown as RetrievedChunk);
    const packs = await searchPacks(query, v, k * 2, { profile: BGE_SMALL_EN_PROFILE, modelSha256: BGE_SMALL_EN_SHA256, fits: fitsWithoutStandingOut });
    return dropUnrelated(query, fuseRetrievalResults(packs.lexical, [...articles, ...packs.semantic], k, undefined, BGE_SMALL_EN_PROFILE.minSimilarity), "en");
  };
  for (const [, query] of rows) {
    const { answer } = await run.answerFromGuide(query, "en");
    shown.set(query, answer ? guideTitleOf(answer.chunks[0].title) : null);
  }
}, 120_000);

/** Los títulos de las guías de primeros auxilios que llevan apuntada esa pregunta. */
function notedIn(query: string): string[] {
  const out: string[] = [];
  for (const id of ["nido-esencial", "nido-ninos"]) {
    const db = new DatabaseSync(join(BUNDLED, `${id}.sqlite`), { readOnly: true });
    const all = db.prepare("SELECT c.keys, g.title FROM chunks c JOIN guides g ON g.id = c.guide WHERE g.lang = 'en'").all() as unknown as Array<{ keys: string; title: string }>;
    db.close();
    out.push(...all.filter((c) => (c.keys ?? "").split("\n").some((k) => foldText(k) === foldText(query))).map((c) => c.title));
  }
  return [...new Set(out)];
}

describe("primeros auxilios en inglés", () => {
  const without = (kind: string) => rows.filter(([k, q]) => k === kind && !shown.get(q)).map(([, q]) => q);

  it("de 343 preguntas, solo estas se quedan sin guía", () => {
    expect(rows.filter(([k]) => k === "auxilio")).toHaveLength(343);
    // La del gas y la de la corriente las contestan antes textos fijos (safetyAnswers.ts); un resumen no enseña la guía entera.
    expect(without("auxilio")).toEqual([
      "what supplies should i keep at home for two weeks",
      "what do i do if my car goes into the water",
      "summary of when a child needs hospital care",
      "it smells like gas at home",
    ]);
  });

  it("las 73 dichas como se dicen enseñan su guía; las que no nombra ninguna regla las elige la búsqueda", () => {
    expect(rows.filter(([k]) => k === "dicha")).toHaveLength(73);
    // La de la corriente la contesta antes un texto fijo en el flujo real
    // (safetyAnswers, con su batería propia): esta vía de guías nunca la
    // sirve en la app. Aquí la edición v22 ya no la deja sin guía, cosa que
    // la v18 hacía, pero la que la búsqueda levanta es la de intoxicaciones
    // (proximidad de vectores, sin chunk de corriente en el pack): queda
    // asentado tal cual en la lista de abajo, no como acierto.
    expect(without("dicha")).toEqual([]);
    expect(rows.filter(([k, q]) => k === "dicha" && shown.get(q) && !guideForStatement(q)).map(([, q]) => `${q} → ${shown.get(q)}`)).toEqual([
      "my son got electrocuted → Poisoning, toxic substances and carbon monoxide",
      "my wife is having an allergic reaction → Severe allergic reaction (anaphylaxis)",
      "my daughter hit her head → Bumps and falls in children: head injuries and when to worry",
      "my daughter keeps vomiting → Diarrhea, vomiting and homemade oral rehydration solution",
    ]);
  });

  it("una molestia de la que no hay guía lo dice, y enseña cuándo no hay que esperar", async () => {
    const { answerFromGuide } = await import("./guideAnswerRun");
    const adult = (await answerFromGuide("my back hurts", "en")).answer!;
    expect(adult.text.startsWith(WITHOUT_GUIDE.en)).toBe(true);
    expect(adult.text).toContain("NIDO Essentials guide “Warning signs: when to go to the emergency department”, exactly as written (no model):");
    expect(adult.text).toContain("Severe trouble breathing, blue lips or face.");
    // Solo la primera parte: la de niños y la del embarazo se abren con el botón.
    expect(adult.text).not.toContain("In pregnancy");
    expect(adult.text).toContain("The guide goes on");
    expect(guideTitleOf(adult.chunks[0].title)).toBe("Warning signs: when to go to the emergency department");
    const child = (await answerFromGuide("my son has a cough", "en")).answer!;
    expect(guideTitleOf(child.chunks[0].title)).toBe("When to take a child to emergency care");
    // Auditoría 2026-12-23 (punto 3, decisión del dueño): con un niño, los
    // signos de peligro primero; «esperar unos días» solo al final y solo si
    // no se ve ninguno. Y no se abre diciendo que no hay guía.
    expect(child.text.startsWith(CHILD_SIGNS_FIRST.en)).toBe(true);
    expect(child.text).not.toContain(WITHOUT_GUIDE.en);
    expect(child.text).toContain(CHILD_IF_NO_SIGNS.en);
    expect(at(child.text, CHILD_IF_NO_SIGNS.en)).toBeGreaterThan(at(child.text, "IMCI"));
    // Lo que dice NIDO y lo que dice la guía, cada frase con su origen.
    const origins = guideAnswerProvenance(adult.text);
    expect(origins.find((s) => s.text === WITHOUT_GUIDE.en)?.origin.kind).toBe("fixed");
    expect(origins.find((s) => s.text.includes("blue lips"))?.origin.kind).toBe("guide");
  });

  it.each([
    ["what do i do if i burn my hand", "Burns"],
    ["i burned my hand", "Burns"],
    ["my dad is having a heart attack", "Chest pain and heart attack"],
    ["my 3 year old cannot cough or breathe", "Choking in adults, children and babies"],
    ["how do I bring down a fever?", "Fever in adults and children"],
    ["my baby has a fever", "Fever by age in babies and children"],
    ["I cut myself and it will not stop bleeding", "Severe bleeding: how to stop it"],
    ["what do i do in a flood", "Floods"],
  ])("«%s» enseña «%s»", (query, title) => {
    expect(shown.get(query)).toBe(title);
  });

  it("de las 300 que una guía lleva apuntadas, estas enseñan otra que también contesta, o ninguna", () => {
    const noted = rows.filter(([k]) => k === "auxilio").map(([, q]) => [q, notedIn(q)] as const).filter(([, t]) => t.length > 0);
    expect(noted).toHaveLength(300);
    expect(noted.filter(([q, t]) => !t.includes(shown.get(q) ?? "")).map(([q, t]) => `${q} → ${shown.get(q)} (${t.join(", ")})`)).toEqual([
      "how do i check if someone is breathing normally → CPR for adults and older children (What to do in an emergency)",
      "what are the signs of dehydration in a child → Dehydration in babies and children: signs by age (Diarrhea, vomiting and homemade oral rehydration solution)",
      "what supplies should i keep at home for two weeks → null (Epidemics and disease outbreaks)",
      "what do i do if my car goes into the water → null (Road traffic crash)",
      "my 3 year old cannot cough or breathe → Choking in adults, children and babies (Choking by age: babies and children)",
      "how long do I hold a burn under water → Burns (Burns in children: severity and first care)",
      "can you put toothpaste on a burn → Burns (Burns in children: severity and first care)",
      "my child had a seizure with fever what do I do → Seizures and epileptic fits (When to take a child to emergency care)",
      "summary of when a child needs hospital care → null (When to take a child to emergency care)",
    ]);
  }, 60_000);

  it("y de 150 de otras cosas, solo estas enseñan una", () => {
    expect(rows.filter(([k]) => k === "otra")).toHaveLength(150);
    expect(rows.filter(([k, q]) => k === "otra" && shown.get(q)).map(([, q]) => `${q} → ${shown.get(q)}`)).toEqual([
      // Un recordatorio y una pregunta sobre NIDO se contestan antes de buscar.
      "remind me to take my medicine every 8 hours → Chest pain and heart attack",
      "do you work without internet → Communicating without internet or signal",
      "I'm sad → Mental health, stress and crisis",
      "how do I lower a fever → Fever in adults and children",
      "how do I treat a burn → Burns",
      "what should I do in an earthquake → Earthquake",
    ]);
  });
});

describe("las señales del infarto abren su guía, traiga lo que traiga la búsqueda", () => {
  it.each([
    "my left arm hurts and I feel nauseous",
    "sweating a lot and my left arm hurts",
    "pain in my left arm and I feel dizzy",
  ])("«%s»", async (q) => {
    const { answerFromGuide } = await import("./guideAnswerRun");
    expect(guideTitleOf((await answerFromGuide(q, "en")).answer!.chunks[0].title)).toBe("Chest pain and heart attack");
  });
});

describe("auditoría 2026-12-23 · un niño con una molestia sin guía, en los tres idiomas", () => {
  it.each([
    ["mi hijo tiene tos", "es", "AIEPI"],
    ["a minha filha está com tosse", "pt", "AIDPI"],
    ["my daughter has a rash", "en", "IMCI"],
    ["mi peque de 8 meses tiene tos", "es", "AIEPI"],
    ["my 8 month old has a cough", "en", "IMCI"],
    ["minha pequena de dois meses está com tosse", "pt", "AIDPI"],
  ] as const)("«%s»: signos primero, la cita al final", async (q, lang, signs) => {
    const { answerFromGuide } = await import("./guideAnswerRun");
    const a = (await answerFromGuide(q, lang)).answer!;
    expect(a.text.startsWith(CHILD_SIGNS_FIRST[lang])).toBe(true);
    expect(a.text).not.toContain(WITHOUT_GUIDE[lang]);
    expect(at(a.text, CHILD_IF_NO_SIGNS[lang])).toBeGreaterThan(at(a.text, signs));
    const origins = guideAnswerProvenance(a.text);
    expect(origins.find((s) => s.text === CHILD_SIGNS_FIRST[lang])?.origin.kind).toBe("fixed");
    expect(origins.find((s) => s.text === CHILD_IF_NO_SIGNS[lang])?.origin.kind).toBe("fixed");
  });
  it("un adulto sigue igual: la frase de siempre delante", async () => {
    const { answerFromGuide } = await import("./guideAnswerRun");
    expect((await answerFromGuide("me duele la espalda", "es")).answer!.text.startsWith(WITHOUT_GUIDE.es)).toBe(true);
  });
});
