/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * D-17 (auditoría 2026-12-23, estaba a medias): un pack importado a mano con
 * un nombre como «pack #1.sqlite» se guardaba donde dice packFileUri (nombre
 * codificado), pero packs.ts:openPack y modelTrust.packFileState lo buscaban
 * con el nombre crudo. El nativo legacy hace Uri.parse(uri).path, que corta
 * en '#': miraban «corpus/pack » y el pack salía en la lista pero nunca se
 * abría ni contaba como verificado.
 *
 * El doble de expo-file-system/legacy aplica la regla del nativo: la ruta es
 * el path decodificado de la URI (sin fragmento ni query).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const files = new Map<string, string>();
const toPath = (uri: string) => decodeURIComponent(new URL(uri).pathname);
const opened: string[] = [];

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: vi.fn(async (uri: string) => {
    const b = files.get(toPath(uri));
    return b !== undefined ? { exists: true, isDirectory: false, size: b.length, modificationTime: 1 } : { exists: false, isDirectory: false };
  }),
  readAsStringAsync: vi.fn(async (uri: string) => {
    const b = files.get(toPath(uri));
    if (b === undefined) throw new Error("not found " + toPath(uri));
    return b;
  }),
  writeAsStringAsync: vi.fn(async (uri: string, t: string) => void files.set(toPath(uri), t)),
  deleteAsync: vi.fn(async (uri: string) => void files.delete(toPath(uri))),
  moveAsync: vi.fn(async ({ from, to }: { from: string; to: string }) => {
    const b = files.get(toPath(from));
    if (b === undefined) throw new Error("not found " + toPath(from));
    files.delete(toPath(from));
    files.set(toPath(to), b);
  }),
  makeDirectoryAsync: vi.fn(async () => {}),
  readDirectoryAsync: vi.fn(async (uri: string) => {
    const dir = toPath(uri);
    return [...files.keys()].filter((p) => p.startsWith(dir) && !p.slice(dir.length).includes("/")).map((p) => p.slice(dir.length));
  }),
}));

// Una base de pack mínima: formato v2 con una guía.
vi.mock("../utils/openSqlite", () => ({
  openSqlite: vi.fn(async (path: string) => {
    opened.push(path);
    if (!files.has(path)) throw new Error(`no such file ${path}`);
    return {
      getAllAsync: async (sql: string) => {
        if (/FROM meta/.test(sql)) return [{ key: "format", value: "nido-knowledge-pack" }, { key: "formatVersion", value: "2" }];
        if (/FROM guides/.test(sql)) return [{ id: 1, key: "quemaduras", lang: "es", title: "Quemaduras", category: "", region: "", sources: "", verified: 1 }];
        return [];
      },
      getFirstAsync: async () => ({ n: 1 }),
      closeAsync: async () => {},
    };
  }),
}));

import { packFileUri } from "../services/packImporter";
import { knowledgePacks, listPackGuides, closeAllPacks } from "./packs";
import { assetPath, packFileState, fileUriToPath } from "../models/modelTrust";
import { indexUriFor } from "./vectorIndex";
import { MODEL_CATALOG, CORPUS_CATALOG } from "../models/manifest";
import { recordInstall } from "../models/installState";

const NAME = "pack #1.sqlite";
const BODY = "x".repeat(4096);

beforeEach(async () => {
  await closeAllPacks();
  files.clear();
  opened.length = 0;
  files.set(
    "/docs/corpus/imported-packs.json",
    JSON.stringify({
      version: 1,
      packs: { [NAME]: { origin: "local", sha256: "a".repeat(64), sizeBytes: BODY.length, name: "Mi guía", importedAt: "2026-12-23" } },
    }),
  );
  // Donde la importación lo deja (promoteVerified a packFileUri):
  files.set(toPath(packFileUri(NAME)), BODY);
  // Verificado al importarlo: el diario lo ata a su tamaño y su mtime.
  await recordInstall("local-pack #1", { status: "installed", sizeBytes: BODY.length, sha256: "a".repeat(64), mtimeMs: 1000 });
});

describe("D-17: un pack importado con '#' en el nombre se abre", () => {
  it("packFileUri, assetPath y packFileState nombran el mismo fichero", async () => {
    expect(toPath(packFileUri(NAME))).toBe("/docs/corpus/pack #1.sqlite");
    const model = (await knowledgePacks()).find((m) => m.id === "local-pack #1")!;
    expect(model).toBeTruthy();
    expect(assetPath(model)).toBe(packFileUri(NAME));
    expect(toPath(assetPath(model))).toBe("/docs/corpus/pack #1.sqlite");
    expect(await packFileState(model)).toBe("current");
  });

  it("openPack lo abre por su ruta de disco y el lector ve sus guías", async () => {
    const guides = await listPackGuides("local-pack #1");
    expect(opened).toEqual(["/docs/corpus/pack #1.sqlite"]);
    expect(guides.map((g) => g.key)).toEqual(["quemaduras"]);
  });

  it("el índice de vectores del pack vive junto a él con el mismo nombre", async () => {
    const model = (await knowledgePacks()).find((m) => m.id === "local-pack #1")!;
    const uri = indexUriFor(model, BODY.length);
    // Lo que ve getInfoAsync y lo que recibe el nativo: la misma ruta.
    expect(toPath(uri)).toMatch(/^\/docs\/corpus\/pack #1\.[0-9a-z]+\.nvi$/);
    expect(fileUriToPath(uri)).toBe(toPath(uri));
  });

  it("las rutas del catálogo no cambian: sus nombres se codifican a sí mismos", () => {
    for (const m of [...MODEL_CATALOG, ...CORPUS_CATALOG]) {
      expect(assetPath(m)).toBe(`file:///docs/${m.filename}`);
    }
  });
});
