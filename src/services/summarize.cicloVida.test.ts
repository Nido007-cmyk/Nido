/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * summarize.cicloVida.test.ts — Lote de la casa (2026-11-29) ·
 * L-10 (#116, ciclo de vida): el resumen en segundo plano corre
 * sobre el motor compartido mientras la persona sigue en la
 * app, y BOAR pagó en esa costura el invariante de la vida tras
 * la espera: el trabajo cancelado o caducado re-comprueba su
 * vida tras cada espera, y si su conversación dejó de ser la
 * viva o el trabajo se canceló durante la generación, el
 * resumen se descarta y no se escribe.
 *
 * El hueco medido en este árbol: el llamador (ChatScreen)
 * escribía el resultado al volver, sin re-comprobar — la
 * escritura en memoria (`sessionSummaryRef`) es la de la
 * conversación VIVA, así que un resumen de la conversación
 * anterior podía aterrizar en la nueva. La pieza: el productor
 * acepta un ciclo de vida (`isCurrent`) y devuelve null al
 * descartar; el llamador lo pasa con la sesión capturada y no
 * escribe nada con null. Un fallo al asentar nunca toca lo ya
 * servido: si una pasada tardía falla, no escapa ningún
 * resumen parcial y el llamador conserva el anterior.
 *
 * Los casos de reclamación de la batería de PC no viajan: el
 * motor de este árbol serializa sus generate() desde la
 * auditoría de 2026-10-31 (M-6) y no trae superficie de
 * reclamación; la fórmula firmada de esta mitad es +4 (2R/2V).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const generateMock = vi.fn();
vi.mock("../inference/LlamaEngine", () => ({
  llamaEngine: {
    generate: (opts: any) => generateMock(opts),
    hasEmbeddedChatTemplate: () => false,
  },
}));

import { summarizeConversation, type SummarizeLifecycle } from "./summarize";
import type { ConversationTurn } from "../rag/pure";

const ONE_TURN: ConversationTurn[] = [{ role: "user", text: "Hola, ¿qué tal?" }];

/** Transcript de varias pasadas (el troceo de N-09). */
function manyTurns(): ConversationTurn[] {
  const turns: ConversationTurn[] = [];
  for (let i = 0; i < 30; i++) {
    turns.push({ role: "user", text: `turno ${i} ` + "z".repeat(200) });
  }
  return turns;
}

beforeEach(() => {
  generateMock.mockReset();
  generateMock.mockImplementation(async () => "resumen de la pasada");
});

describe("#116 · el resumen re-comprueba su vida tras la espera", () => {
  it("conversación cambiada durante la espera: el resumen no se escribe (se descarta)", async () => {
    let viva = true;
    const lifecycle: SummarizeLifecycle = { isCurrent: () => viva };
    generateMock.mockImplementation(async () => {
      // Mientras el motor generaba, la persona cambió de
      // conversación: este resumen ya no tiene casa.
      viva = false;
      return "resumen sin casa";
    });
    const out = await summarizeConversation(ONE_TURN, null, "es", lifecycle);
    expect(out).toBeNull();
  });

  it("cancelado durante la espera: el resumen no se escribe (se descarta)", async () => {
    const controller = new AbortController();
    const lifecycle: SummarizeLifecycle = { isCurrent: () => !controller.signal.aborted };
    generateMock.mockImplementation(async () => {
      controller.abort();
      return "resumen cancelado";
    });
    const out = await summarizeConversation(ONE_TURN, null, "es", lifecycle);
    expect(out).toBeNull();
  });

  it("el resumen bueno vuelve entero y rige desde el turno siguiente, como hoy", async () => {
    const lifecycle: SummarizeLifecycle = { isCurrent: () => true };
    const out = await summarizeConversation(ONE_TURN, null, "es", lifecycle);
    expect(out).toBe("resumen de la pasada");
  });
});

describe("el resumen se guarda pasada a pasada", () => {
  it("cada una dice cuántos turnos recoge, y al cortar solo se pierde la que iba a medias", async () => {
    const turns = manyTurns();
    const steps: Array<[string, number]> = [];
    let call = 0;
    generateMock.mockImplementation(async () => `pasada ${++call}`);
    const onStep = async (summary: string, n: number) => void steps.push([summary, n]);
    expect(await summarizeConversation(turns, null, "es", { isCurrent: () => true, onStep })).toBe(steps.at(-1)![0]);
    expect(steps.length).toBeGreaterThan(1);
    expect(steps.at(-1)![1]).toBe(turns.length);
    expect(steps.every(([, n], i) => i === 0 || n > steps[i - 1][1])).toBe(true);

    call = 0;
    const first = steps[0];
    steps.length = 0;
    generateMock.mockImplementation(async () => `pasada ${++call}`);
    expect(await summarizeConversation(turns, null, "es", { isCurrent: () => call < 2, onStep })).toBeNull();
    expect(steps).toEqual([first]);
  });
});

describe("#116 · el fallo al asentar no toca lo ya servido", () => {
  it("una pasada tardía que falla no deja escapar ningún resumen parcial", async () => {
    let call = 0;
    generateMock.mockImplementation(async () => {
      call++;
      if (call > 1) throw new Error("la segunda pasada cayó");
      return "resumen parcial que no debe escapar";
    });
    // Lo ya servido: el resumen anterior de la conversación,
    // que el llamador conserva si el productor no devuelve
    // uno nuevo entero.
    const served = { summary: "el resumen anterior, ya en el contexto" };
    await expect(summarizeConversation(manyTurns(), served.summary, "es")).rejects.toThrow(
      "la segunda pasada cayó",
    );
    expect(served.summary).toBe("el resumen anterior, ya en el contexto");
  });
});
