/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { talkPieces, translateLong, type TranslatorEngine } from "./translate";

const words = (s: string) => s.split(/\s+/).filter(Boolean).join(" ");

describe("un mensaje largo se traduce entero", () => {
  it("se parte por frases y no se pierde ni una palabra", () => {
    const text = Array.from({ length: 40 }, (_, i) => `Esta es la frase número ${i} del mensaje, ¿vale?`).join(" ") + "\nY otra línea sin punto";
    const pieces = talkPieces(text, 200);
    expect(pieces.every((p) => p.length <= 200)).toBe(true);
    expect(words(pieces.join(" "))).toBe(words(text));
    expect(pieces.slice(0, -1).every((p) => /[.!?]$/.test(p))).toBe(true);
  });

  it("una frase que no cabe se parte por palabras", () => {
    const text = Array.from({ length: 200 }, (_, i) => `palabra${i}`).join(" ");
    const pieces = talkPieces(text, 100);
    expect(pieces.every((p) => p.length <= 100)).toBe(true);
    expect(words(pieces.join(" "))).toBe(text);
  });

  it("cada trozo pasa por el traductor, y las dudas se juntan", async () => {
    const asked: string[] = [];
    const engine: TranslatorEngine = {
      hasEmbeddedChatTemplate: () => true,
      isGenerating: () => false,
      generate: async (o) => {
        const said = o.messages!.at(-1)!.content.split("\n").at(-1)!;
        asked.push(said);
        return said.startsWith("Compra 3") ? "Buy 4 breads for dinner." : "See you tomorrow at home.";
      },
    };
    const r = await translateLong(engine, "Compra 3 panes para la cena.\nNos vemos mañana en la casa.", "es", "en", new AbortController().signal, "translator");
    expect([...new Set(asked)]).toHaveLength(2);
    expect(r.text).toBe("Buy 4 breads for dinner.\nSee you tomorrow at home.");
    expect(r.doubts).toContain("numbers");
  });
});
