/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { MAX_AGAIN, translateTalk, type TranslatorEngine } from "./translate";

function engineOf(answers: string[]): { engine: TranslatorEngine; asked: { temperature: number; prompt: string }[] } {
  const asked: { temperature: number; prompt: string }[] = [];
  return {
    asked,
    engine: {
      hasEmbeddedChatTemplate: () => true,
      isGenerating: () => false,
      generate: async (o) => {
        asked.push({ temperature: o.temperature, prompt: o.messages!.at(-1)!.content });
        return answers[Math.min(asked.length, answers.length) - 1]!;
      },
    },
  };
}
const live = () => new AbortController().signal;

describe("con duda, se pregunta otra vez", () => {
  it("sin duda se pide una sola vez", async () => {
    const { engine, asked } = engineOf(["Take 2 pills."]);
    expect((await translateTalk(engine, "Tome 2 pastillas.", "es", "en", live(), "translator")).doubts).toEqual([]);
    expect(asked).toHaveLength(1);
  });

  it("gana la que no deja dudas, y la segunda vez se pide de otra manera", async () => {
    const { engine, asked } = engineOf(["Take 3 pills.", "Take 2 pills."]);
    expect(await translateTalk(engine, "Tome 2 pastillas.", "es", "en", live(), "translator")).toEqual({ text: "Take 2 pills.", by: "model", doubts: [] });
    expect(asked).toHaveLength(2);
    expect(asked[1]!.temperature).toBe(0);
    expect(asked[1]!.prompt).not.toBe(asked[0]!.prompt);
  });

  it("si ninguna se arregla, se para, y la duda se dice", async () => {
    const { engine, asked } = engineOf(["Take 3 pills."]);
    const got = await translateTalk(engine, "Tome 2 pastillas.", "es", "en", live(), "translator");
    expect(got.doubts).toContain("numbers");
    expect(asked).toHaveLength(1 + MAX_AGAIN);
  });

  it("al parar no se vuelve a pedir", async () => {
    const stop = new AbortController();
    const { engine, asked } = engineOf(["Take 3 pills."]);
    const first = engine.generate;
    const got = await translateTalk({ ...engine, generate: async (o) => { const out = await first(o); stop.abort(); return out; } }, "Tome 2 pastillas.", "es", "en", stop.signal, "translator").catch(() => null);
    expect(asked).toHaveLength(1);
    expect(got === null || got.doubts.length > 0).toBe(true);
  });
});
