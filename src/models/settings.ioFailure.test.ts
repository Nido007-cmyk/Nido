/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// H-1 (auditoría de Claude sobre la 0.1.141, confirmado por la
// verificación de la casa con su propia reproducción): un fallo
// pasajero de lectura (la comprobación de existencia o la lectura
// lanzan, sin juzgar el contenido) seguido de cualquier cambio del
// usuario sobrescribía el fichero SANO con los defaults degradados:
// se perdían los modelos elegidos, el idioma, el tema y la lista de
// herramientas apagadas, y encima se dejaba el aviso de «ajustes
// dañados», falso en ese caso. La cura distingue la salud de la
// lectura («ok» / «io» / «corrupt»): con «io» no hay marcador y la
// mutación aborta sin escribir; con «corrupt» el comportamiento
// sellado se conserva entero. Esta batería es la reproducción de la
// verificación convertida en suite permanente del repo.

import { describe, it, expect, vi, beforeEach } from "vitest";

const fx = vi.hoisted(() => {
  const DOC = "file:///docs/";
  const files = new Map<string, string>();
  const knobs = { failInfo: false, failRead: false };
  return {
    DOC,
    files,
    knobs,
    reset: () => {
      files.clear();
      knobs.failInfo = false;
      knobs.failRead = false;
    },
  };
});

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: fx.DOC,
  getInfoAsync: async (path: string) => {
    if (fx.knobs.failInfo) throw new Error("la comprobación murió (E/S)");
    return { exists: fx.files.has(path) };
  },
  readAsStringAsync: async (path: string) => {
    if (fx.knobs.failRead) throw new Error("la lectura murió (E/S)");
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

vi.mock("../privacy/keyManager", () => ({
  writePrivateSetting: async () => true,
  readPrivateSetting: async () => null,
}));

import {
  DisabledToolsUnconfirmedError,
  SettingsIoError,
  getDisabledToolNames,
  setActiveModelId,
  setCustomSystemPrompt,
  setDisabledToolNames,
  setThemePref,
} from "./settings";
import {
  getToolPermissionsUnreadableKind,
  markToolPermissionsUnreadable,
  resetToolPermissionsForTests,
} from "../agent/tools/toolPermissions";

const SETTINGS = `${fx.DOC}settings.json`;
const MARKER = `${fx.DOC}settings-recovered.json`;

const HEALTHY = JSON.stringify({
  activeModelId: { llm: "qwen", vision: "lfm2" },
  themeId: "nightgarden",
  languageId: "es",
  disabledTools: ["send_sms"],
  format_version: 1,
});

describe("H-1: un fallo pasajero de lectura no borra los ajustes", () => {
  beforeEach(() => {
    fx.reset();
    resetToolPermissionsForTests();
  });

  it("la comprobación muere + un cambio de modelo: el cambio aborta y el fichero queda byte a byte", async () => {
    fx.files.set(SETTINGS, HEALTHY);
    fx.knobs.failInfo = true;
    await expect(setActiveModelId("vision", "lfm")).rejects.toBeInstanceOf(SettingsIoError);
    expect(fx.files.get(SETTINGS)).toBe(HEALTHY);
    expect(fx.files.has(MARKER)).toBe(false);
  });

  it("la lectura muere + un cambio de tema: el cambio aborta y el fichero queda byte a byte", async () => {
    fx.files.set(SETTINGS, HEALTHY);
    fx.knobs.failRead = true;
    await expect(setThemePref("daylight")).rejects.toBeInstanceOf(SettingsIoError);
    expect(fx.files.get(SETTINGS)).toBe(HEALTHY);
    expect(fx.files.has(MARKER)).toBe(false);
  });

  it("la lectura muere + guardar el prompt personalizado: aborta antes de tocar el fichero", async () => {
    fx.files.set(SETTINGS, HEALTHY);
    fx.knobs.failRead = true;
    await expect(setCustomSystemPrompt("mi prompt")).rejects.toBeInstanceOf(SettingsIoError);
    expect(fx.files.get(SETTINGS)).toBe(HEALTHY);
    expect(fx.files.has(MARKER)).toBe(false);
  });

  it("pasado el fallo pasajero, el mismo cambio sí se guarda y conserva todo lo demás", async () => {
    fx.files.set(SETTINGS, HEALTHY);
    fx.knobs.failRead = true;
    await expect(setActiveModelId("vision", "lfm")).rejects.toBeInstanceOf(SettingsIoError);
    fx.knobs.failRead = false;
    await setActiveModelId("vision", "lfm");
    const saved = JSON.parse(fx.files.get(SETTINGS)!);
    expect(saved.activeModelId).toEqual({ llm: "qwen", vision: "lfm" });
    expect(saved.themeId).toBe("nightgarden");
    expect(saved.languageId).toBe("es");
    expect(saved.disabledTools).toEqual(["send_sms"]);
    expect(fx.files.has(MARKER)).toBe(false);
  });

  it("control sin fallo: varios cambios conservan el fichero entero y no hay marcador", async () => {
    fx.files.set(SETTINGS, HEALTHY);
    await setActiveModelId("llm", "otro");
    await setThemePref("daylight");
    const saved = JSON.parse(fx.files.get(SETTINGS)!);
    expect(saved.activeModelId).toEqual({ llm: "otro", vision: "lfm2" });
    expect(saved.themeId).toBe("daylight");
    expect(saved.languageId).toBe("es");
    expect(saved.disabledTools).toEqual(["send_sms"]);
    expect(fx.files.has(MARKER)).toBe(false);
  });
});

describe("H-1: la corrupción real conserva el comportamiento sellado", () => {
  beforeEach(() => {
    fx.reset();
    resetToolPermissionsForTests();
  });

  it("JSON roto + un cambio: se escribe con la marca de «sin confirmar» y hay marcador", async () => {
    fx.files.set(SETTINGS, "{roto");
    await setActiveModelId("llm", "m1");
    const saved = JSON.parse(fx.files.get(SETTINGS)!);
    expect(saved.activeModelId).toEqual({ llm: "m1" });
    expect(saved.disabledToolsUnconfirmed).toBe(true);
    expect(fx.files.has(MARKER)).toBe(true);
  });

  it("un JSON que no es un objeto + un cambio: la misma vía de corrupción", async () => {
    fx.files.set(SETTINGS, "42");
    await setActiveModelId("llm", "m1");
    const saved = JSON.parse(fx.files.get(SETTINGS)!);
    expect(saved.disabledToolsUnconfirmed).toBe(true);
    expect(fx.files.has(MARKER)).toBe(true);
  });

  it("confirmar la lista tras la corrupción sigue funcionando (la salida del #474)", async () => {
    fx.files.set(SETTINGS, "{roto");
    await setDisabledToolNames(["send_sms"]);
    expect(await getDisabledToolNames()).toEqual(["send_sms"]);
    expect(JSON.parse(fx.files.get(SETTINGS)!).disabledToolsUnconfirmed).toBeUndefined();
  });
});

describe("H-3: la lectura que falla anota el tipo de bloqueo", () => {
  beforeEach(() => {
    fx.reset();
    resetToolPermissionsForTests();
  });

  it("fallo pasajero de E/S: el bloqueo es «transient» (un reintento sí puede salir)", async () => {
    fx.files.set(SETTINGS, HEALTHY);
    fx.knobs.failRead = true;
    await expect(getDisabledToolNames()).rejects.toBeInstanceOf(DisabledToolsUnconfirmedError);
    markToolPermissionsUnreadable();
    expect(getToolPermissionsUnreadableKind()).toBe("transient");
  });

  it("JSON roto: el bloqueo es «damaged» (reintentar lee lo mismo)", async () => {
    fx.files.set(SETTINGS, "{roto");
    await expect(getDisabledToolNames()).rejects.toBeInstanceOf(DisabledToolsUnconfirmedError);
    markToolPermissionsUnreadable();
    expect(getToolPermissionsUnreadableKind()).toBe("damaged");
  });

  it("la marca escrita en un fichero sano: el bloqueo es «damaged»", async () => {
    fx.files.set(
      SETTINGS,
      JSON.stringify({ disabledTools: ["send_sms"], disabledToolsUnconfirmed: true, format_version: 1 }),
    );
    await expect(getDisabledToolNames()).rejects.toBeInstanceOf(DisabledToolsUnconfirmedError);
    markToolPermissionsUnreadable();
    expect(getToolPermissionsUnreadableKind()).toBe("damaged");
  });

  it("fichero sano y legible: la lista sale y no hay tipo de bloqueo", async () => {
    fx.files.set(SETTINGS, HEALTHY);
    expect(await getDisabledToolNames()).toEqual(["send_sms"]);
    expect(getToolPermissionsUnreadableKind()).toBeNull();
  });
});
