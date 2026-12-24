/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * settings.validacion.test.ts — L-27 del lote de la
 * casa (gemela de N-1 de PC): los accesores de ajustes
 * servían el valor guardado sin validar contra su
 * dominio, y un fichero con un valor fuera de dominio
 * (corrupción parcial que sobrevive como JSON válido,
 * o un dominio cambiado por una versión futura con
 * vuelta atrás) llegaba verbatim a los consumidores
 * con el tipo mentido. La cura vive en los accesores,
 * al servir: lo válido pasa intacto; lo inválido cae
 * al defecto que el accesor ya sirve cuando el campo
 * falta; el fichero no se toca y ningún paso entra en
 * SETTINGS_MIGRATIONS (un paso transformaría una
 * forma conocida; esta clase es cualquier valor fuera
 * de dominio, y reescribirlo destruiría el ajuste en
 * la vuelta atrás).
 *
 * El censo es el de este árbol, re-cobrado en el acto
 * 0 contra sus escritores: las clases de PC que aquí
 * viven (enumerados, topes, booleanos con ??, región,
 * activeModelId, la cadena legada, el aplazamiento de
 * la bóveda) y los campos que PC no tiene (themeId,
 * hapticsEnabled, voiceOnDeviceOnly,
 * speculativeEnabled, p2pBatteryHintDismissed y el
 * registro de fallos de Whisper). Fuera del censo,
 * con su causa: getRoutingPreset y
 * getModelRoleAssignments son constantes retiradas en
 * la 0.1.111 que no leen el fichero.
 *
 * 39 casos: pieza 1 (enumerados) 10, pieza 2 (topes)
 * 11, pieza 3 (booleanos) 6, pieza 4 (región,
 * registros y legados) 12.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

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
import { createMemorySecureBackend, setTestSecureBackend } from "../privacy/keyManager";

const SETTINGS_PATH = `${fx.DOC}settings.json`;

function seed(obj: Record<string, unknown>): void {
  fx.files.set(SETTINGS_PATH, JSON.stringify(obj));
}

beforeEach(() => fx.reset());
afterEach(() => setTestSecureBackend(null));

describe("pieza 1 · los enumerados caen a su defecto", () => {
  it("fontScale: «huge» cae a standard", async () => {
    seed({ fontScale: "huge" });
    await expect(settings.getFontScale()).resolves.toBe("standard");
  });

  it("fontScale: un número cae a standard", async () => {
    seed({ fontScale: 42 });
    await expect(settings.getFontScale()).resolves.toBe("standard");
  });

  it("fontScale: «large» pasa intacto", async () => {
    seed({ fontScale: "large" });
    await expect(settings.getFontScale()).resolves.toBe("large");
  });

  it("languageId: «fr» cae al idioma del dispositivo", async () => {
    seed({ languageId: "fr" });
    const served = await settings.getLanguageId();
    expect(served).toBe(settings.deviceDefaultLanguage());
    expect(served).not.toBe("fr");
  });

  it("languageId: «es» pasa intacto", async () => {
    seed({ languageId: "es" });
    await expect(settings.getLanguageId()).resolves.toBe("es");
  });

  it("personalityId: «banana» cae al defecto", async () => {
    seed({ personalityId: "banana" });
    await expect(settings.getPersonalityId()).resolves.toBe("succinct");
  });

  it("personalityId: «detailed» pasa intacto", async () => {
    seed({ personalityId: "detailed" });
    await expect(settings.getPersonalityId()).resolves.toBe("detailed");
  });

  it("themeId: un valor fuera del dominio cae al defecto, seguir al sistema (campo solo del móvil)", async () => {
    seed({ themeId: "banana" });
    await expect(settings.getThemePref()).resolves.toBe("system");
  });

  it("themeId: la migración legada sigue: «midnight» sirve nightgarden", async () => {
    seed({ themeId: "midnight" });
    await expect(settings.getThemePref()).resolves.toBe("nightgarden");
  });

  it("themeId: «nightgarden» pasa intacto", async () => {
    seed({ themeId: "nightgarden" });
    await expect(settings.getThemePref()).resolves.toBe("nightgarden");
  });

  it("themeId: «daylight» elegido a mano se conserva", async () => {
    seed({ themeId: "daylight" });
    await expect(settings.getThemePref()).resolves.toBe("daylight");
  });

  it("themeId: «system» pasa intacto", async () => {
    seed({ themeId: "system" });
    await expect(settings.getThemePref()).resolves.toBe("system");
  });

  it("resolveThemeId: «system» sigue al esquema del teléfono y un tema fijo lo ignora", () => {
    expect(settings.resolveThemeId("system", "dark")).toBe("nightgarden");
    expect(settings.resolveThemeId("system", "light")).toBe("daylight");
    expect(settings.resolveThemeId("system", null)).toBe("daylight");
    expect(settings.resolveThemeId("daylight", "dark")).toBe("daylight");
    expect(settings.resolveThemeId("nightgarden", "light")).toBe("nightgarden");
  });
});

describe("pieza 2 · los numéricos de tope, en su dominio o al defecto", () => {
  it("maxTokens: texto cae al defecto", async () => {
    seed({ maxTokens: "muchos" });
    await expect(settings.getMaxTokens()).resolves.toBe(1024);
  });

  it("maxTokens: un negativo cae al defecto", async () => {
    seed({ maxTokens: -50 });
    await expect(settings.getMaxTokens()).resolves.toBe(1024);
  });

  it("maxTokens: cero cae al defecto", async () => {
    seed({ maxTokens: 0 });
    await expect(settings.getMaxTokens()).resolves.toBe(1024);
  });

  it("maxTokens: 300 pasa (en rango, fuera de las píldoras)", async () => {
    seed({ maxTokens: 300 });
    await expect(settings.getMaxTokens()).resolves.toBe(300);
  });

  it("maxTokens: 2048 pasa (el borde superior)", async () => {
    seed({ maxTokens: 2048 });
    await expect(settings.getMaxTokens()).resolves.toBe(2048);
  });

  it("historyTurnThreshold: texto cae a 6", async () => {
    seed({ historyTurnThreshold: "muchos" });
    await expect(settings.getMemorySettings()).resolves.toMatchObject({
      historyTurnThreshold: 6,
    });
  });

  it("historyTurnThreshold: 5 cae a 6 (finito fuera del conjunto de sus píldoras)", async () => {
    seed({ historyTurnThreshold: 5 });
    await expect(settings.getMemorySettings()).resolves.toMatchObject({
      historyTurnThreshold: 6,
    });
  });

  it("historyTurnThreshold: 8 pasa intacto", async () => {
    seed({ historyTurnThreshold: 8 });
    await expect(settings.getMemorySettings()).resolves.toMatchObject({
      historyTurnThreshold: 8,
    });
  });

  it("maxSavedSessions: texto cae a 10 (la clase que poda todas las sesiones)", async () => {
    seed({ maxSavedSessions: "muchos" });
    await expect(settings.getMemorySettings()).resolves.toMatchObject({
      maxSavedSessions: 10,
    });
  });

  it("maxSavedSessions: un negativo cae a 10", async () => {
    seed({ maxSavedSessions: -5 });
    await expect(settings.getMemorySettings()).resolves.toMatchObject({
      maxSavedSessions: 10,
    });
  });

  it("maxSavedSessions: 0 pasa intacto (es el «sin tope» legítimo)", async () => {
    seed({ maxSavedSessions: 0 });
    await expect(settings.getMemorySettings()).resolves.toMatchObject({
      maxSavedSessions: 0,
    });
  });
});

describe("pieza 3 · los booleanos sirven booleanos", () => {
  it("la tabla de la clase: cada accesor con ?? cae a su defecto ante un no-booleano", async () => {
    seed({ hidePromptIdeas: "yes" });
    await expect(settings.getHidePromptIdeas()).resolves.toBe(false);
    seed({ hapticsEnabled: "no" });
    await expect(settings.getHapticsEnabled()).resolves.toBe(true);
    seed({ voiceInputEnabled: 0 });
    await expect(settings.getVoiceInputEnabled()).resolves.toBe(true);
    seed({ voiceOnDeviceOnly: "no" });
    await expect(settings.getVoiceOnDeviceOnly()).resolves.toBe(true);
    seed({ speculativeEnabled: "yes" });
    await expect(settings.getSpeculativeEnabled()).resolves.toBe(false);
    seed({ readAloudEnabled: "yes" });
    await expect(settings.getReadAloudEnabled()).resolves.toBe(false);
    seed({ dailySummaryEnabled: 1 });
    await expect(settings.getDailySummaryEnabled()).resolves.toBe(false);
    seed({ deepResearchMode: "yes" });
    await expect(settings.getDeepResearchMode()).resolves.toBe(false);
    seed({ adaptiveRoutingEnabled: "off" });
    await expect(settings.getAdaptiveRoutingEnabled()).resolves.toBe(true);
  });

  it("la tabla de memoria: los booleanos de getMemorySettings caen a su defecto", async () => {
    seed({ autoSummarize: "no", autoGenerateTitles: 0 });
    const served = await settings.getMemorySettings();
    expect(served.autoSummarize).toBe(true);
    expect(served.autoGenerateTitles).toBe(true);
  });

  it("guarda: screenCaptureAllowed ya servía con === true", async () => {
    seed({ screenCaptureAllowed: "yes" });
    await expect(settings.getScreenCaptureAllowed()).resolves.toBe(false);
  });

  it("guarda: guideOnboardingDone ya servía con === true", async () => {
    seed({ guideOnboardingDone: "yes" });
    await expect(settings.getGuideOnboardingDone()).resolves.toBe(false);
  });

  it("guarda: p2pBatteryHintDismissed ya servía con === true (campo solo del móvil)", async () => {
    seed({ p2pBatteryHintDismissed: "yes" });
    await expect(settings.getP2PBatteryHintDismissed()).resolves.toBe(false);
  });

  it("los booleanos buenos pasan en las dos direcciones", async () => {
    seed({ voiceInputEnabled: false, hidePromptIdeas: true });
    await expect(settings.getVoiceInputEnabled()).resolves.toBe(false);
    await expect(settings.getHidePromptIdeas()).resolves.toBe(true);
  });
});

describe("pieza 4 · región, registros y legados", () => {
  it("emergencyRegion: «fr» minúscula cae a la región del dispositivo", async () => {
    seed({ emergencyRegion: "fr" });
    const served = await settings.getEmergencyRegion();
    expect(served).toBe(settings.deviceRegion());
    expect(served).not.toBe("fr");
  });

  it("emergencyRegion: «France» cae a la región del dispositivo", async () => {
    seed({ emergencyRegion: "France" });
    const served = await settings.getEmergencyRegion();
    expect(served).toBe(settings.deviceRegion());
    expect(served).not.toBe("France");
  });

  it("emergencyRegion: «MX» pasa intacto (la forma de su setter)", async () => {
    seed({ emergencyRegion: "MX" });
    await expect(settings.getEmergencyRegion()).resolves.toBe("MX");
  });

  it("activeModelId: un id que no es cadena cae a null", async () => {
    seed({ activeModelId: { llm: 42 } });
    await expect(settings.getActiveModelId("llm")).resolves.toBeNull();
  });

  it("activeModelId: un id vacío cae a null", async () => {
    seed({ activeModelId: { llm: "" } });
    await expect(settings.getActiveModelId("llm")).resolves.toBeNull();
  });

  it("activeModelId: un id real pasa intacto", async () => {
    seed({ activeModelId: { llm: "m1" } });
    await expect(settings.getActiveModelId("llm")).resolves.toBe("m1");
  });

  it("el prompt legado que no es texto sirve cadena vacía (con el almacén privado vacío)", async () => {
    setTestSecureBackend(createMemorySecureBackend());
    seed({ customSystemPrompt: 42 });
    await expect(settings.getCustomSystemPrompt()).resolves.toBe("");
  });

  it("el aplazamiento de la bóveda como cadena deja de aplazar para siempre: sirve 0", async () => {
    seed({ vaultOfferSnoozeUntil: "9999999999999" });
    await expect(settings.getVaultOfferState()).resolves.toMatchObject({ snoozeUntil: 0 });
  });

  it("una marca de aplazamiento legítima pasa intacta", async () => {
    seed({ vaultOfferSnoozeUntil: 12345 });
    await expect(settings.getVaultOfferState()).resolves.toMatchObject({ snoozeUntil: 12345 });
  });

  it("whisperFailures: un registro con el contador en texto cae a null (registro solo del móvil)", async () => {
    seed({ whisperFailures: { count: "tres", appVersion: "0.1.128" } });
    await expect(settings.getWhisperFailures()).resolves.toBeNull();
  });

  it("whisperFailures: un valor que no es un registro cae a null", async () => {
    seed({ whisperFailures: "x" });
    await expect(settings.getWhisperFailures()).resolves.toBeNull();
  });

  it("whisperFailures: un registro legítimo pasa intacto", async () => {
    seed({ whisperFailures: { count: 2, appVersion: "0.1.128" } });
    await expect(settings.getWhisperFailures()).resolves.toEqual({
      count: 2,
      appVersion: "0.1.128",
    });
  });

  it("whisperSlow (VN-13): solo pasa un registro con la lista de modelos en texto", async () => {
    seed({ whisperSlow: { ids: "whisper-small", appVersion: "0.1.157" } });
    await expect(settings.getWhisperSlow()).resolves.toBeNull();
    seed({ whisperSlow: { ids: [3], appVersion: "0.1.157" } });
    await expect(settings.getWhisperSlow()).resolves.toBeNull();
    seed({ whisperSlow: { ids: ["whisper-small"], appVersion: "0.1.157" } });
    await expect(settings.getWhisperSlow()).resolves.toEqual({ ids: ["whisper-small"], appVersion: "0.1.157" });
  });
});
