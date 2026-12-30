/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Qué guía se enseña y en qué idioma, con el paquete que viaja en la app y no con
 * uno inventado. La misma clave de guía está una vez en cada idioma: hasta la
 * 0.1.156 el botón «Atragantamiento» de la pestaña Emergencia abría la primera
 * fila, que es la inglesa, a quien tenía NIDO en español o en portugués.
 */
import { basename, join } from "node:path";
import { statSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { QUICK_GUIDES } from "../ui/emergency/quickGuides";
import { MULTILINGUAL_E5_SMALL_PROFILE, MULTILINGUAL_E5_SMALL_SHA256 } from "./embeddingProfile";
import { fitsWithoutStandingOut } from "./guideFit";
import { guideTitleOf } from "./packSource";
import type { RetrievedChunk } from "./retrieve.types";

const world = vi.hoisted(() => ({
  journal: "",
  files: new Map<string, number>(),
  /** Lo que devuelve la búsqueda de la app en cada prueba. */
  found: [] as unknown[],
  /** Lo que devuelve el índice de vectores, y con qué piso se le pidió. */
  hits: { ids: [] as number[], scores: [] as number[], gatedCount: 0, gatedMin: null as number | null },
  floors: [] as number[],
}));
const BUNDLED = join(__dirname, "..", "..", "assets", "bundled-packs");
const PACK = join(BUNDLED, "nido-esencial-e5.sqlite");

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
vi.mock("./retrieve", () => ({ retrieve: async () => world.found, activeRetrievalProfile: () => MULTILINGUAL_E5_SMALL_PROFILE }));
vi.mock("../services/packImporter", () => ({ verifiedImportedPacks: async () => new Map() }));
vi.mock("./vectorIndex", () => ({
  releaseAllIndexes: () => {},
  packIndexIfReady: async () => "file:///docs/corpus/x.nvi",
  searchPackIndex: async (_uri: string, _q: Float32Array, floor: number) => {
    world.floors.push(floor);
    return world.hits;
  },
}));

let run: typeof import("./guideAnswerRun");
let packs: typeof import("./packs");
beforeAll(async () => {
  const { CORPUS_CATALOG } = await import("../models/manifest");
  const entry = CORPUS_CATALOG.find((c) => c.id === "nido-esencial-e5")!;
  expect(statSync(PACK).size).toBe(entry.sizeBytes);
  world.files.set(basename(entry.filename), entry.sizeBytes);
  world.journal = JSON.stringify({
    version: 1,
    records: { [entry.id]: { assetId: entry.id, status: "installed", sizeBytes: entry.sizeBytes, sha256: entry.sha256, mtimeMs: 4242 * 1000, updatedAt: 1 } },
  });
  run = await import("./guideAnswerRun");
  packs = await import("./packs");
});
beforeEach(() => {
  world.found = [];
  world.floors = [];
});

function read<T>(sql: string, ...args: string[]): T[] {
  const db = new DatabaseSync(PACK, { readOnly: true });
  const all = db.prepare(sql).all(...args) as T[];
  db.close();
  return all;
}
const titleIn = (lang: string, key: string) => read<{ title: string }>("SELECT title FROM guides WHERE key = ? AND lang = ?", key, lang)[0].title;
/** Un fragmento del paquete como lo entrega la búsqueda. */
function part(title: string, rawScore: number): RetrievedChunk {
  const [r] = read<{ id: number; title: string; body: string; keys: string; guideKey: string }>(
    "SELECT c.id, c.title, c.body, c.keys, g.key AS guideKey FROM chunks c JOIN guides g ON g.id = c.guide WHERE c.title = ? OR g.title = ? ORDER BY c.id LIMIT 1",
    title,
    title,
  );
  return { ...r, chunkId: `pack:nido-esencial-e5:${r.id}`, docId: "", source: "", score: rawScore, rawScore, matchType: "semantic" } as unknown as RetrievedChunk;
}
const shownTitle = (a: { chunks: RetrievedChunk[] } | null) => (a ? guideTitleOf(a.chunks[0].title) : null);

describe("los botones de Emergencia abren la guía en el idioma de la persona", () => {
  it.each(["es", "en", "pt"] as const)("%s", async (lang) => {
    const keys = QUICK_GUIDES.flatMap((g) => g.guideKey ?? []);
    expect(keys.length).toBeGreaterThanOrEqual(4);
    for (const key of keys) {
      const answer = await run.answerFromGuideKey(key, lang);
      expect(shownTitle(answer), key).toBe(titleIn(lang, key));
      expect(answer?.text, key).toContain(titleIn(lang, key));
    }
  });
});

describe("y las preguntas también", () => {
  it("la que solo encuentra la guía inglesa enseña la misma en portugués", async () => {
    world.found = [part("Seizures and epileptic fits — During the seizure", 0.91)];
    const { answer } = await run.answerFromGuide("o que faço se alguém tiver uma convulsão", "pt");
    expect(shownTitle(answer)).toBe(titleIn("pt", "esencial-convulsiones"));
  });

  it("quien se tragó algo o tiene fuego en casa va derecho a su guía, encuentre lo que encuentre la búsqueda", async () => {
    world.found = [part(titleIn("pt", "esencial-agua-potable"), 0.9)];
    expect(shownTitle((await run.answerFromGuide("ele bebeu água sanitária", "pt")).answer)).toBe(titleIn("pt", "esencial-intoxicaciones-y-monoxido"));
    world.found = [part("Making a fire safely — Safety", 0.9)];
    expect(shownTitle((await run.answerFromGuide("what do I do in a fire?", "en")).answer)).toBe(titleIn("en", "esencial-incendio-casa"));
  });

  it("parecerse no basta: la que no nombra lo que se pregunta no se enseña, y queda entre las fuentes", async () => {
    world.found = [part("Quemaduras — Pasos", 0.86)];
    const egg = await run.answerFromGuide("cómo hago un huevo cocido", "es");
    expect(egg.answer).toBeNull();
    expect(egg.retrieved).toEqual(world.found);
    expect(shownTitle((await run.answerFromGuide("cómo trato una quemadura", "es")).answer)).toBe("Quemaduras");
  });
});

// Tablet emulada, 2026-12-22: «qué hago si me quemo la mano», el primer ejemplo
// que la app enseña, abría «Quemaduras en niños».
describe("si nadie nombra a un niño, la guía es la de adultos", () => {
  const kids = (guideKey: string): RetrievedChunk =>
    ({ chunkId: "pack:nido-ninos-e5:1", guideKey, title: `${guideKey} — Cómo medir la gravedad`, body: "La mano del niño sirve de medida.", keys: "", docId: "", source: "", score: 0.87, rawScore: 0.87, matchType: "semantic" }) as unknown as RetrievedChunk;

  it.each([
    ["es", "qué hago si me quemo la mano"],
    ["en", "what do I do if I burn my hand"],
    ["pt", "o que faço se queimar a mão"],
  ] as const)("%s: «%s»", async (lang, query) => {
    world.found = [kids("ninos-quemaduras")];
    expect(shownTitle((await run.answerFromGuide(query, lang)).answer)).toBe(titleIn(lang, "esencial-quemaduras"));
  });

  it("la de adultos tampoco se enseña a quien pregunta otra cosa", async () => {
    // Tableta emulada, 29 dic: «por qué el cielo es azul» se parecía a la de caídas de niños y abría la de golpes en la cabeza.
    world.found = [kids("ninos-golpes-caidas")];
    for (const [lang, q] of [["pt", "explique em duas frases por que o ceu e azul"], ["es", "explica en dos frases por qué el cielo es azul"], ["en", "explain in two sentences why the sky is blue"]] as const) {
      const r = await run.answerFromGuide(q, lang);
      expect(r.answer, q).toBeNull();
      expect(r.retrieved).toEqual([]);
    }
    expect(shownTitle((await run.answerFromGuide("bati a cabeça e estou tonto", "pt")).answer)).toBe(titleIn("pt", "esencial-golpe-en-la-cabeza-y-columna"));
  });

  it("a quien nombra a un niño no se la cambia", async () => {
    world.found = [kids("ninos-quemaduras")];
    for (const q of ["mi hijo se quemó la mano", "un bebé de 8 meses se quemó"]) expect(shownTitle((await run.answerFromGuide(q, "es")).answer), q).not.toBe(titleIn("es", "esencial-quemaduras"));
  });

  it("la edad de un niño cuenta aunque nadie diga «hijo»; lo que lleva un dolor o un embarazo, no", async () => {
    world.found = [kids("ninos-quemaduras")];
    for (const q of ["mi peque de ocho meses se quema con el sol", "qué hago si al de 3 años le arde una quemada"]) expect(shownTitle((await run.answerFromGuide(q, "es")).answer), q).not.toBe(titleIn("es", "esencial-quemaduras"));
    for (const q of ["qué hago con una quemada de hace 3 meses", "estoy embarazada de 8 meses, qué hago si me quemo la mano"]) expect(shownTitle((await run.answerFromGuide(q, "es")).answer), q).toBe(titleIn("es", "esencial-quemaduras"));
  });

  it("cada una lleva a una guía que existe en los tres idiomas", () => {
    for (const key of ["esencial-quemaduras", "esencial-atragantamiento", "esencial-fiebre", "esencial-golpe-en-la-cabeza-y-columna", "esencial-signos-de-alarma"]) {
      for (const lang of ["es", "en", "pt"]) expect(titleIn(lang, key), `${key} ${lang}`).toBeTruthy();
    }
  });
});

it("a un perro enfermo no le llega al modelo un artículo de personas", async () => {
  const cough = { chunkId: "essentials:en:1", title: "Whooping cough", body: "A bacterial disease.", keys: "", docId: "", source: "", score: 0.74, rawScore: 0.74, matchType: "semantic" } as unknown as RetrievedChunk;
  world.found = [cough];
  expect(await run.answerFromGuide("my dog is 3 years old and has a cough", "en")).toEqual({ answer: null, retrieved: [] });
});

describe("la búsqueda dentro del paquete", () => {
  const opts = { profile: MULTILINGUAL_E5_SMALL_PROFILE, modelSha256: MULTILINGUAL_E5_SMALL_SHA256, fits: fitsWithoutStandingOut };
  const search = async (query: string, best: string) => {
    const { chunkId } = part(best, 0);
    // Todo se parece a todo: la mejor queda a menos de 0,03 del resto.
    world.hits = { ids: [Number(chunkId.split(":")[2]), ...Array.from({ length: 50 }, (_, i) => i + 1)], scores: [0.8785, ...Array.from({ length: 50 }, () => 0.8701)], gatedCount: 51, gatedMin: 0.8701 };
    const r = await packs.searchPacks(query, new Float32Array(384).fill(0.05), 12, opts);
    return { floor: world.floors[world.floors.length - 1], best: r.semantic[0] };
  };

  it("una guía que no destaca se queda si la pregunta es de primeros auxilios", async () => {
    const { floor, best } = await search("Qué hago si alguien se atraganta", "Atragantamiento en adultos, niños y bebés");
    expect(floor).toBe(MULTILINGUAL_E5_SMALL_PROFILE.packMinSimilarity);
    expect(best.guideKey).toBe("esencial-atragantamiento");
  });

  it("y si no lo es, sigue haciendo falta que destaque", async () => {
    expect((await search("dónde dejé las llaves del coche", "Atragantamiento en adultos, niños y bebés")).floor).toBeGreaterThan(0.8785);
  });
});
