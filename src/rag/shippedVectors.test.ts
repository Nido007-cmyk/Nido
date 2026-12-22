/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/// <reference types="node" />
import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fx = vi.hoisted(() => ({ dir: "", missing: false }));
vi.mock("expo-file-system/legacy", () => ({
  get cacheDirectory() {
    return `${fx.dir}/`;
  },
  deleteAsync: async (p: string) => rmSync(p, { force: true }),
}));
vi.mock("expo-file-system", () => ({
  File: class {
    constructor(private uri: string) {}
    bytes = async () => new Uint8Array(readFileSync(this.uri));
  },
}));
vi.mock("bundled-assets", () => ({
  copyBundledAssetToFile: async (asset: string, dest: string) => {
    if (fx.missing) throw new Error("no está en el APK");
    copyFileSync(join("assets/corpus", asset), dest);
  },
}));

import index from "../../assets/corpus/vectors/index.json";
import { MODEL_CATALOG } from "../models/manifest";
import { corpora, textsDigest } from "../../scripts/build-corpus-vectors.mjs";
import { loadShippedVectors, SHIPPED_VECTORS_ID } from "./shippedVectors";

const E5 = "802c868f57ccddd2e0c80645c3db1cb96a1aa50986a057cbaee2526f6e474cde";
beforeEach(() => {
  fx.dir = mkdtempSync(join(tmpdir(), "vectores-"));
  fx.missing = false;
});

describe("los vectores que trae la app", () => {
  it("son de los textos de ESTA versión: si cambia uno, hay que volver a calcularlos (rama vectores/**)", () => {
    const now = Object.fromEntries(Object.entries(corpora()).map(([pack, docs]) => [pack, { count: docs.length, texts: textsDigest(docs) }]));
    expect(index.packs).toEqual(now);
  });

  it("los hay para los dos modelos de búsqueda del catálogo, enteros y sin tocar", () => {
    const models = MODEL_CATALOG.filter((m) => m.kind === "embedding").map((m) => m.sha256);
    expect(Object.keys(index.models).sort()).toEqual(models.sort());
    const names = Object.keys(index.packs).flatMap((p) => Object.values(index.models).map((m) => `${p}.${m}.i8`));
    expect(Object.keys(index.files).sort()).toEqual(names.sort());
    for (const [name, sha] of Object.entries(index.files)) {
      const file = join("assets/corpus/vectors", name);
      const pack = name.slice(0, name.indexOf("."));
      expect(statSync(file).size).toBe((index.packs as Record<string, { count: number }>)[pack].count * index.dims);
      expect(createHash("sha256").update(readFileSync(file)).digest("hex")).toBe(sha);
    }
  });

  it("cada texto tiene el suyo: ninguno vacío ni repetido de su vecino", () => {
    for (const name of Object.keys(index.files)) {
      const all = readFileSync(join("assets/corpus/vectors", name));
      let before = "";
      for (let i = 0; i < all.length; i += index.dims) {
        const v = all.subarray(i, i + index.dims);
        const key = v.toString("latin1");
        expect(v.some((b) => b !== 0)).toBe(true);
        expect(key).not.toBe(before);
        before = key;
      }
    }
  });

  it("carga el del puesto pedido, y no deja la copia en el teléfono", async () => {
    const at = await loadShippedVectors("base", E5);
    const file = readFileSync("assets/corpus/vectors/base.e5.i8");
    expect(Buffer.from(at!(2)).equals(file.subarray(2 * 384, 3 * 384))).toBe(true);
    expect(() => statSync(join(fx.dir, "base.e5.i8"))).toThrow();
    expect(SHIPPED_VECTORS_ID).toMatch(/^[0-9a-f]{12}$/);
  });

  it("sin archivo, con otro modelo o con otro conjunto: null, y los calcula el teléfono", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await loadShippedVectors("base", "otro")).toBeNull();
    expect(await loadShippedVectors("wiki-vital5", E5)).toBeNull();
    expect(await loadShippedVectors("base", null)).toBeNull();
    fx.missing = true;
    expect(await loadShippedVectors("base", E5)).toBeNull();
    warn.mockRestore();
  });
});
