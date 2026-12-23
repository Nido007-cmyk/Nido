/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (PA19, paridad con NIDO PC): los respaldos no se
 * cruzan entre la PC y el móvil. Un respaldo de NIDO PC (marca «NID1»)
 * que llega a «Restaurar» en el teléfono se nombra como lo que es, en
 * lugar de «la clave de este teléfono no lo abre», y el texto señala la
 * memoria portable en los tres idiomas.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "/mock/",
  EncodingType: { UTF8: "utf8", Base64: "base64" },
  getInfoAsync: vi.fn(),
  readAsStringAsync: vi.fn(),
  readDirectoryAsync: vi.fn().mockResolvedValue([]),
}));
vi.mock("../privacy/keyManager", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../privacy/keyManager")>()),
  getDatabaseKeyHex: vi.fn().mockResolvedValue(null),
  applyDatabaseKey: vi.fn(),
}));

import * as FileSystem from "expo-file-system/legacy";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { restoreBackupWithKey, validateBackup } from "./backup";
import { BackupError } from "./backupErrors";

const info = FileSystem.getInfoAsync as unknown as ReturnType<typeof vi.fn>;
const read = FileSystem.readAsStringAsync as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  info.mockReset();
  read.mockReset();
  info.mockResolvedValue({ exists: true, size: 50_000 });
});

describe("PA19 · el respaldo de NIDO PC en el teléfono", () => {
  it("un fichero que empieza por «NID1» se rechaza como respaldo de NIDO PC", async () => {
    read.mockResolvedValue("TklEMQ==");
    const v = await validateBackup("/mock/nido-pc.nidobak");
    expect(v.valid).toBe(false);
    expect(v.reasonCode).toBe("fromComputer");
    expect(read).toHaveBeenCalledWith("/mock/nido-pc.nidobak", expect.objectContaining({ position: 0, length: 4 }));
  });

  it("otra cabecera sigue la validación de siempre y no se toma por respaldo de PC", async () => {
    read.mockResolvedValue("U1FMaQ==");
    const v = await validateBackup("/mock/nido_memory.db");
    expect(v.reasonCode).not.toBe("fromComputer");
  });

  it("si la cabecera no se puede leer, tampoco se toma por respaldo de PC", async () => {
    read.mockRejectedValue(new Error("sin lectura parcial"));
    const v = await validateBackup("/mock/nido_memory.db");
    expect(v.reasonCode).not.toBe("fromComputer");
  });

  it("«Restaurar con la clave del respaldo» también lo nombra, antes de pedir nada más", async () => {
    read.mockResolvedValue("TklEMQ==");
    const err = await restoreBackupWithKey("/mock/nido-pc.nidobak", "a".repeat(64)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BackupError);
    expect((err as BackupError).code).toBe("invalid");
    expect((err as BackupError).detail).toBe("fromComputer");
  });

  it("el motivo se explica en es, en y pt y señala la memoria portable", () => {
    for (const loc of [es, en, pt]) {
      const text = (loc as { backup: { invalidReasons: Record<string, string> } }).backup.invalidReasons.fromComputer;
      expect(text).toMatch(/NIDO PC/);
      expect(text).toMatch(/portable|portátil/i);
    }
  });
});
