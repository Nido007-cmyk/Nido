/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ROMPER Tanda F (resto) — escudo permanente de F6-7 (confirmado en
 * V-MEMORIA): `packImporter.ts` no llamaba nunca a
 * `getFreeDiskStorageAsync` (único control: 512 MB por fichero) y el
 * registro de importados no tenía tope. La importación manual pasa
 * ahora por la MISMA pre-vuelo de almacenamiento que la vía de
 * catálogo (`checkStorageForDownload`: reserva de la app + margen de
 * espacio libre) antes de copiar nada — de hecho, antes incluso de
 * hashear o de pedir el manifiesto. Esto completa EC-6 en su pata de
 * ficheros.
 *
 * Arnés ligero: el selector devuelve un pack pequeño y el resto de la
 * cadena está doblado; lo que se mide es DÓNDE se detiene el gesto.
 * Con disco insuficiente, el resultado es el rechazo nuevo sin tocar
 * nada más; con disco de sobra, el gesto sigue su camino de siempre
 * (aquí cae en «missing-manifest», la siguiente puerta).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  freeDisk: null as number | null,
  readCalls: 0,
}));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: async () => ({ exists: true, isDirectory: false, size: 10 * 1024 * 1024 }),
  getFreeDiskStorageAsync: async () => h.freeDisk,
  readAsStringAsync: async () => {
    h.readCalls++;
    return "";
  },
  writeAsStringAsync: async () => {},
  deleteAsync: async () => {},
  moveAsync: async () => {},
  makeDirectoryAsync: async () => {},
  readDirectoryAsync: async () => [],
}));

vi.mock("expo-document-picker", () => ({
  getDocumentAsync: async () => ({
    canceled: false,
    assets: [{ uri: "file:///cache/pack.sqlite", name: "pack.sqlite", size: 10 * 1024 * 1024 }],
  }),
}));

vi.mock("expo-sqlite", () => ({ openDatabaseAsync: async () => ({ closeAsync: async () => {} }) }));
vi.mock("../models/promoteVerified", () => ({ promoteVerified: async () => {} }));
vi.mock("../models/packImport", () => ({
  PACK_IMPORT_MAX_BYTES: 512 * 1024 * 1024,
  parsePackManifest: () => null,
  summarizePackMeta: () => null,
  validatePackSchema: () => false,
  verifyPackOrigin: () => ({ ok: false, reason: "not-signed-by-us" }),
}));
vi.mock("../models/modelTrust", () => ({
  ensureInstallReconciled: async () => {},
  packFileState: async () => null,
  sameSha: () => false,
  sha256OfFile: async () => {
    h.readCalls++;
    return "0".repeat(64);
  },
}));
vi.mock("../models/importedPacksRegistry", () => ({
  readImportedPacks: async () => ({}),
  writeImportedPacks: async () => {},
}));
vi.mock("../models/installState", () => ({
  clearInstallRecord: async () => {},
  recordInstall: async () => {},
}));
vi.mock("../models/manifest", () => ({
  CORPUS_CATALOG: [],
  STORAGE_BUDGET_BYTES: 50 * 1024 * 1024 * 1024,
}));
vi.mock("../rag/packs", () => ({ closePack: async () => {} }));
vi.mock("./pickedFileCleanup", () => ({ discardPickedFiles: async () => {} }));
vi.mock("../rag/vectorIndex", () => ({ deletePackIndexes: async () => {} }));

import { importPackFromFile } from "./packImporter";

beforeEach(() => {
  h.freeDisk = null;
  h.readCalls = 0;
});

describe("F6-7 · EC-6: la importación manual pre-vuela el almacenamiento", () => {
  it("con espacio libre insuficiente se rechaza ANTES de leer el fichero", async () => {
    // El pack son 10 MB, pero la pre-vuelo cobra además la reserva de
    // la app (1 GiB) y el margen (512 MiB): 100 MB libres no bastan.
    h.freeDisk = 100 * 1024 * 1024;
    const outcome = await importPackFromFile(async () => true);
    expect(outcome).toEqual({ status: "rejected", reason: "insufficient-storage" });
    expect(h.readCalls).toBe(0);
  });

  it("con espacio de sobra, la pre-vuelo pasa y el gesto sigue su camino", async () => {
    h.freeDisk = 20 * 1024 * 1024 * 1024;
    const outcome = await importPackFromFile(async () => true);
    // La siguiente puerta de siempre: sin manifiesto no se importa.
    expect(outcome).toEqual({ status: "rejected", reason: "missing-manifest" });
  });
});
