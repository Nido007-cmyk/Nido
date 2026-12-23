/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// TESTFIX-2026-10-08 (Fix 6): el share sheet debe invocarse con el URI
// correcto del archivo del backup.
const shareAsync = vi.fn();
const isAvailableAsync = vi.fn();
const requestDirectoryPermissionsAsync = vi.fn();
const createFileAsync = vi.fn();
const getInfoAsync = vi.fn();
const readAsStringAsync = vi.fn();
const writeAsStringAsync = vi.fn();
const deleteAsync = vi.fn(async (..._args: unknown[]) => {});
const writePortableBundleSpy = vi.fn(async (..._args: unknown[]) => {});

vi.mock("expo-sharing", () => ({
  isAvailableAsync: (...args: unknown[]) => isAvailableAsync(...args),
  shareAsync: (...args: unknown[]) => shareAsync(...args),
}));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///data/user/0/team.nido.app/files/",
  readDirectoryAsync: async () => [
    "nido-backup-2026-10-08T01-00-00.db",
    "nido-backup-2026-10-09T01-01-29.db",
    "other-file.txt",
  ],
  StorageAccessFramework: {
    getUriForDirectoryInRoot: (folder: string) => `tree:${folder}`,
    requestDirectoryPermissionsAsync: (...args: unknown[]) =>
      requestDirectoryPermissionsAsync(...args),
    createFileAsync: (...args: unknown[]) => createFileAsync(...args),
  },
  getInfoAsync: (...args: unknown[]) => getInfoAsync(...args),
  readAsStringAsync: (...args: unknown[]) => readAsStringAsync(...args),
  writeAsStringAsync: (...args: unknown[]) => writeAsStringAsync(...args),
  deleteAsync: (...args: unknown[]) => deleteAsync(...args),
  EncodingType: { Base64: "base64", UTF8: "utf8" },
}));

vi.mock("../security/backup", () => ({
  writePortableBundle: (...args: unknown[]) => writePortableBundleSpy(...args),
  validateBackup: vi.fn(async () => ({ valid: true })),
  createBackup: vi.fn(),
  exportDatabaseKey: vi.fn(async () => "test-key"),
  createPortableBundle: vi.fn(async (uri: string) => uri.replace(/\.db$/, ".nidobackup.json")),
  // La función real está fijada en backup.test.ts (A2): "X.db" ->
  // "X.knowledge.db". Aquí se reproduce su contrato para probar que
  // backupShare la usa en vez de concatenar el nombre a mano.
  knowledgeBackupUriFor: (uri: string) =>
    /\.db$/.test(uri) ? uri.replace(/\.db$/, ".knowledge.db") : `${uri}.knowledge.db`,
}));

const recordBackupMadeSpy = vi.fn(async (..._args: unknown[]) => {});
vi.mock("../security/vaultBackupGate", () => ({
  recordBackupMade: (...args: unknown[]) => recordBackupMadeSpy(...args),
}));

import { shareBackupFile, findLatestBackup, saveBackupToFolder } from "./backupShare";

describe("backupShare (Fix 6)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shareBackupFile invoca el share sheet con el URI del archivo", async () => {
    isAvailableAsync.mockResolvedValue(true);
    shareAsync.mockResolvedValue(undefined);
    const path = "file:///data/user/0/team.nido.app/files/nido-backup-2026-10-09T01-01-29.db";
    await shareBackupFile(path);
    expect(isAvailableAsync).toHaveBeenCalled();
    expect(shareAsync).toHaveBeenCalledTimes(1);
    // FIX 2026-10-09 (CR-1): ahora comparte el bundle, no el .db directo.
    expect(shareAsync).toHaveBeenCalledWith(path.replace(/\.db$/, ".nidobackup.json"));
  });

  it("shareBackupFile lanza si el compartido no está disponible", async () => {
    isAvailableAsync.mockResolvedValue(false);
    await expect(
      shareBackupFile("file:///x.db")
    ).rejects.toThrow("sharing-unavailable");
    expect(shareAsync).not.toHaveBeenCalled();
  });

  it("findLatestBackup devuelve el backup más reciente", async () => {
    const latest = await findLatestBackup();
    expect(latest).toBe(
      "file:///data/user/0/team.nido.app/files/nido-backup-2026-10-09T01-01-29.db"
    );
  });
});

describe("saveBackupToFolder (guardar en carpeta, 2026-10-12)", () => {
  const src = "file:///data/user/0/team.nido.app/files/nido-backup-2026-10-09T01-01-29.db";

  beforeEach(() => {
    vi.clearAllMocks();
    requestDirectoryPermissionsAsync.mockResolvedValue({
      granted: true,
      directoryUri: "content://tree/downloads",
    });
    createFileAsync.mockImplementation(
      async (_dir: string, fileName: string) => `content://tree/downloads/${fileName}`
    );
    readAsStringAsync.mockResolvedValue("BASE64DATA");
    writeAsStringAsync.mockResolvedValue(undefined);
  });

  // N-02 (2026-12-21): estas pruebas consagraban tres ficheros sueltos.
  // La restauración solo deja elegir uno, así que los documentos se
  // quedaban fuera; ahora sale un respaldo portable con todo dentro.
  it("guarda UN respaldo portable con todo dentro, escrito por bloques", async () => {
    const copied = await saveBackupToFolder(src);
    expect(copied).toEqual(["nido-backup-2026-10-09T01-01-29.nidobackup.json"]);
    expect(writePortableBundleSpy).toHaveBeenCalledTimes(1);
    expect(writePortableBundleSpy).toHaveBeenCalledWith(
      src,
      "content://tree/downloads/nido-backup-2026-10-09T01-01-29.nidobackup.json",
      false,
    );
    // Ningún fichero se lee ni se escribe entero en memoria.
    expect(readAsStringAsync).not.toHaveBeenCalled();
    expect(writeAsStringAsync).not.toHaveBeenCalled();
  });

  it("si la escritura falla, quita el fichero a medias y no registra la fecha", async () => {
    writePortableBundleSpy.mockRejectedValueOnce(new Error("ENOSPC"));
    await expect(saveBackupToFolder(src)).rejects.toThrow("ENOSPC");
    expect(deleteAsync).toHaveBeenCalledWith(
      "content://tree/downloads/nido-backup-2026-10-09T01-01-29.nidobackup.json",
      { idempotent: true },
    );
    expect(recordBackupMadeSpy).not.toHaveBeenCalled();
  });

  it("F3-09: registrar la fecha de la puerta D9 solo cuando el guardado termina", async () => {
    getInfoAsync.mockResolvedValue({ exists: false });
    await saveBackupToFolder(src);
    expect(recordBackupMadeSpy).toHaveBeenCalledTimes(1);
  });

  it("devuelve null sin copiar nada si no se concede el permiso", async () => {
    requestDirectoryPermissionsAsync.mockResolvedValue({ granted: false });
    const copied = await saveBackupToFolder(src);
    expect(copied).toBeNull();
    expect(createFileAsync).not.toHaveBeenCalled();
    expect(writeAsStringAsync).not.toHaveBeenCalled();
    // F3-09: un guardado cancelado no alimenta la puerta D9.
    expect(recordBackupMadeSpy).not.toHaveBeenCalled();
  });
});
