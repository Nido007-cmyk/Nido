/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * settings.version.test.ts — L1 FORMAT VERSIONING CONTRACT (settings.json).
 *
 * - Cada escritura estampa format_version=1.
 * - La lectura exige la versión cuando está presente: major desconocido o
 *   valor corrupto nunca se interpreta (desde S16 no lanza: degrada a los
 *   defaults seguros, deja el fichero intacto y anota el marcador de
 *   versión para que la pantalla lo explique y ofrezca restablecer).
 * - Un fichero pre-versionado (sin format_version, instalaciones
 *   existentes) se acepta como v1 y se estampa en la próxima escritura.
 * - Claves desconocidas se siguen tolerando (spread sobre defaults).
 * - Fichero inexistente o JSON ilegible → defaults (comportamiento previo,
 *   sin cambios).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const fx = vi.hoisted(() => {
  const DOC = "file:///docs/";
  const files = new Map<string, string>();
  return {
    DOC,
    files,
    reset: () => files.clear(),
  };
});

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: fx.DOC,
  getInfoAsync: async (path: string) => ({ exists: fx.files.has(path) }),
  readAsStringAsync: async (path: string) => {
    const v = fx.files.get(path);
    if (v === undefined) throw new Error(`no existe: ${path}`);
    return v;
  },
  writeAsStringAsync: async (path: string, content: string) => {
    fx.files.set(path, content);
  },
  deleteAsync: async (path: string) => {
    fx.files.delete(path);
  },
}));

import {
  getThemePref,
  setThemePref,
  getLanguageId,
  clearSettings,
} from "./settings";

const SETTINGS_PATH = `${fx.DOC}settings.json`;

function writeRaw(content: string): void {
  fx.files.set(SETTINGS_PATH, content);
}

function readRaw(): unknown {
  return JSON.parse(fx.files.get(SETTINGS_PATH) ?? "null");
}

beforeEach(() => {
  fx.reset();
});

describe("settings.json version contract", () => {
  it("fichero inexistente → defaults", async () => {
    await expect(getThemePref()).resolves.toBe("system");
  });

  it("cada escritura estampa format_version=1", async () => {
    await setThemePref("nightgarden");
    expect(readRaw()).toMatchObject({ format_version: 1, themeId: "nightgarden" });
  });

  it("fichero pre-versionado (sin format_version) se acepta y se estampa al escribir", async () => {
    writeRaw(JSON.stringify({ themeId: "nightgarden", someFutureKey: "kept" }));
    // Claves desconocidas se toleran; la lectura no falla.
    await expect(getThemePref()).resolves.toBe("nightgarden");
    await setThemePref("daylight");
    expect(readRaw()).toMatchObject({ format_version: 1 });
  });

  it("format_version=1 se lee con normalidad", async () => {
    writeRaw(JSON.stringify({ format_version: 1, themeId: "nightgarden" }));
    await expect(getThemePref()).resolves.toBe("nightgarden");
  });

  it("format_version=2 (más nuevo): no se interpreta, degrada y deja el marcador (S16)", async () => {
    const raw = JSON.stringify({ format_version: 2, themeId: "nightgarden" });
    writeRaw(raw);
    await expect(getThemePref()).resolves.toBe("system");
    expect(fx.files.get(SETTINGS_PATH)).toBe(raw);
    expect(fx.files.has(`${fx.DOC}settings-version.json`)).toBe(true);
  });

  it("format_version corrupta: la misma forma (S16)", async () => {
    const raw = JSON.stringify({ format_version: "banana", themeId: "nightgarden" });
    writeRaw(raw);
    await expect(getThemePref()).resolves.toBe("system");
    expect(fx.files.get(SETTINGS_PATH)).toBe(raw);
    const rawNull = JSON.stringify({ format_version: null, themeId: "nightgarden" });
    writeRaw(rawNull);
    await expect(getLanguageId()).resolves.toBeTypeOf("string");
    expect(fx.files.get(SETTINGS_PATH)).toBe(rawNull);
  });

  it("JSON ilegible → defaults (sin cambios respecto a antes)", async () => {
    writeRaw("{no es json");
    await expect(getThemePref()).resolves.toBe("system");
  });

  it("clearSettings deja el fichero inexistente → defaults", async () => {
    await setThemePref("nightgarden");
    await clearSettings();
    await expect(getThemePref()).resolves.toBe("system");
  });
});
