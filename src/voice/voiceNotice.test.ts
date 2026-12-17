/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { takeVoiceNotice, voiceNoticeKey, _resetVoiceNotices } from "./voiceNotice";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";

describe("voiceNotice: por qué sonó la voz del sistema", () => {
  beforeEach(() => _resetVoiceNotices());

  it("Kokoro sonando o Kokoro sin instalar: nada que explicar", () => {
    expect(voiceNoticeKey({ engine: "kokoro", lang: "es" })).toBeNull();
    for (const reason of ["no-model", "no-native", "no-language", "nothing-to-say", "cancelled"] as const) {
      expect(voiceNoticeKey({ engine: "system", reason, lang: "es" })).toBeNull();
    }
    expect(voiceNoticeKey({ engine: "system", lang: "es" })).toBeNull();
  });

  it("cada motivo con Kokoro instalado tiene su aviso", () => {
    expect(voiceNoticeKey({ engine: "system", reason: "no-memory", lang: "es" })).toBe("noMemory");
    expect(voiceNoticeKey({ engine: "system", reason: "suspended", lang: "es" })).toBe("suspended");
    expect(voiceNoticeKey({ engine: "system", reason: "no-voice", lang: "es" })).toBe("noVoice");
    for (const reason of ["load-failed", "untrusted", "speak-failed", "kokoro-error", "unloaded"] as const) {
      expect(voiceNoticeKey({ engine: "system", reason, lang: "es" })).toBe("failed");
    }
  });

  it("una vez por motivo y sesión", () => {
    const v = { engine: "system" as const, reason: "no-memory" as const, lang: "en" };
    expect(takeVoiceNotice(v)).toBe("noMemory");
    expect(takeVoiceNotice(v)).toBeNull();
    expect(takeVoiceNotice({ ...v, reason: "suspended" })).toBe("suspended");
  });

  it.each([
    ["en", en],
    ["es", es],
    ["pt", pt],
  ] as const)("los cuatro avisos existen en %s, sin raya", (_l, d) => {
    const n = (d as { chatScreen: { voiceNotice: Record<string, string> } }).chatScreen.voiceNotice;
    for (const k of ["noMemory", "suspended", "failed", "noVoice"]) {
      expect(n[k]?.length).toBeGreaterThan(20);
      expect(n[k]).not.toMatch(/—/);
    }
  });
});
