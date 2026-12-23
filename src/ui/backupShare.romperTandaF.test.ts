/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ROMPER Tanda F (resto) — escudo permanente de F6-2, lado de quien
 * recoge: un fichero con nombre de respaldo pero inválido (truncado
 * por una muerte del proceso, manipulado…) NO se comparte como válido
 * ni se guarda en carpeta, y la fecha de bóveda (D9) solo se registra
 * tras validar. Antes `shareBackupFile` empaquetaba sin validar y
 * `saveBackupToFolder` registraba la fecha tras copiar lo que hubiera.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const W = vi.hoisted(() => ({
  valid: true,
  bundleSpy: vi.fn(async (uri: string) => `${uri}.bundle`),
  shareSpy: vi.fn(async (_uri: string) => {}),
  recordSpy: vi.fn(async () => {}),
  requestPermsSpy: vi.fn(async () => ({ granted: true, directoryUri: "content://tree/downloads" })),
}));

vi.mock("expo-sharing", () => ({
  isAvailableAsync: vi.fn(async () => true),
  shareAsync: (uri: string) => W.shareSpy(uri),
}));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  readDirectoryAsync: async () => [],
  deleteAsync: async () => {},
  getInfoAsync: async () => ({ exists: true }),
  readAsStringAsync: async () => "BASE64",
  writeAsStringAsync: async () => {},
  StorageAccessFramework: {
    getUriForDirectoryInRoot: (folder: string) => `tree:${folder}`,
    requestDirectoryPermissionsAsync: () => W.requestPermsSpy(),
    createFileAsync: async (_dir: string, name: string) => `content://tree/downloads/${name}`,
  },
  EncodingType: { Base64: "base64", UTF8: "utf8" },
}));

vi.mock("../security/backup", () => ({
  createBackup: vi.fn(async () => {}),
  exportDatabaseKey: vi.fn(async () => "la-clave"),
  createPortableBundle: (uri: string) => W.bundleSpy(uri),
  writePortableBundle: vi.fn(async () => {}),
  validateBackup: vi.fn(async () =>
    W.valid ? { valid: true } : { valid: false, reason: "corrupto", reasonCode: "corrupt" }
  ),
  knowledgeBackupUriFor: (uri: string) =>
    /\.db$/.test(uri) ? uri.replace(/\.db$/, ".knowledge.db") : `${uri}.knowledge.db`,
}));

vi.mock("../security/backupErrors", () => ({
  BackupError: class BackupError extends Error {
    constructor(
      public code: string,
      message: string,
      public reasonCode?: string
    ) {
      super(message);
      this.name = "BackupError";
    }
  },
}));

vi.mock("../security/vaultBackupGate", () => ({
  recordBackupMade: () => W.recordSpy(),
}));

vi.mock("../security/biometricGate", () => ({
  unlockForSecret: vi.fn(async () => "unlocked"),
}));

import { saveBackupToFolder, shareBackupFile } from "./backupShare";

const SRC = "file:///docs/nido-backup-2026-12-21T00-00-00.db";

beforeEach(() => {
  vi.clearAllMocks();
  W.valid = true;
});

describe("F6-2 · quien recoge valida antes de compartir o guardar", () => {
  it("un respaldo inválido no se comparte: el bundle ni se crea", async () => {
    W.valid = false;
    await expect(shareBackupFile(SRC)).rejects.toMatchObject({ code: "invalid" });
    expect(W.bundleSpy).not.toHaveBeenCalled();
    expect(W.shareSpy).not.toHaveBeenCalled();
  });

  it("un respaldo inválido no se guarda en carpeta ni registra fecha de bóveda", async () => {
    W.valid = false;
    await expect(saveBackupToFolder(SRC)).rejects.toMatchObject({ code: "invalid" });
    expect(W.requestPermsSpy).not.toHaveBeenCalled();
    expect(W.recordSpy).not.toHaveBeenCalled();
  });

  it("un respaldo válido se comparte y se guarda como siempre, con su fecha", async () => {
    await shareBackupFile(SRC);
    expect(W.bundleSpy).toHaveBeenCalledWith(SRC);
    expect(W.shareSpy).toHaveBeenCalled();
    const copied = await saveBackupToFolder(SRC);
    expect(copied).not.toBeNull();
    expect(W.recordSpy).toHaveBeenCalledTimes(1);
  });
});
