/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * memoryStore.negation.test.ts — 0.1.128 (auditoría profunda M-4): la negación en el dedup.
 *
 * Con la ruta REAL de base de datos (driver falso sobre node:sqlite), la
 * tabla de pares gobierna: ninguna fusión deja una negación que el usuario
 * acaba de desmentir (ni una negación desnuda en lugar de su afirmación), y
 * dos filas que se contradicen no conviven: gana lo último dicho, en la
 * misma fila. Los compatibles de distinta polaridad conviven sin fusión.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

(globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;

const fx = vi.hoisted(() => ({ DOC: "file:///docs/" }));

vi.mock("expo-sqlite", () => ({
  deleteDatabaseAsync: async () => {},
}));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: fx.DOC,
  getInfoAsync: async () => ({ exists: false }),
  moveAsync: async () => {
    throw new Error("move no usado en estos tests");
  },
  deleteAsync: async () => {},
}));

vi.mock("../../privacy/keyManager", async () => {
  const { fakeKeyManagerModule } = await import("../../security/secureDbTestHarness");
  return fakeKeyManagerModule();
});

// Código REAL bajo prueba.
import { setSecureDbTestDriver } from "../../security/secureDatabase";
import { makeNodeSqliteHandle } from "../../security/secureDbTestHarness";
import { getMemoryDb, clearMemoryDb, saveFact, getFacts, negationContradiction, polarityDiffers, mergeFactContent, containsWithWordBoundary, dropContradictedFacts, getOwnerFacts } from "./memoryStore";

let tmpDirs: string[] = [];


/** Base fresca por test: el migrate real crea el schema. */
function useFreshDb(): void {
  const dir = mkdtempSync(join(tmpdir(), "nido-neg-memory-"));
  tmpDirs.push(dir);
  const dbPath = join(dir, "nido_memory.db");
  setSecureDbTestDriver({
    dbDir: () => `${fx.DOC}SQLite/`,
    openDb: async (path: string) => {
      if (!path.includes("nido_memory.db")) throw new Error(`DB inesperada: ${path}`);
      return makeNodeSqliteHandle(dbPath);
    },
    exists: async (path: string) =>
      path.includes("nido_memory.db") ? existsSync(dbPath) : false,
    remove: async () => {},
    rename: async () => {
      throw new Error("rename no usado en estos tests");
    },
    writeFile: async () => {
      throw new Error("writeFile no usado en estos tests");
    },
  });
}

beforeEach(async () => {
  tmpDirs = [];
  setSecureDbTestDriver({
    dbDir: () => `${fx.DOC}SQLite/`,
    openDb: async () => {
      throw new Error("openDb no usado en beforeEach");
    },
    exists: async () => false,
    remove: async () => {},
    rename: async () => {},
    writeFile: async () => {},
  });
  await clearMemoryDb();
  useFreshDb();
  await clearMemoryDb();
  // Fuerza el migrate real sobre la base fresca.
  await getMemoryDb();
});

afterEach(() => {
  setSecureDbTestDriver(null);
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
  tmpDirs = [];
});

/** [guardado, entrante, desenlace]: «replace» = misma fila con lo entrante; «coexist» = dos filas. */
const TABLE: Array<[string, string, "replace" | "coexist"]> = [
  // Medidos por la auditoría (0,83–0,88 y el par con detalle a 0,56).
  ["mi perro se llama Toby", "mi perro no se llama Toby", "replace"],
  ["mi perro no se llama Toby", "mi perro se llama Toby", "replace"],
  ["mi perro se llama Toby y es café", "mi perro no se llama Toby", "replace"],
  ["mi perro no se llama Toby", "mi perro se llama Toby y es café", "replace"],
  // La negación al frente que se tragaba la afirmación por contención.
  ["no tomo café", "tomo café", "replace"],
  ["tomo café", "no tomo café", "replace"],
  // La negación en medio, a 0,60–0,80 (los tres idiomas).
  ["yo vivo en Tucson", "yo ya no vivo en Tucson", "replace"],
  ["I like coffee", "I don't like coffee", "replace"],
  ["I never drink tea", "I drink tea every morning", "replace"],
  ["eu moro em Lisboa", "eu não moro em Lisboa", "replace"],
  ["mi hija no come gluten", "mi hija come gluten los domingos", "replace"],
  // Compatibles o distintos: conviven, sin fusión.
  ["no me gusta el café frío", "me gusta el café", "coexist"],
  ["no tomo café", "no tomo té", "coexist"],
  ["mi perro se llama Toby", "mi gato no se llama Toby", "coexist"],
  ["vivo en Madrid", "no vivo en Barcelona", "coexist"],
];

describe("M-4 — tabla de pares de negación (saveFact con la base real)", () => {
  it.each(TABLE)("«%s» + «%s» → %s", async (stored, incoming, outcome) => {
    const a = await saveFact({ content: stored, source: "user" });
    const b = await saveFact({ content: incoming, source: "user" });
    const rows = await getFacts(50);
    if (outcome === "replace") {
      expect(b.id).toBe(a.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].content).toBe(incoming);
    } else {
      expect(b.id).not.toBe(a.id);
      expect(rows.map((r) => r.content).sort()).toEqual([stored, incoming].sort());
    }
  });

  it("un peer nunca desmiente al dueño (la acotación por fuente sigue)", async () => {
    await saveFact({ content: "mi perro se llama Toby", source: "user" });
    await saveFact({ content: "mi perro no se llama Toby", source: "peer" as never });
    const rows = await getFacts(50);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.source === "user")?.content).toBe("mi perro se llama Toby");
  });
});

describe("M-4 — las piezas puras", () => {
  it("negationContradiction: al frente, en medio, contracciones, sin acentos; nunca entre dos negados", () => {
    expect(negationContradiction("no tomo café", "tomo café")).toBe(true);
    expect(negationContradiction("yo ya no vivo en Tucson", "yo vivo en Tucson")).toBe(true);
    expect(negationContradiction("I don't like coffee", "I like coffee")).toBe(true);
    expect(negationContradiction("eu não moro em Lisboa", "eu moro em Lisboa")).toBe(true);
    expect(negationContradiction("no tomo café", "no tomo té")).toBe(false);
    expect(negationContradiction("tomo café", "tomo café")).toBe(false);
    // El detalle solo vale en el lado afirmado.
    expect(negationContradiction("no me gusta el café frío", "me gusta el café")).toBe(false);
  });

  it("mergeFactContent: con distinta polaridad manda lo último; contención con frontera de palabra", () => {
    expect(mergeFactContent("tomo café", "no tomo café")).toBe("tomo café");
    expect(polarityDiffers("tomo café", "no tomo café")).toBe(true);
    expect(containsWithWordBoundary("como carnet", "como carne")).toBe(false);
    expect(mergeFactContent("mi perro se llama Toby", "mi perro se llama Toby y es café")).toBe("mi perro se llama Toby y es café");
  });
});

describe("M-4 — las filas contradictorias heredadas no entran juntas al contexto", () => {
  it("dropContradictedFacts: gana la más reciente de la misma fuente; lo demás queda", () => {
    const f = (id: string, content: string, source = "user") =>
      ({ id, content, source, category: "general", confidence: 1, createdAt: "", updatedAt: "" }) as never;
    const out = dropContradictedFacts([
      f("3", "mi perro no se llama Toby"),
      f("2", "vivo en Madrid"),
      f("1", "mi perro se llama Toby y es café"),
    ]);
    expect(out.map((x: { id: string }) => x.id)).toEqual(["3", "2"]);
  });

  it("getOwnerFacts aplica el dirimen sobre lo guardado", async () => {
    const db = await getMemoryDb();
    // Dos filas que una versión anterior dejó conviviendo.
    await db.runAsync(
      "INSERT INTO facts (id, content, category, confidence, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?);",
      ["old", "yo vivo en Tucson", "general", 1, "user", "2026-01-01T00:00:00Z", "2026-01-01T00:00:00Z"],
    );
    await db.runAsync(
      "INSERT INTO facts (id, content, category, confidence, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?);",
      ["new", "yo ya no vivo en Tucson", "general", 1, "user", "2026-02-01T00:00:00Z", "2026-02-01T00:00:00Z"],
    );
    const owner = await getOwnerFacts(50);
    expect(owner.map((x) => x.id)).toEqual(["new"]);
  });
});

// ---------------------------------------------------------------------------
// LOTE DE LA CASA (2026-11-29) — L-6, L-12 y L-30 sobre la misma batería.
//
// Acto 0 del lote, medido contra el árbol publicado 0.1.128: la cura M-4
// del PR #426 ya traía la frontera de palabra, el dirimen por negación y
// la reducción medial, así que los casos firmados de L-6 y la tabla de
// L-12 nacen verdes como guardas (la batería viva no los traía por la vía
// de saveFact o con su letra exacta). L-30 nace en rojo: es el defecto.

describe("L-6 (lote) — los casos de la cura 13 que la batería no traía por saveFact", () => {
  it("caso 2 con su letra exacta: «ya no vivo en Tucson» guardado, «vivo en Tucson» entrante → queda el entrante", async () => {
    const a = await saveFact({ content: "ya no vivo en Tucson", source: "user" });
    const b = await saveFact({ content: "vivo en Tucson", source: "user" });
    const rows = await getFacts(50);
    expect(b.id).toBe(a.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].content).toBe("vivo en Tucson");
  });

  it("caso 4 por la vía real: «uso el carnet de conducir» guardado, «carne» entrante → nace su propia fila", async () => {
    await saveFact({ content: "uso el carnet de conducir", source: "user" });
    await saveFact({ content: "carne", source: "user" });
    const rows = await getFacts(50);
    expect(rows.map((r) => r.content).sort()).toEqual(["carne", "uso el carnet de conducir"].sort());
  });
});

/** La tabla de 28 pares de la ronda 16 de PC (§2.1 de su prep), con el desenlace que el móvil mide. */
const TABLA28: Array<[string, string, "dirime" | "coexist"]> = [
  ["yo ya no vivo en Tucson", "yo vivo en Tucson", "dirime"], // PC-01
  ["mi perro ya no se llama Toby", "mi perro se llama Toby", "dirime"], // PC-03
  ["mi perro se llama Toby", "mi perro ya no se llama Toby", "dirime"], // PC-04
  ["I live in Tucson", "I no longer live in Tucson", "dirime"], // PC-05
  ["I no longer live in Tucson", "I live in Tucson", "dirime"], // PC-06
  ["I don't live in Tucson", "I live in Tucson", "dirime"], // PC-07
  ["I live in Tucson", "I don't live in Tucson", "dirime"], // PC-08
  ["I do not live in Tucson", "I live in Tucson", "dirime"], // PC-09
  ["eu já não moro em Tucson", "eu moro em Tucson", "dirime"], // PC-10
  ["eu moro em Tucson", "eu já não moro em Tucson", "dirime"], // PC-11
  ["todavía no vivo en Tucson", "vivo en Tucson", "dirime"], // PC-13
  ["yo nunca tomo café", "yo tomo café", "dirime"], // PC-14
  ["mi coche no es rojo", "mi coche es rojo", "dirime"], // PC-15
  ["yo ya no vivo en Tucson", "vivo en Tucson", "dirime"], // PC-16
  ["mi hermano ya no vive en Tucson", "mi hermano vive en Tucson", "dirime"], // PC-17
  ["mi perro se llama Toby", "mi gato ya no se llama Toby", "coexist"], // PC-22
  ["no me gusta el café", "me gusta el té", "coexist"], // PC-23
  ["yo ya no vivo en Tucson", "yo ya no fumo", "coexist"], // PC-24
  ["I live in Tucson", "eu já não moro em Tucson", "coexist"], // PC-27 (residuo declarado)
  ["yo ya no vivo en Tucson", "vivo en Phoenix", "coexist"], // PC-28
  // Esquinas de detalle con doctrina propia del móvil (M-4, auditada el
  // 2026-11-28): el detalle en el lado NEGADO no es contradicción, es un
  // hecho compatible que convive; PC dirime estos dos pares y el móvil
  // no, a propósito (dirimir el PC-20 borraría «me gusta el café»).
  ["me gusta el café", "no me gusta el café con leche", "coexist"], // PC-20
  ["vivo en Tucson y no fumo", "vivo en Tucson", "coexist"], // PC-25
];

describe("L-12 (lote) — la clase medial, tabla de 28 pares de la ronda 16", () => {
  it.each(TABLA28)("«%s» + «%s» → %s", async (stored, incoming, outcome) => {
    const a = await saveFact({ content: stored, source: "user" });
    const b = await saveFact({ content: incoming, source: "user" });
    const rows = await getFacts(50);
    if (outcome === "dirime") {
      expect(b.id).toBe(a.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].content).toBe(incoming);
    } else {
      expect(b.id).not.toBe(a.id);
      expect(rows.map((r) => r.content).sort()).toEqual([stored, incoming].sort());
    }
  });

  it("PC-26 queda fuera de la clase de negación: lo dirime la pasada de atributo como corrección", async () => {
    // «vivo en el norte» → «vivo en el sur»: sin marcador en ninguna de
    // las dos casas; en el móvil la pasada de atributo (N-02) trata el
    // marco «vivo en …» como clave de valor único y gana lo nuevo.
    const a = await saveFact({ content: "vivo en el norte", source: "user" });
    const b = await saveFact({ content: "vivo en el sur", source: "user" });
    const rows = await getFacts(50);
    expect(b.id).toBe(a.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].content).toBe("vivo en el sur");
  });
});

describe("L-30 (lote) — la énclise portuguesa («chama-se») ante el dirimen de M-4", () => {
  it("negationContradiction: la forma con guion y la brasileña dan lo mismo", () => {
    expect(negationContradiction("o meu cão não se chama Toby", "o meu cão chama-se Toby")).toBe(true);
    expect(negationContradiction("o meu cão não se chama Toby", "o meu cão se chama Toby")).toBe(true);
    expect(negationContradiction("a minha cadela não se chama Luna", "a minha cadela chama-se Luna")).toBe(true);
    expect(negationContradiction("ele não se chama Bruno", "ele chama-se Bruno")).toBe(true);
  });

  it.each([
    ["o meu cão chama-se Toby", "o meu cão não se chama Toby"],
    ["o meu cão não se chama Toby", "o meu cão chama-se Toby"],
    ["a minha cadela chama-se Luna", "a minha cadela não se chama Luna"],
    ["ele chama-se Bruno", "ele não se chama Bruno"],
  ])("saveFact: «%s» + «%s» → una fila con lo entrante", async (stored, incoming) => {
    const a = await saveFact({ content: stored, source: "user" });
    const b = await saveFact({ content: incoming, source: "user" });
    const rows = await getFacts(50);
    expect(b.id).toBe(a.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].content).toBe(incoming);
  });

  it("la caída en el contexto: las dos filas heredadas no entran juntas", async () => {
    const db = await getMemoryDb();
    await db.runAsync(
      "INSERT INTO facts (id, content, category, confidence, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?);",
      ["old", "o meu cão chama-se Toby", "general", 1, "user", "2026-01-01T00:00:00Z", "2026-01-01T00:00:00Z"],
    );
    await db.runAsync(
      "INSERT INTO facts (id, content, category, confidence, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?);",
      ["new", "o meu cão não se chama Toby", "general", 1, "user", "2026-02-01T00:00:00Z", "2026-02-01T00:00:00Z"],
    );
    const owner = await getOwnerFacts(50);
    expect(owner.map((x) => x.id)).toEqual(["new"]);
  });
});

// ---------------------------------------------------------------------------
// LOTE DE LA CASA 0.1.130 — H-6 (auditoría de Claude sobre la 0.1.129,
// hallazgo 6): la cura M-4 de la 0.1.128 estaba incompleta. Medido por
// la auditoría guardando de verdad en la base, y reproducido por la
// casa con la misma sonda antes de curar: en los pares de abajo las
// dos filas contradictorias convivían y entraban juntas al contexto.
// Tres clases de escape en restMatches: (A) detalle EN MEDIO del
// núcleo afirmado, (B) corrección con valor de reemplazo que repite
// el marco, (C) sustitución por «nada» en el mismo marco. Las guardas
// de coexistencia de la tabla vieja y de TABLA28 quedan intactas.

const TABLA_H6: Array<[string, string, "replace" | "coexist"]> = [
  // Los cuatro pares de la auditoría.
  ["mi perro se llama Toby", "mi perro no se llama Toby, se llama Max", "replace"],
  ["vivo en Madrid", "ya no vivo en Madrid, vivo en Lima", "replace"],
  ["no soy alérgico a nada", "soy alérgico a la penicilina", "replace"],
  ["tengo dos hijos", "no tengo hijos", "replace"],
  // La misma clase (B) en el orden contrario y en portugués.
  ["mi perro no se llama Toby, se llama Max", "mi perro se llama Toby", "replace"],
  ["moro em Lisboa", "já não moro em Lisboa, moro no Porto", "replace"],
  // La clase (A): el detalle en medio del núcleo.
  ["tengo un perro", "no tengo perro", "replace"],
  ["tenho um cachorro", "não tenho cachorro", "replace"],
  // La clase (B) con el predicado repetido tras el reemplazo.
  ["mi coche es rojo", "mi coche ya no es rojo, es azul", "replace"],
  // Guarda de la clase: la corrección inglesa que ya dirimía.
  ["I have a dog", "I don't have a dog", "replace"],
  // Coexistencia: la cantidad distinta no es la negación del hecho,
  // el detalle en el lado negado sigue sin ser par, y «ni Rex» añade
  // un nombre sin repetir el marco como corrección.
  ["tengo dos hijos", "no tengo tres hijos", "coexist"],
  ["mi perro se llama Toby", "mi perro no se llama Toby ni Rex", "coexist"],
];

// ---------------------------------------------------------------------------
// LOTE DE LA CASA 0.1.131 — H-6 RESTO (re-auditoría de Claude sobre la
// 0.1.130, hallazgo 6 a medias): la mayoría de los pares ya se resolvían,
// pero tres seguían conviviendo, medidos por la auditoría guardando de
// verdad y reproducidos por la casa con la misma sonda antes de curar:
//  (a) el «nada» intensificador en medio del resto negado («no me gusta
//      nada el té»): el sobrante de la clase (B) era solo «nada», que no
//      era relleno admisible ni palabra del marco;
//  (b) la corrección inglesa con «isn't»: el marcador se lleva la cópula
//      («is») que el afirmado sí trae, así que la subsecuencia no casaba,
//      y el sobrante abre con el sujeto de la corrección («she's called
//      Nala») antes de repetir el marco;
//  (c) la corrección que abre con relleno («ahora») antes de repetir el
//      marco («…ahora trabajo en una escuela»).
// La cura extiende la lectura del marco de la clase (B) sin tocar las
// guardas: las tablas de arriba (TABLE, TABLA28, TABLA_H6) quedan
// intactas y sus «coexist» siguen conviviendo.

const TABLA_H6_RESTO: Array<[string, string, "replace" | "coexist"]> = [
  // Los tres pares de la re-auditoría, en los dos órdenes.
  ["me gusta el té", "no me gusta nada el té", "replace"],
  ["no me gusta nada el té", "me gusta el té", "replace"],
  ["my cat is called Luna", "my cat isn't called Luna, she's called Nala", "replace"],
  ["my cat isn't called Luna, she's called Nala", "my cat is called Luna", "replace"],
  ["trabajo en un banco", "ya no trabajo en un banco, ahora trabajo en una escuela", "replace"],
  ["ya no trabajo en un banco, ahora trabajo en una escuela", "trabajo en un banco", "replace"],
  // La misma clase (a) en portugués.
  ["gosto de chá", "não gosto nada de chá", "replace"],
  // Guardas de la extensión: el sobrante que no repite el marco ni es
  // relleno sigue conviviendo, y la cantidad distinta no es negación.
  ["tengo dos hijos", "no tengo tres hijos", "coexist"],
  ["mi perro se llama Toby", "mi perro no se llama Toby ni Rex", "coexist"],
  ["me gusta el café", "no me gusta el café con leche", "coexist"],
  // Barrido de la revisión a fondo de este lote: la misma clase más
  // allá de los pares listados por la auditoría, en los tres idiomas.
  ["I like coffee", "I don't like coffee at all", "replace"],
  ["me gusta el café", "no me gusta nada el café", "replace"],
  ["trabalho num banco", "já não trabalho num banco, agora trabalho numa escola", "replace"],
  ["my dog is called Rex", "my dog isn't called Rex, he's called Max", "replace"],
  ["mi gato se llama Luna", "mi gato no se llama Luna, se llama Nala", "replace"],
  ["vivo en Madrid", "ya no vivo en Madrid, ahora vivo en Valencia", "replace"],
  ["mi perro se llama Toby", "mi perro ya no se llama Toby, ahora se llama Max", "replace"],
  ["me gusta el té", "no me gusta nada el té verde", "coexist"],
  ["my cat is called Luna", "my other cat isn't called Luna", "coexist"],
  ["tengo un perro", "no tengo un perro guía", "coexist"],
  ["gosto de chá", "não gosto de chá verde", "coexist"],
];

describe("H-6 resto (0.1.131) — el «nada» en medio, el «isn't» y el relleno antes del marco", () => {
  it.each(TABLA_H6_RESTO)("«%s» + «%s» → %s", async (stored, incoming, outcome) => {
    const a = await saveFact({ content: stored, source: "user" });
    const b = await saveFact({ content: incoming, source: "user" });
    const rows = await getFacts(50);
    if (outcome === "replace") {
      expect(b.id).toBe(a.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].content).toBe(incoming);
    } else {
      expect(b.id).not.toBe(a.id);
      expect(rows.map((r) => r.content).sort()).toEqual([stored, incoming].sort());
    }
  });

  it("las piezas puras del resto y sus guardas", () => {
    expect(negationContradiction("me gusta el té", "no me gusta nada el té")).toBe(true);
    expect(negationContradiction("my cat is called Luna", "my cat isn't called Luna, she's called Nala")).toBe(true);
    expect(negationContradiction("trabajo en un banco", "ya no trabajo en un banco, ahora trabajo en una escuela")).toBe(true);
    expect(negationContradiction("tengo dos hijos", "no tengo tres hijos")).toBe(false);
    expect(negationContradiction("mi perro se llama Toby", "mi perro no se llama Toby ni Rex")).toBe(false);
    expect(negationContradiction("me gusta el café", "no me gusta el café con leche")).toBe(false);
    // Barrido de la revisión a fondo: el intensificador desnudo
    // («at all» como pareja pegada, «really», «realmente») es
    // relleno; el cuantificador del objeto no («all the coffee»,
    // «todo el café» conviven), y «at all» con cola de contenido
    // tampoco («at all in the morning» acota la negación).
    expect(negationContradiction("I like coffee", "I don't like coffee at all")).toBe(true);
    expect(negationContradiction("I like coffee", "I really don't like coffee")).toBe(true);
    expect(negationContradiction("me gusta el café", "realmente no me gusta el café")).toBe(true);
    expect(negationContradiction("I like coffee", "I don't like all the coffee")).toBe(false);
    expect(negationContradiction("me gusta el café", "no me gusta todo el café")).toBe(false);
    expect(negationContradiction("I like tea", "I don't like tea at all in the morning")).toBe(false);
  });
});

describe("H-6 (0.1.130) — las correcciones con reemplazo y el detalle en medio", () => {
  it.each(TABLA_H6)("«%s» + «%s» → %s", async (stored, incoming, outcome) => {
    const a = await saveFact({ content: stored, source: "user" });
    const b = await saveFact({ content: incoming, source: "user" });
    const rows = await getFacts(50);
    if (outcome === "replace") {
      expect(b.id).toBe(a.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].content).toBe(incoming);
    } else {
      expect(b.id).not.toBe(a.id);
      expect(rows.map((r) => r.content).sort()).toEqual([stored, incoming].sort());
    }
  });

  it("las piezas puras: las tres clases y sus guardas", () => {
    expect(negationContradiction("mi perro se llama Toby", "mi perro no se llama Toby, se llama Max")).toBe(true);
    expect(negationContradiction("vivo en Madrid", "ya no vivo en Madrid, vivo en Lima")).toBe(true);
    expect(negationContradiction("no soy alérgico a nada", "soy alérgico a la penicilina")).toBe(true);
    expect(negationContradiction("soy alérgico a la penicilina", "no soy alérgico a nada")).toBe(true);
    expect(negationContradiction("tengo dos hijos", "no tengo hijos")).toBe(true);
    expect(negationContradiction("tengo dos hijos", "no tengo tres hijos")).toBe(false);
    expect(negationContradiction("mi perro se llama Toby", "mi perro no se llama Toby ni Rex")).toBe(false);
    expect(negationContradiction("me gusta el café", "no me gusta el café con leche")).toBe(false);
  });
});
