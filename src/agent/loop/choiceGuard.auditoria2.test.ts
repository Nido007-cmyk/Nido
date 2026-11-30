/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · auditoría profesional n.º 2,
 * sospechas resueltas en el barrido pre-versión:
 *
 * - S-C1 (BAJA): el consumo de la elección pendiente («¿cuál?»)
 *   en el bucle no miraba la vía sin persona. El armado sí
 *   tenía la guarda (L-28) y el cableado de producción no pasa
 *   el almacén a las corridas programadas, así que hoy lo
 *   salvaba el cableado, no el código: con
 *   restrictFastPathsToHandlers y el almacén armado, «la
 *   primera» EJECUTABA la lectura elegida. La cura es la
 *   defensa en profundidad que el frente diseñó: en vía sin
 *   persona la elección se olvida y el turno sigue, sin
 *   consumirla.
 * - S-D1 (BAJA): «anota: comprar leite» con la interfaz en
 *   portugués se confirmaba en español. La acción nace «es»
 *   (el verbo «anota» es compartido) y settleSharedLang
 *   desempata por el idioma de la interfaz, pero ES_ONLY
 *   llevaba «comprar» como marca solo española, y «comprar»
 *   es palabra compartida es/pt: el desempate nunca corría
 *   cuando el cuerpo empezaba por ella.
 */
import { describe, it, expect, vi } from "vitest";
import { runAgentLoop, type AgentEngine } from "./agentLoop";
import { extractToolAction, settleSharedLang, type PendingChoice } from "./toolRouter";
import type { ChoiceStore } from "./toolRouter";

function fakeEngine(responses: string[]): AgentEngine & { calls: unknown[][] } {
  const calls: unknown[][] = [];
  let i = 0;
  return {
    calls,
    generate: vi.fn(async (args: unknown) => {
      calls.push([args]);
      return responses[Math.min(i++, responses.length - 1)];
    }),
  } as AgentEngine & { calls: unknown[][] };
}

const pendingChoice = (): PendingChoice => ({
  action: "noteRead",
  candidates: [
    { id: "1", label: "receta pan", match: "receta pan" },
    { id: "2", label: "receta pollo", match: "receta pollo" },
  ],
  lang: "es",
  at: Date.now(),
});

const NOTES = [
  { id: "1", title: "receta pan" },
  { id: "2", title: "receta pollo" },
] as never;

describe("0.1.132 S-C1 · la vía sin persona no consume la elección pendiente", () => {
  it("con restricción: no lee la nota, olvida la elección y el turno sigue al modelo", async () => {
    const choiceStore: ChoiceStore = { current: pendingChoice() };
    const readNote = vi.fn(async () => "CONTENIDO DE LA NOTA");
    const engine = fakeEngine(["Respuesta del modelo."]);
    const result = await runAgentLoop("la primera", {
      engine,
      handlers: { read_note: readNote },
      loadMemory: async () => null,
      listNoteTitles: async () => NOTES,
      choiceStore,
      restrictFastPathsToHandlers: true,
    });
    expect(readNote).not.toHaveBeenCalled();
    expect(result.toolUses.map((u) => u.name)).not.toContain("read_note");
    expect(result.response).toBe("Respuesta del modelo.");
    expect(choiceStore.current).toBeNull();
  });

  it("control: con persona (sin restricción) la elección se consume como siempre", async () => {
    const choiceStore: ChoiceStore = { current: pendingChoice() };
    const engine = fakeEngine(["Respuesta del modelo."]);
    const result = await runAgentLoop("la primera", {
      engine,
      handlers: { read_note: async () => "CONTENIDO DE LA NOTA" },
      loadMemory: async () => null,
      listNoteTitles: async () => NOTES,
      choiceStore,
    });
    expect(result.toolUses.map((u) => u.name)).toContain("read_note");
    expect(result.response).toContain("CONTENIDO DE LA NOTA");
    expect(choiceStore.current).toBeNull();
  });
});

describe("0.1.132 S-D1 · «comprar» no es marca solo española en el desempate es/pt", () => {
  it("«anota: comprar leite» con la interfaz en pt se confirma en pt", () => {
    const a = extractToolAction("anota: comprar leite");
    expect(a?.kind).toBe("noteSave");
    expect(settleSharedLang(a!, "anota: comprar leite", "pt").lang).toBe("pt");
  });
  it("control: «anota: comprar el pan» con la interfaz en pt sigue en es («el» sí es marca)", () => {
    const a = extractToolAction("anota: comprar el pan");
    expect(settleSharedLang(a!, "anota: comprar el pan", "pt").lang).toBe("es");
  });
  it("control: con la interfaz en es, «comprar leite» no se mueve (no hay desempate que hacer)", () => {
    const a = extractToolAction("anota: comprar leite");
    expect(settleSharedLang(a!, "anota: comprar leite", "es").lang).toBe("es");
  });
});
