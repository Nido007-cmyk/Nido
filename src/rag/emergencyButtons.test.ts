/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Los botones de la pestaña Emergencia abren su guía en el idioma de la persona,
 * con el paquete que viaja en la app. La misma clave está una vez en cada idioma,
 * y hasta la 0.1.156 se abría la primera fila, que es la inglesa.
 */
import { basename, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { QUICK_GUIDES } from "../ui/emergency/quickGuides";
import { guideTitleOf } from "./packSource";

const world = vi.hoisted(() => ({ journal: "", files: new Map<string, number>() }));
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
vi.mock("./retrieve", () => ({ retrieve: async () => [], activeRetrievalProfile: () => null }));
vi.mock("../services/packImporter", () => ({ verifiedImportedPacks: async () => new Map() }));
vi.mock("./vectorIndex", () => ({ releaseAllIndexes: () => {}, packIndexIfReady: async () => null, searchPackIndex: async () => null }));

let answerFromGuideKey: typeof import("./guideAnswerRun").answerFromGuideKey;
beforeAll(async () => {
  const { CORPUS_CATALOG } = await import("../models/manifest");
  const entry = CORPUS_CATALOG.find((c) => c.id === "nido-esencial-e5")!;
  world.files.set(basename(entry.filename), entry.sizeBytes);
  world.journal = JSON.stringify({
    version: 1,
    records: { [entry.id]: { assetId: entry.id, status: "installed", sizeBytes: entry.sizeBytes, sha256: entry.sha256, mtimeMs: 4242 * 1000, updatedAt: 1 } },
  });
  ({ answerFromGuideKey } = await import("./guideAnswerRun"));
});

describe("los seis botones de Emergencia", () => {
  it.each(["es", "en", "pt"] as const)("abren su guía en %s", async (lang) => {
    const db = new DatabaseSync(PACK, { readOnly: true });
    const titles = new Map((db.prepare("SELECT key, title FROM guides WHERE lang = ?").all(lang) as Array<{ key: string; title: string }>).map((r) => [r.key, r.title]));
    db.close();
    expect(QUICK_GUIDES).toHaveLength(6);
    for (const { guideKey } of QUICK_GUIDES) {
      const answer = await answerFromGuideKey(guideKey, lang);
      expect(guideTitleOf(answer?.chunks[0]?.title ?? ""), guideKey).toBe(titles.get(guideKey));
      expect(answer?.text, guideKey).toContain(titles.get(guideKey));
    }
  });
});
