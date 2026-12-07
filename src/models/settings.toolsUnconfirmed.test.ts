/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// 0.1.141, decisión del dueño (la misma regla que H-10): si settings.json
// existía y no se pudo leer, los defaults dejarían la lista de
// herramientas apagadas vacía, es decir, todas encendidas. Ahora la lista
// queda «sin confirmar»: getDisabledToolNames falla (el arranque apaga
// todas) hasta que el usuario guarda una lista. La marca viaja dentro del
// fichero: cambiar otro ajuste después de la avería no la borra.

import { describe, it, expect, vi, beforeEach } from "vitest";

const fx = vi.hoisted(() => {
  const DOC = "file:///docs/";
  const files = new Map<string, string>();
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
    if (fx.knobs.failInfo) throw new Error("la comprobación murió");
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

import {
  DisabledToolsUnconfirmedError,
  clearSettings,
  getDisabledToolNames,
  setActiveModelId,
  setDisabledToolNames,
} from "./settings";
import { loadDisabledToolsWithDiagnostic } from "../services/startupBackground";
import {
  getToolPermissionsState,
  isToolDisabled,
  markToolPermissionsUnreadable,
  resetToolPermissionsForTests,
  setDisabledTools,
} from "../agent/tools/toolPermissions";

const SETTINGS = `${fx.DOC}settings.json`;

describe("ajustes dañados: la lista de herramientas apagadas queda sin confirmar", () => {
  beforeEach(() => {
    fx.reset();
    resetToolPermissionsForTests();
  });

  it("JSON roto, contenido que no es un objeto o comprobación muerta: getDisabledToolNames falla", async () => {
    for (const setup of [
      () => fx.files.set(SETTINGS, "{roto"),
      () => fx.files.set(SETTINGS, "[1,2]"),
      () => {
        fx.files.set(SETTINGS, JSON.stringify({ disabledTools: ["send_sms"] }));
        fx.knobs.failInfo = true;
      },
    ]) {
      fx.reset();
      setup();
      await expect(getDisabledToolNames()).rejects.toBeInstanceOf(DisabledToolsUnconfirmedError);
    }
  });

  it("sin fichero (primera vez o tras borrarlo todo) no es una avería: lista vacía", async () => {
    expect(await getDisabledToolNames()).toEqual([]);
    fx.files.set(SETTINGS, JSON.stringify({ disabledTools: ["send_sms"] }));
    await clearSettings();
    expect(await getDisabledToolNames()).toEqual([]);
  });

  it("cambiar otro ajuste tras la avería deja la marca escrita: sigue sin confirmar", async () => {
    fx.files.set(SETTINGS, "{roto");
    await setActiveModelId("llm", "m1");
    expect(JSON.parse(fx.files.get(SETTINGS)!).disabledToolsUnconfirmed).toBe(true);
    await expect(getDisabledToolNames()).rejects.toBeInstanceOf(DisabledToolsUnconfirmedError);
  });

  it("guardar una lista la confirma y quita la marca del fichero", async () => {
    fx.files.set(SETTINGS, "{roto");
    await setDisabledToolNames(["send_sms", "delete_note"]);
    expect(await getDisabledToolNames()).toEqual(["delete_note", "send_sms"]);
    expect(JSON.parse(fx.files.get(SETTINGS)!).disabledToolsUnconfirmed).toBeUndefined();
  });

  it("el arranque falla cerrado: con los ajustes dañados, todas las herramientas quedan apagadas", async () => {
    fx.files.set(SETTINGS, "{roto");
    const warn = vi.fn();
    const ok = await loadDisabledToolsWithDiagnostic(getDisabledToolNames, setDisabledTools, markToolPermissionsUnreadable, warn);
    expect(ok).toBe(false);
    expect(getToolPermissionsState()).toBe("unreadable");
    expect(isToolDisabled("device_time")).toBe(true);
  });
});
