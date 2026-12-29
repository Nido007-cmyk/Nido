/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it, vi } from "vitest";
vi.mock("expo-file-system/legacy", () => ({ documentDirectory: "file:///d/", getInfoAsync: async () => ({ exists: false }) }));
import type { CatalogModel } from "../models/manifest";
import { MODEL_CATALOG } from "../models/manifest";
import { dedicatedMessages } from "./translate";
import { dropTranslator, installedTranslator, isTranslatorFile, loadTranslator, translatorAssets, type SwapEngine } from "./translatorModel";

const fake = (id: string, sizeBytes: number, over: Partial<CatalogModel> = {}): CatalogModel => ({ id, kind: "translator", label: id, filename: `models/${id}.gguf`, sizeBytes, sha256: "0", sourceUrl: "", license: "Apache-2.0", description: "", required: false, ...over });
const [big, small] = [fake("grande", 2), fake("chico", 1)];
const catalog = [small, ...MODEL_CATALOG.filter((m) => m.kind !== "translator"), big, fake("retirado", 9, { hidden: true })];

const engine = (filename: string | null, load = vi.fn(async () => {})) => ({ isLoaded: filename !== null, getModelInfo: () => (filename === null ? null : { filename }), load, unload: vi.fn(async () => {}) }) satisfies SwapEngine;

describe("translatorModel", () => {
  it("de los del catálogo, el primero descargado, empezando por el mejor; sin ninguno, null", async () => {
    expect(translatorAssets(catalog)).toEqual([big, small]);
    expect(await installedTranslator(async () => true, catalog)).toBe(big);
    expect(await installedTranslator(async (m) => m === small, catalog)).toBe(small);
    expect(await installedTranslator(async () => false, catalog)).toBeNull();
  });
  it("no lo carga dos veces; si no cabe, lo dice y no rompe", async () => {
    const same = engine(big.filename);
    expect(await loadTranslator(same, big)).toBe(true);
    expect(same.load).not.toHaveBeenCalled();
    const chat = engine("models/chat.gguf");
    expect(await loadTranslator(chat, big)).toBe(true);
    expect(chat.load).toHaveBeenCalledWith(big.filename);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await loadTranslator(engine(null, vi.fn(async () => { throw new Error("no cabe"); })), big)).toBe(false);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
  it("el chat no contesta con él: se reconoce por el fichero, y al salir no se descarga el del chat", async () => {
    expect(isTranslatorFile(big.filename, catalog)).toBe(true);
    expect(isTranslatorFile(MODEL_CATALOG.find((m) => m.kind === "llm")!.filename, catalog)).toBe(false);
    expect(isTranslatorFile(undefined, catalog)).toBe(false);
    const chat = engine(MODEL_CATALOG.find((m) => m.kind === "llm")!.filename);
    await dropTranslator(chat);
    expect(chat.unload).not.toHaveBeenCalled();
  });
  it("se le pide en un solo mensaje, sin instrucciones del sistema, con el texto entero al final", () => {
    const [only, ...rest] = dedicatedMessages("¿Cuánto le debo?", "en");
    expect(rest).toEqual([]);
    expect(only!.role).toBe("user");
    expect(only!.content).toMatch(/into English:\n/);
    expect(only!.content.endsWith("\n¿Cuánto le debo?")).toBe(true);
  });
});
