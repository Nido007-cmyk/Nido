/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const fs = vi.hoisted(() => ({ deleted: [] as string[], fail: false }));
vi.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "file:///data/user/0/app/cache/",
  deleteAsync: async (uri: string) => {
    if (fs.fail) throw new Error("io");
    fs.deleted.push(uri);
  },
}));

import { discardPickedFiles, isPickerCopy, purgePickerCache } from "./pickedFileCleanup";

const DIR = "file:///data/user/0/app/cache/DocumentPicker/";

beforeEach(() => {
  fs.deleted = [];
  fs.fail = false;
});

describe("auditoría 2026-12-15 (MS3): copias en claro del selector de archivos", () => {
  it("borra solo las copias del selector, nunca otros archivos", async () => {
    await discardPickedFiles([
      `${DIR}abc/informe.pdf`,
      "file:///data/user/0/app/files/nido.db",
      `${DIR}../files/nido.db`,
      undefined,
      null,
    ]);
    expect(fs.deleted).toEqual([`${DIR}abc/informe.pdf`]);
  });

  it("isPickerCopy reconoce la carpeta del selector", () => {
    expect(isPickerCopy(`${DIR}x.txt`)).toBe(true);
    expect(isPickerCopy("content://com.android.providers/doc/1")).toBe(false);
  });

  it("el arranque vacía la carpeta entera", async () => {
    await purgePickerCache();
    expect(fs.deleted).toEqual([DIR]);
  });

  it("un fallo al borrar no lanza", async () => {
    fs.fail = true;
    await expect(discardPickedFiles([`${DIR}a`])).resolves.toBeUndefined();
    await expect(purgePickerCache()).resolves.toBeUndefined();
  });
});
