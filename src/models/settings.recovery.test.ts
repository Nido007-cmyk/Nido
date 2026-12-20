/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría completa 2026-10-31 (F3-10): un settings.json corrupto
// degradaba a valores de fábrica en silencio, y entre lo que vuelve
// a su valor por defecto hay ajustes de seguridad (herramientas
// apagadas). Ahora la lectura que degrada deja un marcador durable
// y la pantalla principal lo consume una sola vez para avisar.
// Estas pruebas fijan el canal: marcador solo si el fichero existía
// y no se pudo leer; consumo único; un fichero sano no marca nada.

import { describe, it, expect, vi, beforeEach } from "vitest";

const fx = vi.hoisted(() => {
  const DOC = "file:///docs/";
  const files = new Map<string, string>();
  // L-24 (G-6): la comprobación de existencia misma puede morir.
  const knobs = { failInfo: false };
  return {
    DOC,
    files,
    knobs,
    reset: () => {
      files.clear();
      knobs.failInfo = false;
    },
  };
});

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: fx.DOC,
  getInfoAsync: async (path: string) => {
    if (fx.knobs.failInfo) throw new Error("la comprobación murió (sonda G-6)");
    return { exists: fx.files.has(path) };
  },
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
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    fx.files.set(to, fx.files.get(from) ?? "");
    fx.files.delete(from);
  },
}));

import { clearSettings, getActiveModelId, setActiveModelId, takeSettingsRecoveryNotice, takeSettingsVersionNotice } from "./settings";

const SETTINGS = `${fx.DOC}settings.json`;
const MARKER = `${fx.DOC}settings-recovered.json`;
const VERSION_MARKER = `${fx.DOC}settings-version.json`;

describe("aviso de ajustes restablecidos (F3-10)", () => {
  beforeEach(() => fx.reset());

  it("un settings.json corrupto degrada y deja el marcador con fecha", async () => {
    fx.files.set(SETTINGS, "{esto no es json");
    expect(await getActiveModelId("llm")).toBeNull();
    expect(fx.files.has(MARKER)).toBe(true);
    const marker = JSON.parse(fx.files.get(MARKER) ?? "{}") as { at?: string };
    expect(typeof marker.at).toBe("string");
    expect(marker.at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("sin fichero no hay marcador: la primera vez no es una avería", async () => {
    await getActiveModelId("llm");
    expect(fx.files.has(MARKER)).toBe(false);
  });

  it("un fichero sano no marca nada", async () => {
    fx.files.set(SETTINGS, JSON.stringify({ activeModelId: { llm: "m1" } }));
    expect(await getActiveModelId("llm")).toBe("m1");
    expect(fx.files.has(MARKER)).toBe(false);
  });

  it("el aviso se consume una sola vez", async () => {
    fx.files.set(SETTINGS, "{roto");
    await getActiveModelId("llm");
    const first = await takeSettingsRecoveryNotice();
    expect(typeof first).toBe("string");
    expect(fx.files.has(MARKER)).toBe(false);
    expect(await takeSettingsRecoveryNotice()).toBeNull();
  });

  it("sin marcador, el consumo devuelve null", async () => {
    expect(await takeSettingsRecoveryNotice()).toBeNull();
  });

  it("L-24 (G-6), sucesión H-1: si la comprobación de existencia muere, degrada SIN marcador, nunca como fresco", async () => {
    // L-24 fijó esta muerte degradando CON marcador: su peligro era
    // que una mutación posterior sobrescribiera un fichero real con
    // defaults sin rastro, y el marcador era el rastro. La cura de
    // H-1 (auditoría de Claude sobre la 0.1.141) cierra ese peligro
    // de forma más fuerte: con la lectura muerta por E/S (salud
    // «io», el contenido no se juzgó) la mutación aborta sin
    // escribir, así que el fichero no se puede pisar y el marcador
    // sobra — y mentiría: afirmaría un daño que no se sabe si
    // existe. Lo servido no cambia: defaults degradados, falla
    // cerrado, nunca «fresco». La batería de H-1
    // (settings.ioFailure.test.ts) fija el aborto de la mutación.
    fx.files.set(SETTINGS, JSON.stringify({ activeModelId: { llm: "m1" } }));
    fx.knobs.failInfo = true;
    expect(await getActiveModelId("llm")).toBeNull();
    expect(fx.files.has(MARKER)).toBe(false);
  });

  it("L-24 (G-6): un JSON que no es un objeto (un número) degrada con marcador, sin objeto sustituto", async () => {
    fx.files.set(SETTINGS, "42");
    expect(await getActiveModelId("llm")).toBeNull();
    expect(fx.files.has(MARKER)).toBe(true);
  });

  it("L-24 (G-6): un JSON array degrada con marcador: un array no es un ajustes", async () => {
    fx.files.set(SETTINGS, "[1,2]");
    expect(await getActiveModelId("llm")).toBeNull();
    expect(fx.files.has(MARKER)).toBe(true);
  });

  it("S16: un format_version de una versión más nueva no lanza: degrada, no toca el fichero y deja su marcador", async () => {
    const foreign = JSON.stringify({ format_version: 99, activeModelId: { llm: "del-futuro" } });
    fx.files.set(SETTINGS, foreign);
    await expect(getActiveModelId("llm")).resolves.toBeNull();
    expect(fx.files.get(SETTINGS)).toBe(foreign);
    expect(fx.files.has(VERSION_MARKER)).toBe(true);
    const notice = await takeSettingsVersionNotice();
    expect(notice).toEqual({ found: 99, supported: 1 });
    expect(await takeSettingsVersionNotice()).toBeNull();
  });

  it("S16: una mutación sobre el fichero de otra versión se aborta y no lo sobrescribe", async () => {
    const foreign = JSON.stringify({ format_version: 99, activeModelId: { llm: "del-futuro" } });
    fx.files.set(SETTINGS, foreign);
    await expect(setActiveModelId("llm", "m1")).rejects.toThrow();
    expect(fx.files.get(SETTINGS)).toBe(foreign);
  });

  it("revisión 0.1.67 (F-REV-2): clearSettings se lleva también el marcador", async () => {
    // El marcador es del módulo de ajustes: su borrado deliberado no
    // puede dejar detrás un aviso de «ajustes dañados» pendiente.
    fx.files.set(SETTINGS, "{roto");
    await getActiveModelId("llm");
    expect(fx.files.has(MARKER)).toBe(true);
    await clearSettings();
    expect(fx.files.has(SETTINGS)).toBe(false);
    expect(fx.files.has(MARKER)).toBe(false);
    expect(await takeSettingsRecoveryNotice()).toBeNull();
  });
});
