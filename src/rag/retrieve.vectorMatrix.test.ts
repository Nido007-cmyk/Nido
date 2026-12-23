/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * retrieve.vectorMatrix.test.ts — ESC-M1: la batería de la matriz
 * residente de vectores del móvil (porte de la matriz de PC con sus
 * cuatro adaptaciones: mango SecureDbHandle, nombre de colección en
 * la pasada, activas por `active = 1` y el techo de 64 MiB).
 *
 * Qué se aprueba aquí, y con qué vara:
 *
 *   R1–R13 — la matriz contra la letra de la prep (PREP-ESCM1):
 *   construcción perezosa y única por pareja (mango, época), campos
 *   y orden idénticos a la vía SQL, dimensión vigente, el sello del
 *   modelo manda, mezcla float32/int8 bit a bit, filtro de
 *   colecciones activas sin reconstruir, fila corrupta excluida con
 *   su aviso literal, identidad con la vía SQL sobre la escena rica,
 *   el empate en el orden de rowid, las dos carreras (mutación
 *   durante la construcción y tras el barrido) y el sitio de avance
 *   que PC no tiene (deleteSeedChunks).
 *
 *   V1–V5 — la época como única invalidación: mango nuevo, vaciado
 *   total por las dos puertas, borrado de colección, y la apertura
 *   de la base, que NO avanza la época.
 *
 *   T1–T3 — el techo del teléfono: rechazo con memoria por pareja
 *   (mango, época), olvido del rechazo al cambiar la época, y la
 *   suelta bajo presión de memoria sin resucitar la ranura.
 *
 *   El banco congelado — la foto de `retrieve()` sobre el corpus
 *   rico, capturada contra el código SIN el porte el 2026-12-20
 *   (script de captura desechable, corrida idéntica tras integrar) y
 *   congelada como literales: 12 preguntas con sus listas de
 *   (chunkId, rawScore) a precisión completa. La forma de la foto es
 *   la de `retrieve()` porque `semanticSearch` no se exporta; el
 *   rawScore de un acierto semántico ES su coseno previo a la fusión
 *   (pure.ts lo copia intacto), así que la foto fija orden y
 *   puntuaciones de la pasada semántica, pregunta a pregunta.
 *
 * El arnés es el de las baterías de db del móvil: copia de la
 * fixture v1 (esquema vacío) por mundo, `setSecureDbTestDriver` con
 * el mango node:sqlite y módulos frescos por mundo
 * (`vi.resetModules`), porque la ranura de la matriz y la época
 * viven en el módulo y cada mundo debe nacer con las suyas. El
 * `foreignKeysOff: true` da la paridad con el teléfono asentada en
 * H-M1. Los vectores viven en el plano e1–e2 (`vecAtCos` / rotación
 * por ángulo), así que cada coseno esperado se lee de la geometría.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { copyFileSync, existsSync, renameSync, rmSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { at } from "../testing/at";

(globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;

const FIXTURE = join(
  dirname(fileURLToPath(import.meta.url)),
  "__fixtures__",
  "knowledge.v1.db",
);
const BGE_SHA =
  "ec38e8da142596baa913124ae50550de284b6916bf59577ef2f0cb9660c2f514";
const E5_SHA =
  "e5f6a7b8c9d0e5f6a7b8c9d0e5f6a7b8c9d0e5f6a7b8c9d0e5f6a7b8c9d0e5f6";
const DIM = 384;

const fx = vi.hoisted(() => ({
  angles: new Map<string, number>(),
  unknownShaFor: new Set<string>(),
}));

function rotOf(deg: number): Float32Array {
  const v = new Float32Array(DIM);
  const r = (deg * Math.PI) / 180;
  v[0] = Math.cos(r);
  v[1] = Math.sin(r);
  return v;
}

vi.mock("expo-sqlite", () => ({ deleteDatabaseAsync: async () => {} }));
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  getInfoAsync: async () => ({ exists: false }),
  moveAsync: async () => {
    throw new Error("move no usado en la batería");
  },
  deleteAsync: async () => {},
}));
vi.mock("../models/settings", () => ({
  getActiveModelId: async () => null,
}));
vi.mock("../privacy/keyManager", async () => {
  const { fakeKeyManagerModule } = await import("../security/secureDbTestHarness");
  return fakeKeyManagerModule();
});
vi.mock("./embed", () => {
  const rot = (deg: number): Float32Array => {
    const v = new Float32Array(384);
    const r = (deg * Math.PI) / 180;
    v[0] = Math.cos(r);
    v[1] = Math.sin(r);
    return v;
  };
  return {
    embeddingEngine: {
      get loadedModelSha256() {
        return BGE_SHA;
      },
      embedPassage: async () => rot(0),
      embedPassageTagged: async () => ({ vector: rot(0), modelSha256: BGE_SHA }),
      embedQueryTagged: async (q: string) => {
        if (fx.unknownShaFor.has(q)) {
          return { vector: rot(0), modelSha256: "sha-sin-perfil-en-la-bateria" };
        }
        return { vector: rot(fx.angles.get(q) ?? 0), modelSha256: BGE_SHA };
      },
    },
  };
});
vi.mock("./packs", () => ({
  searchPacks: async () => ({ lexical: [], semantic: [] }),
}));

const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

type World = {
  dir: string;
  dbm: typeof import("./db");
  ret: typeof import("./retrieve");
  vm: typeof import("./vectorMatrix");
  pure: typeof import("./pure");
  secDb: typeof import("../security/secureDatabase");
};

let world: World | null = null;

async function freshWorld(): Promise<World> {
  vi.resetModules();
  fx.angles.clear();
  fx.unknownShaFor.clear();
  quietCounter = 0;
  const dir = mkdtempSync(join(tmpdir(), "nido-vm-"));
  copyFileSync(FIXTURE, join(dir, "nido_knowledge.db"));
  const secDb = await import("../security/secureDatabase");
  const harness = await import("../security/secureDbTestHarness");
  const dbm = await import("./db");
  const ret = await import("./retrieve");
  const vm = await import("./vectorMatrix");
  const pure = await import("./pure");
  // Driver fiel por rutas: cada ruta lógica cae en un fichero real
  // del directorio del mundo por su nombre base, así el wipe de
  // resetDatabase (driver.remove) borra de verdad y la reapertura
  // reconstruye el esquema vacío, como en el teléfono.
  const realFor = (path: string) => join(dir, basename(path));
  secDb.setSecureDbTestDriver({
    dbDir: () => "file:///docs/SQLite/",
    openDb: async (path: string) =>
      harness.makeNodeSqliteHandle(realFor(path), { transactional: true, foreignKeysOff: true }),
    exists: async (path: string) => existsSync(realFor(path)),
    remove: async (path: string) => {
      for (const suffix of ["", "-wal", "-shm", "-journal"]) {
        rmSync(realFor(path) + suffix, { force: true });
      }
    },
    rename: async (from: string, to: string) => {
      renameSync(realFor(from), realFor(to));
    },
    writeFile: async (path: string, content: string) => {
      writeFileSync(realFor(path), content);
    },
  });
  vm.releaseOwnVectorMatrix();
  vm.setVectorMatrixDisabledForTests(false);
  vm.setVectorMatrixTestHooks(null);
  warnSpy.mockClear();
  world = { dir, dbm, ret, vm, pure, secDb };
  return world;
}

beforeEach(async () => {
  await freshWorld();
});

afterEach(() => {
  world?.secDb.setSecureDbTestDriver(null);
  if (world) rmSync(world.dir, { recursive: true, force: true });
  world = null;
});

/** Vector unidad de dimensión vigente con coseno `t` contra e1. */
function vecAtCos(t: number): Float32Array {
  const v = new Float32Array(DIM);
  v[0] = t;
  v[1] = Math.sqrt(1 - t * t);
  return v;
}

async function seedChunk(
  w: World,
  id: string,
  vec: Float32Array,
  collectionId?: string,
): Promise<void> {
  await w.dbm.insertChunk(
    {
      chunkId: id,
      docId: `doc-${id}`,
      title: `Titulo ${id}`,
      body: `cuerpo del fragmento ${id} para la bateria de la matriz`,
      ...(collectionId ? { collectionId } : {}),
    },
    vec,
  );
}

/**
 * Siembra «silenciosa» para las escenas R/V/T: el título y el cuerpo
 * NO contienen ningún token de las consultas de la batería (las
 * consultas son «q-r1», «q-v2»… y la pata léxica indexa título y
 * cuerpo: un trozo llamado «r8-roto» salía por léxica aunque la
 * semántica lo excluyera, y la batería medía la pata equivocada).
 * Cada trozo lleva una palabra distinta (títulos distintos: la
 * deduplicación de copias exige títulos iguales, así que tampoco
 * se comen entre ellos). La escena del banco usa `seedChunk`, cuya
 * fórmula de texto es la de la captura congelada.
 */
const QUIET_WORDS = [
  "alfa", "bravo", "charlie", "delta", "eco", "foxtrot", "golf", "hotel",
  "india", "juliet", "kilo", "lima", "mike", "oscar", "papa", "romeo",
  "sierra", "tango", "uniforme", "victor", "whisky", "xray", "yankee", "zulu",
];
let quietCounter = 0;

async function seedChunkQ(
  w: World,
  id: string,
  vec: Float32Array,
  collectionId?: string,
): Promise<void> {
  const word = QUIET_WORDS[quietCounter++ % QUIET_WORDS.length];
  await w.dbm.insertChunk(
    {
      chunkId: id,
      docId: `doc-${id}`,
      title: `Titulo pieza ${word}`,
      body: `cuerpo de la pieza ${word} para la bateria de la matriz residente`,
      ...(collectionId ? { collectionId } : {}),
    },
    vec,
  );
}

async function makeCollection(w: World, id: string, name: string): Promise<void> {
  await w.dbm.createCustomCollection({
    id,
    name,
    sourceFilename: null,
    docCount: 1,
    chunkCount: 0,
    sizeBytes: 0,
  });
}

/** Cuantiza un trozo sembrado en float32 por la puerta de la migración. */
async function quantizeChunk(w: World, id: string): Promise<void> {
  const batch = await w.dbm.listFloat32VectorBatch(1000);
  const row = batch.find((r) => r.chunkId === id);
  if (!row) throw new Error(`sin fila float32 para ${id}`);
  const floats = new Float32Array(row.embedding.buffer, row.embedding.byteOffset, row.dim);
  const applied = await w.dbm.storeQuantizedVectorBatch(
    [{ chunkId: id, bytes: w.pure.quantizeVectorInt8(floats) }],
    BGE_SHA,
  );
  expect(applied).toBe(true);
}

function hitPairs(
  hits: Array<{ chunkId: string; rawScore?: number }>,
): Array<[string, number | undefined]> {
  return hits.map((h) => [h.chunkId, h.rawScore]);
}

describe("ESC-M1 · la matriz residente del móvil", () => {
  it("R1: la primera búsqueda construye una vez y la segunda sirve de la misma matriz", async () => {
    const w = world!;
    await seedChunkQ(w, "r1-a", vecAtCos(0.9));
    await seedChunkQ(w, "r1-b", vecAtCos(0.87));
    await seedChunkQ(w, "r1-c", vecAtCos(0.85));
    await seedChunkQ(w, "r1-fondo", vecAtCos(0.75));
    const before = w.vm.getVectorMatrixBuildCount();
    const hits = await w.ret.retrieve("q-r1", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r1-a", "r1-b", "r1-c"]);
    expect(w.vm.getVectorMatrixBuildCount()).toBe(before + 1);
    const db = await w.dbm.getDb();
    const m = await w.vm.getOwnVectorMatrix(db);
    expect(m).not.toBeNull();
    expect(m!.count).toBe(4);
    expect(m!.epoch).toBe(w.dbm.getVectorEpoch());
    expect(m!.bytes.byteLength).toBe(4 * DIM * 4);
    await w.ret.retrieve("q-r1", 6);
    expect(w.vm.getVectorMatrixBuildCount()).toBe(before + 1);
  });

  it("R2: sin búsqueda semántica no hay construcción (la perezosa)", async () => {
    const w = world!;
    await seedChunkQ(w, "r2-a", vecAtCos(0.9));
    await seedChunkQ(w, "r2-b", vecAtCos(0.87));
    await seedChunkQ(w, "r2-fondo", vecAtCos(0.75));
    // Ni la siembra ni la apertura de la base construyen nada: la
    // matriz nace en la primera búsqueda semántica, no antes.
    await w.dbm.getDb();
    const before = w.vm.getVectorMatrixBuildCount();
    expect(before).toBe(0);
    const hits = await w.ret.retrieve("q-r2", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r2-a", "r2-b"]);
    expect(w.vm.getVectorMatrixBuildCount()).toBe(before + 1);
  });

  it("R3: campos y orden de la pasada: colección y nombre viajan como en la vía SQL", async () => {
    const w = world!;
    await makeCollection(w, "col-r3", "Coleccion R3");
    await seedChunkQ(w, "r3-propio", vecAtCos(0.87));
    await seedChunkQ(w, "r3-guia", vecAtCos(0.9), "col-r3");
    await seedChunkQ(w, "r3-fondo", vecAtCos(0.75));
    const hits = await w.ret.retrieve("q-r3", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r3-guia", "r3-propio"]);
    expect(hits[0].collectionId).toBe("col-r3");
    expect(hits[0].collectionName).toBe("Coleccion R3");
    expect(hits[1].collectionId).toBeUndefined();
    expect(hits[1].collectionName).toBeUndefined();
  });

  it("R4: una fila de otra dimensión es fila corrupta para la dimensión vigente, en los dos sentidos", async () => {
    const w = world!;
    await seedChunkQ(w, "r4-bueno", vecAtCos(0.9));
    await w.dbm.insertChunk(
      { chunkId: "r4-corto", docId: "doc-r4-corto", title: "Titulo zzcorto", body: "cuerpo zzcorto sin mas" },
      new Float32Array([1, 0]),
    );
    const hits = await w.ret.retrieve("q-r4", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r4-bueno"]);
    const avisos = warnSpy.mock.calls.map((c) => String(c[0]));
    expect(avisos.some((a) => a.includes("chunk r4-corto trae 8 B"))).toBe(true);
    // El otro sentido: barrido de la matriz con una consulta de
    // dimensión 2 — la fila de 1536 B es la corrupta para ella y la
    // de 8 B es un float32 legítimo de dimensión 2 que puntúa 1.
    const db = await w.dbm.getDb();
    const m = await w.vm.getOwnVectorMatrix(db);
    expect(m).not.toBeNull();
    const scored = w.vm.scanOwnMatrix(m!, new Float32Array([1, 0]), new Set());
    expect(scored.map((c) => c.chunkId)).toEqual(["r4-corto"]);
    expect(scored[0].score).toBe(1);
  });

  it("R5: el sello manda: el reinicio de modelo vacía y la escritura con sello ajeno no entra", async () => {
    const w = world!;
    await seedChunkQ(w, "r5-viejo", vecAtCos(0.9));
    await w.ret.retrieve("q-r5", 6);
    await w.dbm.resetEmbeddingsForModel(E5_SHA);
    expect(await w.dbm.getEmbeddingStamp()).toBe(E5_SHA);
    const db = await w.dbm.getDb();
    const m = await w.vm.getOwnVectorMatrix(db);
    expect(m).not.toBeNull();
    expect(m!.count).toBe(0);
    // La forma del móvil: el trozo nace sin vector y el embedding
    // entra por la puerta posicional (chunkId, vector, sello).
    await w.dbm.insertChunkWithoutEmbedding({
      chunkId: "r5-nuevo",
      docId: "doc-r5-nuevo",
      title: "Titulo pieza nueva",
      body: "cuerpo de la pieza nueva para la bateria",
    });
    const stored = await w.dbm.insertEmbeddingForModel("r5-nuevo", vecAtCos(0.88), E5_SHA);
    expect(stored).toBe(true);
    let hits = await w.ret.retrieve("q-r5", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r5-nuevo"]);
    await w.dbm.insertChunkWithoutEmbedding({
      chunkId: "r5-ajeno",
      docId: "doc-r5-ajeno",
      title: "Titulo pieza ajena",
      body: "cuerpo de la pieza ajena para la bateria",
    });
    const storedAlien = await w.dbm.insertEmbeddingForModel("r5-ajeno", vecAtCos(0.99), BGE_SHA);
    expect(storedAlien).toBe(false);
    hits = await w.ret.retrieve("q-r5", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r5-nuevo"]);
    const m2 = await w.vm.getOwnVectorMatrix(db);
    expect(m2!.count).toBe(1);
  });

  it("R6: la mezcla float32/int8 puntúa bit a bit como la vía de producción", async () => {
    const w = world!;
    const q = new Float32Array(DIM);
    q[0] = 1;
    // La escena se mide contra la poda por margen del móvil (corte =
    // máx − 0,4·rango sobre la lista que pasa el piso): el ensanchador
    // de 0,62 abre el rango para que el 0,75 de B sobreviva a la poda
    // y el propio ensanchador sea el sacrificado.
    await seedChunkQ(w, "r6-float", vecAtCos(0.8));
    // B: el vector construido DESDE sus bytes int8 (127, 85, 42, 60):
    // su dirección es exactamente representable (la cuantización lo
    // devuelve a los mismos bytes), así que su coseno int8 es el de
    // la dirección exacta y coincide con el float salvo el redondeo
    // float32 de las componentes al sembrarlo (difieren en la novena
    // cifra: la identidad exigible es contra la vía int8, y la
    // cercanía al float queda fijada en 1e-6).
    const bRaw = [127, 85, 42, 60];
    const bNorm = Math.sqrt(bRaw.reduce((acc, n) => acc + n * n, 0));
    const bVec = new Float32Array(DIM);
    bRaw.forEach((n, i) => {
      bVec[i] = n / bNorm;
    });
    await seedChunkQ(w, "r6-exacto", bVec);
    await quantizeChunk(w, "r6-exacto");
    // C: coseno 0,79 no representable: su coseno int8 difiere del float.
    const cVec = vecAtCos(0.79);
    await seedChunkQ(w, "r6-int8", cVec);
    await quantizeChunk(w, "r6-int8");
    await seedChunkQ(w, "r6-fondo", vecAtCos(0.62));
    // La consulta va en varios términos a propósito: con un solo
    // término el piso es 0,70, el ensanchador de 0,62 quedaría fuera
    // de la lista podada y la poda por margen (rango estrecho) se
    // comería al exacto antes de poder mirarlo.
    const hits = await w.ret.retrieve("consulta de vectores r6", 6);
    const byId = new Map(hits.map((h) => [h.chunkId, h.rawScore]));
    expect(byId.get("r6-float")).toBe(w.pure.cosineSimilarity(q, vecAtCos(0.8)));
    expect(byId.get("r6-exacto")).toBe(
      w.pure.cosineSimilarityInt8(q, w.pure.quantizeVectorInt8(bVec)),
    );
    expect(
      Math.abs((byId.get("r6-exacto") ?? 0) - w.pure.cosineSimilarity(q, bVec)),
    ).toBeLessThan(1e-6);
    const cInt8 = w.pure.cosineSimilarityInt8(q, w.pure.quantizeVectorInt8(cVec));
    expect(byId.get("r6-int8")).toBe(cInt8);
    expect(cInt8).not.toBe(w.pure.cosineSimilarity(q, cVec));
  });

  it("R7: el filtro de activas se lee fresco en cada búsqueda y no reconstruye", async () => {
    const w = world!;
    await makeCollection(w, "col-r7-on", "Coleccion activa R7");
    await makeCollection(w, "col-r7-off", "Coleccion inactiva R7");
    await w.dbm.setCustomCollectionActive("col-r7-off", false);
    await seedChunkQ(w, "r7-propio", vecAtCos(0.87));
    await seedChunkQ(w, "r7-on", vecAtCos(0.9), "col-r7-on");
    await seedChunkQ(w, "r7-off", vecAtCos(0.97), "col-r7-off");
    await seedChunkQ(w, "r7-fondo", vecAtCos(0.75));
    const before = w.vm.getVectorMatrixBuildCount();
    let hits = await w.ret.retrieve("q-r7", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r7-on", "r7-propio"]);
    const db = await w.dbm.getDb();
    const m = await w.vm.getOwnVectorMatrix(db);
    expect(m!.count).toBe(4);
    await w.dbm.setCustomCollectionActive("col-r7-on", false);
    hits = await w.ret.retrieve("q-r7", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r7-propio"]);
    await w.dbm.setCustomCollectionActive("col-r7-on", true);
    hits = await w.ret.retrieve("q-r7", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r7-on", "r7-propio"]);
    expect(w.vm.getVectorMatrixBuildCount()).toBe(before + 1);
  });

  it("R8: la fila corrupta se excluye con el aviso literal, por la matriz y por la vía SQL", async () => {
    const w = world!;
    await seedChunkQ(w, "r8-bueno", vecAtCos(0.9));
    await seedChunkQ(w, "zz-roto", vecAtCos(0.99));
    const db = await w.dbm.getDb();
    await db.runAsync("UPDATE chunk_embeddings SET embedding = ? WHERE chunk_id = ?", [
      new Uint8Array(100),
      "zz-roto",
    ]);
    const hits = await w.ret.retrieve("q-r8", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r8-bueno"]);
    let avisos = warnSpy.mock.calls.map((c) => String(c[0]));
    expect(
      avisos.some((a) =>
        a.includes("[rag] vector excluido: chunk zz-roto trae 100 B; se esperaban 1536 B (float32) o 384 B (int8)."),
      ),
    ).toBe(true);
    warnSpy.mockClear();
    w.vm.setVectorMatrixDisabledForTests(true);
    const hitsSql = await w.ret.retrieve("q-r8", 6);
    expect(hitsSql.map((h) => h.chunkId)).toEqual(["r8-bueno"]);
    avisos = warnSpy.mock.calls.map((c) => String(c[0]));
    expect(
      avisos.some((a) =>
        a.includes("[rag] vector excluido: chunk zz-roto trae 100 B; se esperaban 1536 B (float32) o 384 B (int8)."),
      ),
    ).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// La escena rica del banco (la misma siembra de la captura congelada)
// ---------------------------------------------------------------------------

async function seedBank(w: World): Promise<void> {
  await w.dbm.resetEmbeddingsForModel(BGE_SHA);
  await seedChunk(w, "bk-ayuda", rotOf(18));
  await seedChunk(w, "bk-dolor", rotOf(25.8));
  await seedChunk(w, "bk-fiebre", rotOf(31.8));
  await seedChunk(w, "bk-mar", rotOf(36.9));
  await seedChunk(w, "bk-sol", rotOf(45.6));
  await seedChunk(w, "bk-luna", rotOf(49.5));
  await seedChunk(w, "bk-fondo", rotOf(52));
  await makeCollection(w, "col-banco", "Coleccion banco");
  await seedChunk(w, "col-guia-1", rotOf(23.1), "col-banco");
  await seedChunk(w, "col-guia-2", rotOf(41.4), "col-banco");
  await makeCollection(w, "col-apagada", "Coleccion apagada");
  await seedChunk(w, "col-off-1", rotOf(8.1), "col-apagada");
  await w.dbm.setCustomCollectionActive("col-apagada", false);
  await seedChunk(w, "bk-int8", rotOf(27.9));
  await quantizeChunk(w, "bk-int8");
  await seedChunk(w, "emp-a", rotOf(30.5));
  await seedChunk(w, "emp-b", rotOf(30.5));
  await seedChunk(w, "bk-corrupto", rotOf(8.1));
  const db = await w.dbm.getDb();
  await db.runAsync("UPDATE chunk_embeddings SET embedding = ? WHERE chunk_id = ?", [
    new Uint8Array(100),
    "bk-corrupto",
  ]);
  fx.angles.set("What is Nido?", 0);
  fx.angles.set("show me how to pair another phone", 10);
  fx.angles.set("¿Qué es Nido?", -15);
  fx.angles.set("Tell me about Nido", 75);
  fx.angles.set("is the Nido app on iOS", 120);
  fx.angles.set("¿Quién eres?", -60);
  fx.angles.set("qué es la app nido", 23);
  fx.angles.set("Who are you", 41);
  fx.angles.set("agua", 101);
  fx.angles.set("dónde está el agua guardada", 101);
  fx.angles.set("o que é o Nido", -25);
}

describe("ESC-M1 · identidad con la vía SQL y el empate", () => {
  it("R9: matriz y vía SQL devuelven lo mismo, pregunta a pregunta, sobre la escena rica", async () => {
    const w = world!;
    await seedBank(w);
    const questions: Array<[string, number]> = [
      ["What is Nido?", 6],
      ["show me how to pair another phone", 6],
      ["¿Qué es Nido?", 6],
      ["Tell me about Nido", 6],
      ["is the Nido app on iOS", 6],
      ["¿Quién eres?", 6],
      ["qué es la app nido", 6],
      ["Who are you", 6],
      ["agua", 6],
      ["dónde está el agua guardada", 6],
      ["show me how to pair another phone", 5],
      ["o que é o Nido", 6],
    ];
    for (const [q, topK] of questions) {
      const on = hitPairs(await w.ret.retrieve(q, topK));
      w.vm.setVectorMatrixDisabledForTests(true);
      const off = hitPairs(await w.ret.retrieve(q, topK));
      w.vm.setVectorMatrixDisabledForTests(false);
      expect(off, `pregunta: ${q}`).toEqual(on);
    }
  });

  it("R10: el empate exacto se sirve en el orden de rowid: emp-a entra en el corte y emp-b queda fuera", async () => {
    const w = world!;
    await seedBank(w);
    const at5 = await w.ret.retrieve("show me how to pair another phone", 5);
    expect(at5.map((h) => h.chunkId)).toContain("emp-a");
    expect(at5.map((h) => h.chunkId)).not.toContain("emp-b");
    const at6 = await w.ret.retrieve("show me how to pair another phone", 6);
    const ids = at6.map((h) => h.chunkId);
    expect(at(ids, "emp-a")).toBeLessThan(at(ids, "emp-b"));
    expect(at6.find((h) => h.chunkId === "emp-a")!.rawScore).toBe(
      at6.find((h) => h.chunkId === "emp-b")!.rawScore,
    );
  });

  it("R11: una mutación durante la construcción se abraza: la primera búsqueda ya sirve el estado nuevo", async () => {
    const w = world!;
    await seedChunkQ(w, "r11-a", vecAtCos(0.87));
    await seedChunkQ(w, "r11-b", vecAtCos(0.84));
    await seedChunkQ(w, "r11-fondo", vecAtCos(0.72));
    let inserted = false;
    w.vm.setVectorMatrixTestHooks({
      afterBuild: async () => {
        if (inserted) return;
        inserted = true;
        await seedChunkQ(w, "r11-nuevo", vecAtCos(0.9));
      },
    });
    const hits = await w.ret.retrieve("q-r11", 6);
    expect(inserted).toBe(true);
    expect(hits.map((h) => h.chunkId)).toEqual(["r11-nuevo", "r11-a", "r11-b"]);
    const db = await w.dbm.getDb();
    const m = await w.vm.getOwnVectorMatrix(db);
    expect(m!.count).toBe(4);
    w.vm.setVectorMatrixTestHooks(null);
  });

  it("R12: una mutación tras el barrido descarta lo puntuado y la vía SQL sirve el estado nuevo", async () => {
    const w = world!;
    await seedChunkQ(w, "r12-a", vecAtCos(0.87));
    await seedChunkQ(w, "r12-b", vecAtCos(0.84));
    await seedChunkQ(w, "r12-fondo", vecAtCos(0.72));
    await w.ret.retrieve("q-r12", 6);
    let mutated = false;
    w.vm.setVectorMatrixTestHooks({
      afterScan: async () => {
        if (mutated) return;
        mutated = true;
        await seedChunkQ(w, "r12-nuevo", vecAtCos(0.9));
      },
    });
    const hits = await w.ret.retrieve("q-r12", 6);
    expect(mutated).toBe(true);
    expect(hits.map((h) => h.chunkId)).toEqual(["r12-nuevo", "r12-a", "r12-b"]);
    w.vm.setVectorMatrixTestHooks(null);
  });

  it("R13: deleteSeedChunks (el sitio que PC no tiene) avanza la época y la matriz se reconstruye sin la semilla", async () => {
    const w = world!;
    await seedChunkQ(w, "r13-semilla", vecAtCos(0.9));
    await seedChunkQ(w, "r13-propio", vecAtCos(0.87));
    await seedChunkQ(w, "r13-fondo", vecAtCos(0.75));
    const db = await w.dbm.getDb();
    let hits = await w.ret.retrieve("q-r13", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r13-semilla", "r13-propio"]);
    const epochBefore = w.dbm.getVectorEpoch();
    // La forma del móvil: la barrida recibe la lista de ids y borra
    // los trozos integrados (collection_id NULL) nombrados.
    await w.dbm.deleteSeedChunks(["r13-semilla"]);
    expect(w.dbm.getVectorEpoch()).toBe(epochBefore + 1);
    hits = await w.ret.retrieve("q-r13", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["r13-propio"]);
    const m = await w.vm.getOwnVectorMatrix(db);
    expect(m!.count).toBe(2);
  });
});

describe("ESC-M1 · la época como única invalidación", () => {
  it("V1: un mango nuevo (otra base) construye la suya y sirve su corpus", async () => {
    const w1 = world!;
    await seedChunkQ(w1, "v1-uno", vecAtCos(0.9));
    const hits1 = await w1.ret.retrieve("q-v1", 6);
    expect(hits1.map((h) => h.chunkId)).toEqual(["v1-uno"]);
    const db1 = await w1.dbm.getDb();
    const buildsAfterFirst = w1.vm.getVectorMatrixBuildCount();

    const w2 = await freshWorld();
    await seedChunkQ(w2, "v1-dos", vecAtCos(0.9));
    const hits2 = await w2.ret.retrieve("q-v1", 6);
    expect(hits2.map((h) => h.chunkId)).toEqual(["v1-dos"]);
    const db2 = await w2.dbm.getDb();
    expect(db2).not.toBe(db1);
    // El contador es por módulo: el mundo nuevo cuenta su primera
    // construcción como la suya (1), no como continuación del otro.
    expect(buildsAfterFirst).toBe(1);
    expect(w2.vm.getVectorMatrixBuildCount()).toBe(1);
  });

  it("V2: resetDatabase invalida: la siguiente búsqueda reconstruye sobre la base vacía", async () => {
    const w = world!;
    await seedChunkQ(w, "v2-a", vecAtCos(0.9));
    await w.ret.retrieve("q-v2", 6);
    const before = w.vm.getVectorMatrixBuildCount();
    await w.dbm.resetDatabase();
    const hits = await w.ret.retrieve("q-v2", 6);
    expect(hits).toEqual([]);
    expect(w.vm.getVectorMatrixBuildCount()).toBe(before + 1);
    const db = await w.dbm.getDb();
    const m = await w.vm.getOwnVectorMatrix(db);
    expect(m!.count).toBe(0);
  });

  it("V3: el alta de un trozo sin vector no avanza la época ni toca la matriz (coste cero, tabla de la prep)", async () => {
    const w = world!;
    await seedChunkQ(w, "v3-a", vecAtCos(0.9));
    await w.ret.retrieve("q-v3", 6);
    const before = w.vm.getVectorMatrixBuildCount();
    const epochBefore = w.dbm.getVectorEpoch();
    await w.dbm.insertChunkWithoutEmbedding({
      chunkId: "v3-sin-vector",
      docId: "doc-v3-sin-vector",
      title: "Titulo pieza sin vector",
      body: "cuerpo de la pieza sin vector para la bateria",
    });
    expect(w.dbm.getVectorEpoch()).toBe(epochBefore);
    const hits = await w.ret.retrieve("q-v3", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["v3-a"]);
    expect(w.vm.getVectorMatrixBuildCount()).toBe(before);
  });

  it("V4: borrar una colección retira sus trozos de la matriz reconstruida", async () => {
    const w = world!;
    await makeCollection(w, "col-v4", "Coleccion V4");
    await seedChunkQ(w, "v4-guia", vecAtCos(0.9), "col-v4");
    await seedChunkQ(w, "v4-propio", vecAtCos(0.87));
    await seedChunkQ(w, "v4-fondo", vecAtCos(0.75));
    let hits = await w.ret.retrieve("q-v4", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["v4-guia", "v4-propio"]);
    await w.dbm.deleteCustomCollection("col-v4");
    hits = await w.ret.retrieve("q-v4", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["v4-propio"]);
    const db = await w.dbm.getDb();
    const m = await w.vm.getOwnVectorMatrix(db);
    expect(m!.count).toBe(2);
  });

  it("V5: abrir la base (con su migración) no avanza la época", async () => {
    const w = world!;
    expect(w.dbm.getVectorEpoch()).toBe(0);
    await w.dbm.getDb();
    expect(w.dbm.getVectorEpoch()).toBe(0);
  });
});

describe("ESC-M1 · el techo del teléfono", () => {
  it("T1: una base por encima del techo va por SQL y el rechazo se recuerda para la pareja (mango, época)", async () => {
    const w = world!;
    await seedChunkQ(w, "t1-normal", vecAtCos(0.9));
    await seedChunkQ(w, "t1-gigante", vecAtCos(0.8));
    const db = await w.dbm.getDb();
    await db.runAsync("UPDATE chunk_embeddings SET embedding = ? WHERE chunk_id = ?", [
      new Uint8Array(w.vm.MATRIX_MAX_BYTES + 1024),
      "t1-gigante",
    ]);
    const before = w.vm.getVectorMatrixBuildCount();
    const hits1 = await w.ret.retrieve("q-t1", 6);
    expect(hits1.map((h) => h.chunkId)).toEqual(["t1-normal"]);
    expect(await w.vm.getOwnVectorMatrix(db)).toBeNull();
    const hits2 = await w.ret.retrieve("q-t1", 6);
    expect(hits2.map((h) => h.chunkId)).toEqual(["t1-normal"]);
    // Sin memoria del rechazo, la segunda búsqueda habría reintentado
    // construir (y el contador o el aviso lo delatarían).
    expect(w.vm.getVectorMatrixBuildCount()).toBe(before);
    const avisos = warnSpy.mock.calls.map((c) => String(c[0]));
    expect(avisos.filter((a) => a.includes("matriz de vectores rechazada por tamaño")).length).toBe(1);
  });

  it("T2: el rechazo se olvida cuando la época cambia (un borrado puede bajar la base del techo)", async () => {
    const w = world!;
    await seedChunkQ(w, "t2-normal", vecAtCos(0.9));
    await seedChunkQ(w, "t2-gigante", vecAtCos(0.8));
    const db = await w.dbm.getDb();
    await db.runAsync("UPDATE chunk_embeddings SET embedding = ? WHERE chunk_id = ?", [
      new Uint8Array(w.vm.MATRIX_MAX_BYTES + 1024),
      "t2-gigante",
    ]);
    await w.ret.retrieve("q-t2", 6);
    expect(await w.vm.getOwnVectorMatrix(db)).toBeNull();
    await w.dbm.deleteSeedChunks(["t2-gigante"]);
    const before = w.vm.getVectorMatrixBuildCount();
    const hits = await w.ret.retrieve("q-t2", 6);
    expect(hits.map((h) => h.chunkId)).toEqual(["t2-normal"]);
    expect(w.vm.getVectorMatrixBuildCount()).toBe(before + 1);
    const m = await w.vm.getOwnVectorMatrix(db);
    expect(m).not.toBeNull();
    expect(m!.count).toBe(1);
  });

  it("T3: soltar la matriz bajo presión la reconstruye idéntica, y una construcción en vuelo no resucita la ranura", async () => {
    const w = world!;
    await seedChunkQ(w, "t3-a", vecAtCos(0.9));
    await seedChunkQ(w, "t3-b", vecAtCos(0.87));
    await seedChunkQ(w, "t3-fondo", vecAtCos(0.75));
    const first = hitPairs(await w.ret.retrieve("q-t3", 6));
    const before = w.vm.getVectorMatrixBuildCount();
    w.vm.releaseOwnVectorMatrix();
    const second = hitPairs(await w.ret.retrieve("q-t3", 6));
    expect(second).toEqual(first);
    expect(w.vm.getVectorMatrixBuildCount()).toBe(before + 1);
    // Construcción en vuelo + suelta a mitad: la búsqueda en curso
    // sirve bien, pero la ranura queda suelta y la siguiente
    // búsqueda reconstruye.
    w.vm.releaseOwnVectorMatrix();
    let released = false;
    w.vm.setVectorMatrixTestHooks({
      afterBuild: async () => {
        if (released) return;
        released = true;
        w.vm.releaseOwnVectorMatrix();
      },
    });
    const mid = hitPairs(await w.ret.retrieve("q-t3", 6));
    expect(mid).toEqual(first);
    w.vm.setVectorMatrixTestHooks(null);
    const buildsAfterMid = w.vm.getVectorMatrixBuildCount();
    const third = hitPairs(await w.ret.retrieve("q-t3", 6));
    expect(third).toEqual(first);
    expect(w.vm.getVectorMatrixBuildCount()).toBe(buildsAfterMid + 1);
  });
});

// ---------------------------------------------------------------------------
// El banco congelado (captura del 2026-12-20 contra el código sin el porte)
// ---------------------------------------------------------------------------

const FROZEN_BANK: Array<{ q: string; topK: number; hits: Array<[string, number | undefined]> }> = [
  { q: "What is Nido?", topK: 6, hits: [["bk-ayuda", 0.9510565161477913], ["col-guia-1", 0.9198214989309079], ["bk-dolor", 0.9003187696268593], ["bk-int8", 0.884464595953835]] },
  { q: "show me how to pair another phone", topK: 6, hits: [["bk-ayuda", 0.9902680693628738], ["col-guia-1", 0.9739759693285739], ["bk-dolor", 0.9622179937640082], ["bk-int8", 0.9520531013362569], ["emp-a", 0.9366721912778484], ["emp-b", 0.9366721912778484]] },
  { q: "¿Qué es Nido?", topK: 6, hits: [["bk-ayuda", 0.8386705665444794], ["col-guia-1", 0.7869350231991908]] },
  { q: "Tell me about Nido", topK: 6, hits: [["bk-fondo", 0.9205048514909165], ["bk-luna", 0.9025852867035973], ["bk-sol", 0.8712138022932071]] },
  { q: "is the Nido app on iOS", topK: 6, hits: [] },
  { q: "¿Quién eres?", topK: 6, hits: [] },
  { q: "qué es la app nido", topK: 6, hits: [["col-guia-1", 0.9999984769066178], ["bk-dolor", 0.9988061367551333], ["bk-int8", 0.9964719520579701], ["bk-ayuda", 0.9961946988238473], ["emp-a", 0.9914448604510971], ["emp-b", 0.9914448604510971]] },
  { q: "Who are you", topK: 6, hits: [["col-guia-2", 0.9999756304780272], ["bk-mar", 0.9974407853237441], ["bk-sol", 0.996778878814453], ["bk-luna", 0.9890158605562094], ["bk-fiebre", 0.9871362673620929], ["emp-a", 0.9832549102530423]] },
  { q: "agua", topK: 6, hits: [] },
  { q: "dónde está el agua guardada", topK: 6, hits: [["bk-fondo", 0.6560590202714502]] },
  { q: "show me how to pair another phone", topK: 5, hits: [["bk-ayuda", 0.9902680693628738], ["col-guia-1", 0.9739759693285739], ["bk-dolor", 0.9622179937640082], ["bk-int8", 0.9520531013362569], ["emp-a", 0.9366721912778484]] },
  { q: "o que é o Nido", topK: 6, hits: [["bk-ayuda", 0.7313537047317366]] },
];

describe("ESC-M1 · el banco congelado", () => {
  it("la foto de retrieve() sobre el corpus rico es la capturada sin el porte, pregunta a pregunta", async () => {
    const w = world!;
    await seedBank(w);
    for (const { q, topK, hits } of FROZEN_BANK) {
      const now = hitPairs(await w.ret.retrieve(q, topK));
      expect(now, `pregunta: ${q} @${topK}`).toEqual(hits);
    }
  });
});
