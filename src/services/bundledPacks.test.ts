/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const disk = new Set<string>();
const broken = new Set<string>();
const log: string[] = [];
let embedding: string | null = null;
vi.mock("../i18n", () => ({ default: { language: "en" } }));
vi.mock("../models/settings", () => ({ getActiveModelId: async () => embedding }));
vi.mock("../rag/packs", () => ({ closeAllPacks: async () => void log.push("cierra") }));
vi.mock("../models/ModelManager", () => ({
  ModelManager: class {
    async installBundled(a: { id: string }) {
      if (broken.has(a.id)) throw new Error("no cabe");
      disk.add(a.id);
    }
    async statusOf(a: { id: string }) {
      return { present: disk.has(a.id) };
    }
    async deleteModel(a: { id: string }) {
      log.push(`borra ${a.id}`);
      disk.delete(a.id);
    }
  },
}));
import { BUNDLED_PACK_BASE_IDS, bundledPacksFailed } from "../models/firstRunPacks";

const BGE = "bge-small-en-v1.5-q8";
const E5 = "multilingual-e5-small-q8";
let ensure: () => Promise<void>;

beforeEach(async () => {
  disk.clear();
  broken.clear();
  log.length = 0;
  embedding = null;
  vi.resetModules();
  ensure = (await import("./bundledPacks")).ensureBundledPacks;
});

describe("las guías del APK van en la variante del buscador en uso", () => {
  it("teléfono en inglés y NIDO en español: al elegir el buscador se cambian, y no queda la otra copia", async () => {
    await ensure(); // el arranque: aún no se ha elegido nada
    expect([...disk]).toEqual([...BUNDLED_PACK_BASE_IDS]);
    embedding = E5; // el asistente, o la instalación por USB
    await ensure(); // al llegar al chat
    expect([...disk].sort()).toEqual(BUNDLED_PACK_BASE_IDS.map((b) => `${b}-e5`).sort());
    expect(log[0]).toBe("cierra"); // antes de borrar, cerrada
    expect(log.filter((l) => l.startsWith("borra"))).toHaveLength(BUNDLED_PACK_BASE_IDS.length);
  });

  it("si una no se puede poner, su otra copia no se borra, y se vuelve a intentar", async () => {
    embedding = BGE;
    await ensure();
    embedding = E5;
    broken.add("nido-esencial-e5");
    await ensure();
    expect(disk.has("nido-esencial")).toBe(true);
    expect(disk.has("nido-local")).toBe(false);
    broken.clear();
    await ensure();
    expect(disk.has("nido-esencial-e5")).toBe(true);
    expect(disk.has("nido-esencial")).toBe(false);
  });

  it("ya puestas, no toca nada; dos a la vez van en fila", async () => {
    embedding = E5;
    await Promise.all([ensure(), ensure()]);
    disk.delete("nido-local-e5"); // si volviera a mirar, la repondría
    await ensure();
    expect(disk.has("nido-local-e5")).toBe(false);
    expect(log).toEqual([]);
    expect(bundledPacksFailed()).toBe(false);
  });
});
