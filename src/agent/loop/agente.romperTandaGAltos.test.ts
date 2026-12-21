/**
 * ROMPER · Tanda G-altos (auditoría adversaria 2026-12-21) — escudo
 * permanente de F7-4 y F7-5. Lo engancha EC-7 en el barrido
 * pre-versión, como a las baterías de las tandas A/B/C.
 *
 * F7-4 (ALTO): al agotarse los pasos, la generación final emitía
 * llamadas que finalizeResponse retiraba del texto pero cuyas
 * afirmaciones de cumplimiento se servían a secas («Listo, ya creé
 * tu recordatorio» con el handler ejecutado 0 veces). Cura: el
 * cierre registra las llamadas descartadas de la última generación
 * y añade la nota determinista de incompleto (stepsExhausted,
 * trilingüe), la misma vara que la nota de corte por tokens.
 *
 * F7-5 (ALTO): dispatchGeneration despachaba la cola preescrita de
 * una generación entera a ciegas (dispatchToolCall oculta el
 * status). Cura: despacho con dispatchToolCallDetailed; ante
 * failed/blocked/cancelled el resto de la cola de ESA generación no
 * se ejecuta y su observación dice que no se ejecutó.
 */
import { describe, it, expect, vi } from "vitest";
import { runAgentLoop, type AgentEngine } from "./agentLoop";
import { agentFallbackText } from "./fallbackText";

function fakeEngine(responses: string[]): AgentEngine & { calls: any[] } {
  const calls: any[] = [];
  let i = 0;
  return {
    calls,
    generate: vi.fn(async (args: any) => {
      calls.push(args);
      return responses[Math.min(i++, responses.length - 1)];
    }),
  } as any;
}
const toolBlock = (name: string, args: Record<string, unknown>) =>
  "```tool\n" + JSON.stringify({ name, arguments: args }) + "\n```";
const noMemory = async () => null;

const NOTE_ES = agentFallbackText("stepsExhausted", "es");
const NOTE_EN = agentFallbackText("stepsExhausted", "en");
const NOTE_PT = agentFallbackText("stepsExhausted", "pt");

describe("F7-4 · pasos agotados: ninguna afirmación de una llamada descartada se sirve a secas", () => {
  it("la generación final afirma un recordatorio nunca creado: la respuesta lleva la nota de incompleto", async () => {
    let reminderExec = 0;
    const stepGen = "Voy a consultar la hora.\n" + toolBlock("device_time", {});
    const finalGen =
      "Listo, ya creé tu recordatorio para mañana a las 9.\n" +
      toolBlock("create_reminder", { text: "dentista", at: "2026-12-22T09:00:00" });
    const engine = fakeEngine([stepGen, stepGen, stepGen, finalGen]);
    const result = await runAgentLoop("oye, ¿qué hora es ahora mismo?", {
      engine,
      handlers: {
        device_time: async () => "10:30",
        create_reminder: async () => {
          reminderExec++;
          return "creado";
        },
      },
      loadMemory: noMemory,
    });
    expect(reminderExec).toBe(0); // la llamada de la generación final no se despacha
    // X-05 (2026-12-21): antes la prosa falsa quedaba con la nota detrás.
    // Ahora la promesa sin acción ejecutada no se sirve en absoluto.
    expect(result.response).not.toContain("ya creé tu recordatorio");
    expect(result.response).toContain("No he hecho ningún cambio");
    expect(result.response).toContain(NOTE_ES);
  });

  it("control: la generación final sin llamadas no lleva nota", async () => {
    const stepGen = "Voy a consultar la hora.\n" + toolBlock("device_time", {});
    const engine = fakeEngine([stepGen, stepGen, stepGen, "Son las 10:30."]);
    const result = await runAgentLoop("oye, ¿qué hora es ahora mismo?", {
      engine,
      handlers: { device_time: async () => "10:30" },
      loadMemory: noMemory,
    });
    expect(result.response).toContain("10:30");
    expect(result.response).not.toContain(NOTE_ES);
  });

  it("control: un turno que termina dentro de los pasos no lleva nota", async () => {
    const engine = fakeEngine([
      "Voy a consultar la hora.\n" + toolBlock("device_time", {}),
      "Son las 10:30.",
    ]);
    const result = await runAgentLoop("oye, ¿qué hora es ahora mismo?", {
      engine,
      handlers: { device_time: async () => "10:30" },
      loadMemory: noMemory,
    });
    expect(result.response).toContain("10:30");
    expect(result.response).not.toContain(NOTE_ES);
  });

  it("la nota sale en el idioma del turno (en)", async () => {
    const stepGen = "Let me check the time.\n" + toolBlock("device_time", {});
    const finalGen =
      "Done, I created your reminder for tomorrow at 9.\n" +
      toolBlock("create_reminder", { text: "dentist", at: "2026-12-22T09:00:00" });
    const engine = fakeEngine([stepGen, stepGen, stepGen, finalGen]);
    const result = await runAgentLoop("hey, what time is it right now?", {
      engine,
      handlers: {
        device_time: async () => "10:30",
        create_reminder: async () => "created",
      },
      loadMemory: noMemory,
      lang: "en",
    } as any);
    expect(result.response).toContain(NOTE_EN);
    expect(result.response).not.toContain(NOTE_ES);
  });

  it("la nota sale en el idioma del turno (pt)", async () => {
    const stepGen = "Vou consultar a hora.\n" + toolBlock("device_time", {});
    const finalGen =
      "Pronto, já criei seu lembrete para amanhã às 9.\n" +
      toolBlock("create_reminder", { text: "dentista", at: "2026-12-22T09:00:00" });
    const engine = fakeEngine([stepGen, stepGen, stepGen, finalGen]);
    const result = await runAgentLoop("podes ajudar-me com uma tarefa?", {
      engine,
      handlers: {
        device_time: async () => "10:30",
        create_reminder: async () => "criado",
      },
      loadMemory: noMemory,
      lang: "pt",
    } as any);
    expect(result.response).toContain(NOTE_PT);
    expect(result.response).not.toContain(NOTE_ES);
  });
});

describe("F7-5 · la cola preescrita se detiene ante un fallo, un bloqueo o una cancelación", () => {
  it("tras el fallo de la 1ª, la 2ª NO se ejecuta y su observación dice que no se ejecutó", async () => {
    let secondExec = 0;
    const gen =
      toolBlock("device_time", {}) + "\n" + toolBlock("calculate", { expression: "1+1" });
    const engine = fakeEngine([gen, "Respuesta final."]);
    const result = await runAgentLoop("oye, ¿qué hora es ahora mismo?", {
      engine,
      handlers: {
        device_time: async () => {
          throw new Error("GPS/time boom");
        },
        calculate: async () => {
          secondExec++;
          return "2";
        },
      },
      loadMemory: noMemory,
    });
    expect(secondExec).toBe(0);
    expect(result.toolUses.map((t) => t.name)).toEqual(["device_time"]);
    // La observación que ve la siguiente generación nombra la llamada
    // detenida y dice que no se ejecutó.
    const seenByModel = engine.calls
      .slice(1)
      .flatMap((c: any) => (c.messages ?? []).map((m: any) => String(m.content ?? "")))
      .join("\n");
    expect(seenByModel).toContain("[calculate] No ejecutada");
  });

  it("control: dos llamadas que aciertan se ejecutan enteras", async () => {
    let secondExec = 0;
    const gen =
      toolBlock("device_time", {}) + "\n" + toolBlock("calculate", { expression: "1+1" });
    const engine = fakeEngine([gen, "Respuesta final."]);
    const result = await runAgentLoop("oye, ¿qué hora es ahora mismo?", {
      engine,
      handlers: {
        device_time: async () => "10:30",
        calculate: async () => {
          secondExec++;
          return "2";
        },
      },
      loadMemory: noMemory,
    });
    expect(secondExec).toBe(1);
    expect(result.toolUses.map((t) => t.name)).toEqual(["device_time", "calculate"]);
  });

  it("control: un error de validación (invalid) no detiene la cola", async () => {
    let secondExec = 0;
    const gen =
      toolBlock("herramienta_fantasma", {}) + "\n" + toolBlock("calculate", { expression: "1+1" });
    const engine = fakeEngine([gen, "Respuesta final."]);
    const result = await runAgentLoop("oye, ¿qué hora es ahora mismo?", {
      engine,
      handlers: {
        calculate: async () => {
          secondExec++;
          return "2";
        },
      },
      loadMemory: noMemory,
    });
    expect(secondExec).toBe(1);
    expect(result.toolUses.map((t) => t.name)).toContain("calculate");
  });
});
