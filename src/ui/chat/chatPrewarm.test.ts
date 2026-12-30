/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const engine = { info: { filename: "", nCtx: 4096 } as { filename: string; nCtx: number } | null, template: true, primeTurn: vi.fn(async (_: unknown) => "done") };
vi.mock("../../inference/LlamaEngine", () => ({
  llamaEngine: { getModelInfo: () => engine.info, hasEmbeddedChatTemplate: () => engine.template, primeTurn: (o: unknown) => engine.primeTurn(o) },
}));
const set = { style: "succinct", custom: "", adaptive: true };
vi.mock("../../models/settings", () => ({
  getAdaptiveRoutingEnabled: async () => set.adaptive,
  getCustomSystemPrompt: async () => set.custom,
  getMaxTokens: async () => 512,
  getPersonalityId: async () => set.style,
}));

import { MODEL_CATALOG } from "../../models/manifest";
import { draftNeedsModel, readTurnAhead } from "./chatPrewarm";
import { verbatimStart, verbatimTurns, VERBATIM_MESSAGE_COUNT } from "./verbatimWindow";

const NONE = { summary: null, turns: [] };
type Primed = { messages: { role: string; content: string }[]; publicPrefix?: string };
const primed = () => engine.primeTurn.mock.calls.at(-1)![0] as Primed;

beforeEach(() => {
  engine.primeTurn.mockClear();
  engine.info = { filename: MODEL_CATALOG.find((m) => m.id === "qwen2.5-1.5b-instruct-q4km")!.filename, nCtx: 4096 };
  engine.template = true;
  Object.assign(set, { style: "succinct", custom: "", adaptive: true });
});

describe("qué merece prepararse", () => {
  it("una emergencia, la salud, un saludo y una orden no despiertan al modelo", () => {
    for (const q of [
      "mi papá no respira y está morado", "my baby is choking on a grape", "me tomé diez pastillas de paracetamol", "quiero quitarme la vida",
      "¿qué hago si me duele el pecho?", "estou com muita dor no peito", "Buenos días, ¿cómo estás?", "Recuérdame mañana a las 9 llamar al dentista",
    ]) expect(draftNeedsModel(q), q).toBe(false);
  });
  it("una pregunta o una charla, sí", () => {
    for (const q of ["¿Qué es un agujero negro?", "Escribe un poema corto sobre el mar", "How does photosynthesis work?", "Me dê três ideias para o fim de semana"])
      expect(draftNeedsModel(q), q).toBe(true);
  });
});

describe("qué se lee por adelantado", () => {
  const signal = new AbortController().signal;

  it("con un estilo de fábrica dice qué parte es texto fijo; con el de la persona, no", async () => {
    expect(await readTurnAhead("¿Qué es un agujero negro?", NONE, signal)).toBe("done");
    expect(primed().messages[0]!.content.startsWith(primed().publicPrefix!)).toBe(true);
    Object.assign(set, { style: "custom", custom: "Llámame Lucía y contesta en verso." });
    await readTurnAhead("¿Qué es un agujero negro?", NONE, signal);
    expect(primed().messages[0]!.content).toContain("Lucía");
    expect(primed()).not.toHaveProperty("publicPrefix");
  });

  it("con la conversación ya leída espera a saber qué se pregunta, para no borrarla", async () => {
    const talk = { summary: null, turns: [{ role: "user" as const, text: "Hola" }, { role: "assistant" as const, text: "Hola, ¿qué tal?" }] };
    expect(await readTurnAhead("Escribe un", talk, signal)).toBe("skipped");
    expect(engine.primeTurn).not.toHaveBeenCalled();
    expect(await readTurnAhead("Escribe un cuento", talk, signal)).toBe("done");
    // En la primera pregunta no hay nada que perder.
    expect(await readTurnAhead("Escribe un", NONE, signal)).toBe("done");
  });

  it("no lee nada si el turno se armará de otra forma, no hay modelo o ya se envió", async () => {
    engine.template = false;
    expect(await readTurnAhead("¿Qué es un agujero negro?", NONE, signal)).toBe("skipped");
    engine.template = true;
    engine.info = { filename: "propio-de-la-persona.gguf", nCtx: 4096 };
    expect(await readTurnAhead("¿Qué es un agujero negro?", NONE, signal)).toBe("skipped");
    engine.info = null;
    expect(await readTurnAhead("¿Qué es un agujero negro?", NONE, signal)).toBe("skipped");
    engine.info = { filename: "propio-de-la-persona.gguf", nCtx: 4096 };
    set.adaptive = false;
    const cut = new AbortController();
    cut.abort();
    expect(await readTurnAhead("¿Qué es un agujero negro?", NONE, cut.signal)).toBe("stopped");
    expect(engine.primeTurn).not.toHaveBeenCalled();
  });
});

describe("la parte de la conversación que se cuenta tal cual", () => {
  const list = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i), role: i % 2 ? ("assistant" as const) : ("user" as const), text: `m${i}` }));

  it("nunca menos de los últimos seis, y no se corre en cada turno", () => {
    const starts = Array.from({ length: 30 }, (_, n) => verbatimStart(n));
    starts.forEach((s, n) => {
      expect(n - s).toBeGreaterThanOrEqual(Math.min(n, VERBATIM_MESSAGE_COUNT));
      expect(n - s).toBeLessThan(VERBATIM_MESSAGE_COUNT + 4);
      if (n) expect(s).toBeGreaterThanOrEqual(starts[n - 1]!);
    });
    expect(new Set(starts).size).toBe(6);
    expect(verbatimTurns(list(12)).map((t) => t.text)[0]).toBe("m4");
    expect(verbatimTurns(list(12)).at(-1)!.text).toBe("m11");
  });
});
