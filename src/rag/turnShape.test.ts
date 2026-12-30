/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { getPersonality, PERSONALITIES } from "../constants/personalities";
import { defaultTokenCounter } from "../agent/loop/contextBudget";
import { assembleChatMessages, chatPublicPrefix, chatTurnPrefix, type ConversationHistory, type TurnSources } from "./pure";
import type { RetrievedChunk } from "./retrieve.types";
import { expectedTurnShape, noteTurnShape, resetTurnShape } from "./turnShape";

const chunk = (i: number, words = 90): RetrievedChunk =>
  ({ chunkId: String(i), title: `Fuente ${i}`, body: "Una frase con su dato. ".repeat(words / 5), source: "Guía", score: 1, matchType: "lexical" }) as unknown as RetrievedChunk;
const talk = (n: number, long = 1): ConversationHistory => ({
  summary: n > 6 ? "Hablaron de plantas y de riego." : null,
  turns: Array.from({ length: n }, (_, i) => ({ role: i % 2 ? ("assistant" as const) : ("user" as const), text: `Mensaje ${i} sobre las plantas. `.repeat(long) })),
});

describe("lo que se lee por adelantado es, letra a letra, lo que manda el turno", () => {
  const budget = { nCtx: 2048, reserveGeneration: 512 };
  const kinds: { sources: TurnSources; chunks: RetrievedChunk[]; note: boolean }[] = [
    { sources: "sources", chunks: [chunk(1), chunk(2)], note: false },
    { sources: "none", chunks: [], note: true },
    { sources: "plain", chunks: [], note: false },
  ];
  for (const style of PERSONALITIES.map((p) => p.id)) {
    it(`estilo ${style}`, () => {
      const p = getPersonality(style);
      for (const { sources, chunks, note } of kinds) {
        for (const history of [undefined, talk(0), talk(2), talk(6), talk(8), talk(8, 12), talk(8, 40)]) {
          const full = assembleChatMessages("¿Y cómo las riego?", chunks, p.systemPrompt, history, p.styleReminder, note, budget);
          const ahead = chatTurnPrefix({ systemPrompt: p.systemPrompt, history, sources, budget, currentTokens: defaultTokenCounter(full.at(-1)!.content) });
          expect(ahead).toEqual(full.slice(0, -1));
          expect(full[0]!.content.startsWith(chatPublicPrefix(p.systemPrompt))).toBe(true);
        }
      }
    });
  }

  it("el tramo que se guarda en disco no lleva nada de la conversación", () => {
    const p = getPersonality("succinct");
    const pub = chatPublicPrefix(p.systemPrompt);
    expect(pub).not.toContain("plantas");
    expect(pub).toBe(chatPublicPrefix(p.systemPrompt));
  });

  it("si ni la pregunta cabe, se queda en el mensaje de sistema y no lanza", () => {
    const out = chatTurnPrefix({ systemPrompt: "Corto.", history: talk(4), sources: "plain", budget: { nCtx: 300, reserveGeneration: 64 }, currentTokens: 100_000 });
    expect(out).toHaveLength(1);
    expect(out[0]!.role).toBe("system");
  });
});

describe("con qué forma llegará la pregunta", () => {
  beforeEach(resetTurnShape);

  it("espera fuentes para una pregunta y nada para una charla", () => {
    expect(expectedTurnShape("¿Qué es un agujero negro?")?.sources).toBe("sources");
    expect(expectedTurnShape("Escribe un poema corto sobre el mar")?.sources).toBe("plain");
  });

  it("con la frase a medias no apuesta: podría acabar en cuento", () => {
    for (const q of ["Escribe un", "Dame tres", "Write a short"]) expect(expectedTurnShape(q), q).toBeNull();
    expect(expectedTurnShape("Escribe un cuento")?.sources).toBe("plain");
  });

  it("aprende de la vez anterior", () => {
    noteTurnShape("none", [{ content: "sistema" }, { content: "una pregunta sin fuentes" }]);
    const next = expectedTurnShape("¿Quién inventó la rueda?");
    expect(next).toEqual({ sources: "none", currentTokens: defaultTokenCounter("una pregunta sin fuentes") });
    // Una charla de en medio no cambia lo que se espera de una pregunta.
    noteTurnShape("plain", [{ content: "un poema" }]);
    expect(expectedTurnShape("¿Quién inventó la rueda?")?.sources).toBe("none");
    noteTurnShape("sources", []);
    expect(expectedTurnShape("¿Quién inventó la rueda?")?.sources).toBe("none");
  });
});
