/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * retrieve.toque.test.ts — L-13 del lote de la casa
 * (gemela de R15 H-2, segunda pata): el orden por uso
 * del presupuesto de documentos ordena por
 * `last_accessed`, y `touchCollectionLastAccessed`
 * existía sin ningún llamador de producción: la fila
 * decía la mentira de que todo se había usado por
 * última vez al crearse, y la expulsión por LRU podía
 * llevarse la colección que el usuario acababa de
 * consultar. La cura tiene dos mitades medidas en el
 * acto 0: los mapeos de retrieve ni siquiera llevaban
 * el `collectionId` del trozo devuelto (solo derivaban
 * sourceKind y lo soltaban), y retrieve no tocaba
 * nada. Aquí se cobra el toque sobre el camino real:
 * la búsqueda léxica devuelve un trozo de una
 * colección del usuario y la fila de esa colección
 * queda tocada; un trozo del corpus integrado no toca
 * nada.
 *
 * El mundo es la base simulada mínima: getAllAsync
 * responde la consulta FTS con la fila sembrada y
 * runAsync registra las escrituras. El motor de
 * embeddings declara su indisponibilidad nativa, así
 * que la recuperación corre su degradación léxica,
 * como en un aparato sin el JSI.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const world = vi.hoisted(() => ({
  ftsRows: [] as Record<string, unknown>[],
  updates: [] as { sql: string; params: unknown[] }[],
  reset() {
    this.ftsRows = [];
    this.updates = [];
  },
}));

vi.mock("./db", () => ({
  getDb: async () => ({
    getAllAsync: async (sql: string) =>
      sql.includes("chunks_fts") ? world.ftsRows : [],
    getFirstAsync: async () => null,
    runAsync: async (sql: string, params: unknown[] = []) => {
      world.updates.push({ sql, params });
    },
    execAsync: async () => {},
  }),
}));

vi.mock("./embed", () => ({
  embeddingEngine: {
    embedQueryTagged: async () => {
      throw new Error("native embedding unavailable");
    },
  },
}));

const packs = vi.hoisted(() => ({ options: undefined as { fits?: unknown } | undefined }));
vi.mock("./packs", () => ({
  searchPacks: async (_query: string, _vec: unknown, _limit: number, options: { fits?: unknown }) => {
    packs.options = options;
    return { lexical: [], semantic: [] };
  },
}));

import { fitsWithoutStandingOut } from "./guideFit";
import { retrieve } from "./retrieve";

function ftsRow(collectionId: string | null) {
  return {
    chunk_id: "c1",
    doc_id: "d1",
    title: "jarabe",
    body: "el jarabe se toma dos veces al día",
    collection_id: collectionId,
    collection_name: collectionId ? "Clínica" : null,
    rank: -1,
  };
}

beforeEach(() => world.reset());

describe("L-13 · retrieve toca las colecciones de los trozos que devuelve", () => {
  it("un trozo de una colección del usuario deja su fila tocada", async () => {
    world.ftsRows = [ftsRow("col-1")];
    const out = await retrieve("jarabe", 6);
    expect(out.length).toBeGreaterThanOrEqual(1);
    // El toque es en vuelo olvidado: se deja asentar.
    await new Promise((r) => setTimeout(r, 10));
    const touches = world.updates.filter((u) => u.sql.includes("last_accessed"));
    expect(touches.length).toBe(1);
    expect(touches[0].params).toContain("col-1");
  });

  it("un trozo del corpus integrado no toca ninguna fila", async () => {
    world.ftsRows = [ftsRow(null)];
    const out = await retrieve("jarabe", 6);
    expect(out.length).toBeGreaterThanOrEqual(1);
    await new Promise((r) => setTimeout(r, 10));
    expect(world.updates.filter((u) => u.sql.includes("last_accessed"))).toEqual([]);
  });
});

describe("L-16 · el trozo lleva el nombre de su colección", () => {
  it("la pata léxica estampa collectionName desde el join", async () => {
    world.ftsRows = [ftsRow("col-1")];
    const out = await retrieve("jarabe", 6);
    expect(out.length).toBeGreaterThanOrEqual(1);
    // Hoy el join trae el nombre y el mapeo lo suelta, como
    // soltaba el id hasta L-13: la cita no puede nombrar
    // su colección cuando dos títulos colisionan.
    expect((out[0] as { collectionName?: string }).collectionName).toBe("Clínica");
  });
});

describe("las guías que no destacan (guideFit.ts)", () => {
  it("la búsqueda le dice a los paquetes cuándo vale una", async () => {
    await retrieve("¿qué hago si alguien se atraganta?", 6);
    expect(packs.options?.fits).toBe(fitsWithoutStandingOut);
  });
});
