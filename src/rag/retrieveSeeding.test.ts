/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// La base falsa no devuelve filas: basta para fijar el ORDEN (la
// búsqueda no toca la base mientras la siembra está en vuelo).
const dbState = vi.hoisted(() => ({ getDbCalls: 0 }));
vi.mock("./db", () => ({
  getDb: async () => {
    dbState.getDbCalls++;
    return { getAllAsync: async () => [] };
  },
}));
vi.mock("./embed", () => ({
  embeddingEngine: {
    embedQueryTagged: async () => {
      throw new Error("native embedding unavailable");
    },
  },
}));
vi.mock("./packs", () => ({
  searchPacks: async () => ({ lexical: [], semantic: [] }),
}));
vi.mock("./docStorageBudget", () => ({
  touchCollectionLastAccessed: () => {},
}));

import { retrieve } from "./retrieve";
import { setSeedingInFlight } from "./seedFlight";

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  dbState.getDbCalls = 0;
  setSeedingInFlight(null);
});

describe("SP3-ARR-M1-N1: retrieve espera a la siembra en vuelo", () => {
  it("con la siembra en curso, la búsqueda no toca la base hasta que el vuelo termina", async () => {
    const flight = deferred();
    setSeedingInFlight(flight.promise);
    const pending = retrieve("¿qué es la fotosíntesis?");
    // Se deja correr todo lo que pueda correr sin que el vuelo acabe:
    // la búsqueda tiene que seguir esperando, sin haber abierto la base.
    await new Promise((r) => setTimeout(r, 20));
    expect(dbState.getDbCalls).toBe(0);
    flight.resolve();
    await expect(pending).resolves.toEqual([]);
    expect(dbState.getDbCalls).toBeGreaterThan(0);
  });

  it("si la siembra falla, la búsqueda sigue con lo que haya (no hereda el fallo)", async () => {
    const flight = deferred();
    setSeedingInFlight(flight.promise);
    const pending = retrieve("¿qué es la fotosíntesis?");
    flight.reject(new Error("siembra rota"));
    await expect(pending).resolves.toEqual([]);
    expect(dbState.getDbCalls).toBeGreaterThan(0);
  });

  it("sin siembra en vuelo, la búsqueda va directa a la base, como siempre", async () => {
    await expect(retrieve("¿qué es la fotosíntesis?")).resolves.toEqual([]);
    expect(dbState.getDbCalls).toBeGreaterThan(0);
  });
});
