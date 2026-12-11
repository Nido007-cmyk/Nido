/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.130 · H-4 (auditoría de Claude sobre la
 * 0.1.129, hallazgo 4, MEDIO): el número de emergencias se
 * servía en el chat sin preguntar el país, porque
 * `getEmergencyRegion()` devuelve la región del locale del
 * teléfono cuando la persona nunca eligió la suya, y los dos
 * caminos del chat (los packs en `answerFromPackFacts` y la
 * caída a la tabla fija de L-4) la trataban como si fuera la
 * elección. Quien viaja, o vive fuera con el teléfono en otro
 * idioma, recibía el número de la región del teléfono sin que
 * nadie le preguntara dónde está.
 *
 * La cura separa las dos cosas que el accesor mezclaba: la
 * pestaña de Emergencia sigue preseleccionando la región del
 * dispositivo (se ve en pantalla y la persona la puede
 * cambiar), y el chat solo compone por región cuando hay una
 * elección guardada: `getChosenEmergencyRegion()` devuelve la
 * elección con la forma de su setter, o null. La pestaña solo
 * guarda ante un cambio explícito de la persona
 * (EmergencyScreen), así que «guardada» y «elegida» coinciden.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";

const fx = vi.hoisted(() => {
  const DOC = "file:///docs/";
  const files = new Map<string, string>();
  return { DOC, files, reset: () => files.clear() };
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
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    fx.files.set(to, fx.files.get(from) ?? "");
    fx.files.delete(from);
  },
}));

import * as settings from "./settings";
import { setTestSecureBackend } from "../privacy/keyManager";
import { readChatScreenSource } from "../ui/chatScreenSource.testkit";

const SETTINGS_PATH = `${fx.DOC}settings.json`;

function seed(obj: Record<string, unknown>): void {
  fx.files.set(SETTINGS_PATH, JSON.stringify(obj));
}

beforeEach(() => fx.reset());
afterEach(() => setTestSecureBackend(null));

describe("lote 0.1.130 · H-4: el chat solo compone por la región elegida", () => {
  it("sin elección guardada: null (aunque el dispositivo tenga región)", async () => {
    seed({});
    await expect(settings.getChosenEmergencyRegion()).resolves.toBeNull();
    // El accesor de la pestaña sigue sirviendo la del
    // dispositivo: las dos preguntas son distintas.
    await expect(settings.getEmergencyRegion()).resolves.toBe(settings.deviceRegion());
  });

  it("sin fichero: null", async () => {
    await expect(settings.getChosenEmergencyRegion()).resolves.toBeNull();
  });

  it("con elección guardada en la forma del setter: pasa intacta", async () => {
    seed({ emergencyRegion: "MX" });
    await expect(settings.getChosenEmergencyRegion()).resolves.toBe("MX");
  });

  it("con un valor fuera de la forma del setter: null, no la del dispositivo", async () => {
    seed({ emergencyRegion: "fr" });
    await expect(settings.getChosenEmergencyRegion()).resolves.toBeNull();
    seed({ emergencyRegion: "France" });
    await expect(settings.getChosenEmergencyRegion()).resolves.toBeNull();
  });

  it("pin: los dos caminos del chat leen la elección, no la región servida", () => {
    const chat = readChatScreenSource();
    const packs = readFileSync(new URL("../rag/packs.ts", import.meta.url), "utf8");
    expect(chat).toContain("getChosenEmergencyRegion()");
    expect(packs).toContain("getChosenEmergencyRegion()");
  });
});
