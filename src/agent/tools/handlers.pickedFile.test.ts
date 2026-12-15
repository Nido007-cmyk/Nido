/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MS3): read_picked_file borra la copia en claro que
 * deja el selector de archivos, tanto si la lee como si la rechaza.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
});

const s = vi.hoisted(() => ({
  CACHE: "file:///data/app/cache/",
  deleted: [] as string[],
  asset: null as null | { uri: string; name: string; size: number },
  bytes: new Uint8Array(),
}));

vi.mock("expo-document-picker", () => ({
  getDocumentAsync: async () => ({ canceled: false, assets: [s.asset] }),
}));
vi.mock("expo-file-system", () => ({
  File: class {
    async arrayBuffer() {
      return s.bytes.buffer;
    }
  },
}));
vi.mock("expo-file-system/legacy", () => ({
  cacheDirectory: s.CACHE,
  deleteAsync: async (uri: string) => {
    s.deleted.push(uri);
  },
}));
vi.mock("expo-sqlite", () => ({}));
vi.mock("expo-contacts", () => ({}));
vi.mock("expo-calendar", () => ({}));
vi.mock("react-native", () => ({ Linking: { openURL: vi.fn() }, Platform: { OS: "android" } }));

import { buildToolHandlers } from "./handlers";

const URI = "file:///data/app/cache/DocumentPicker/abc/notas.txt";

beforeEach(() => {
  s.deleted = [];
});

describe("read_picked_file y la copia del selector", () => {
  it("lee el archivo y después borra la copia", async () => {
    s.asset = { uri: URI, name: "notas.txt", size: 5 };
    s.bytes = new TextEncoder().encode("hola!");
    const out = await buildToolHandlers().read_picked_file({});
    expect(out).toContain("hola!");
    expect(s.deleted).toEqual([URI]);
  });

  it("si el archivo es demasiado grande, también borra la copia", async () => {
    s.asset = { uri: URI, name: "grande.txt", size: 10 * 1024 * 1024 };
    const out = await buildToolHandlers().read_picked_file({});
    expect(out).toContain("200 KB");
    expect(s.deleted).toEqual([URI]);
  });
});
