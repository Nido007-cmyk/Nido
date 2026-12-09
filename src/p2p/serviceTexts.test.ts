/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import es from "../i18n/locales/es.json";
import en from "../i18n/locales/en.json";
import pt from "../i18n/locales/pt.json";
import { applyMessagesServiceTexts, messagesServiceTexts } from "./serviceTexts";

const KEYS = ["serviceTitle", "serviceText", "serviceChannel", "serviceChannelDescription"] as const;
const FEATURE = { es: "Mensajes NIDO", en: "NIDO messages", pt: "Mensagens NIDO" } as const;

describe("aviso del servicio de Mensajes NIDO (auditoría de la 0.1.143)", () => {
  it("tiene sus cuatro textos en es/en/pt, con el nombre de la función y sin P2P", () => {
    for (const [lang, loc] of [["es", es], ["en", en], ["pt", pt]] as const) {
      const p2p = (loc as unknown as Record<string, Record<string, string>>).p2p;
      for (const k of KEYS) {
        expect(typeof p2p[k], `${lang}.p2p.${k}`).toBe("string");
        expect(p2p[k]).not.toMatch(/P2P/);
      }
      expect(p2p.serviceTitle).toBe(FEATURE[lang]);
      expect(p2p.serviceChannel).toBe(FEATURE[lang]);
    }
  });

  it("pide los textos por sus claves, en orden", () => {
    expect(messagesServiceTexts((k) => k)).toEqual([
      "p2p.serviceTitle",
      "p2p.serviceText",
      "p2p.serviceChannel",
      "p2p.serviceChannelDescription",
    ]);
  });

  it("los manda al nativo y no lanza si el binario no trae la función", () => {
    const setServiceTexts = vi.fn();
    applyMessagesServiceTexts({ setServiceTexts }, (k) => k);
    expect(setServiceTexts).toHaveBeenCalledTimes(1);
    expect(setServiceTexts.mock.calls[0]).toEqual([
      "p2p.serviceTitle",
      "p2p.serviceText",
      "p2p.serviceChannel",
      "p2p.serviceChannelDescription",
    ]);
    const throwing = vi.fn(() => {
      throw new Error("native");
    });
    expect(() => applyMessagesServiceTexts({ setServiceTexts: throwing }, (k) => k)).not.toThrow();
    expect(() => applyMessagesServiceTexts({}, (k) => k)).not.toThrow();
    expect(() => applyMessagesServiceTexts(null, (k) => k)).not.toThrow();
  });

  it("el servicio nativo ya no lleva textos fijos: «NIDO P2P» no aparece en ningún texto visible", () => {
    const kt = readFileSync(
      path.join(__dirname, "../../modules/nido-p2p/android/src/main/java/expo/modules/nidop2p/NidoP2PService.kt"),
      "utf8"
    );
    expect(kt).not.toMatch(/setContentTitle\("/);
    expect(kt).not.toMatch(/setContentText\("/);
    expect(kt).not.toMatch(/"NIDO P2P/);
    expect(kt).toMatch(/setContentTitle\(noticeTitle\)/);
  });
});
