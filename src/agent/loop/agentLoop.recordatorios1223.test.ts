/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría del móvil del 2026-12-23 (IN-4, IN-5, IN-13, IN-14, I-07), de
// la frase a la respuesta: lo que la persona lee y lo que se guarda.
// now = miércoles 23 de diciembre de 2026, 10:00 local.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { runAgentLoop, type AgentEngine } from "./agentLoop";

const store = vi.hoisted(() => ({ reminders: [] as Array<{ text: string; dueAt?: string | null; repeat?: string | null }> }));
vi.mock("../memory/memoryStore", () => {
  const m: Record<string, any> = {
    saveReminder: vi.fn(async (r: { text: string; dueAt?: string | null }) => {
      store.reminders.push(r);
      return { id: `r${store.reminders.length}`, ...r };
    }),
  };
  m.saveReminderWithStatus = async (r: any) => ({ reminder: await m.saveReminder(r), created: true });
  return m;
});

const engine = (): AgentEngine & { calls: number } => {
  const e = { calls: 0, generate: vi.fn(async () => { e.calls++; return "RESPUESTA DEL MODELO"; }) };
  return e as never;
};
const send = async (text: string, lang: "es" | "en" | "pt" = "es") => {
  const e = engine();
  const r = await runAgentLoop(text, { engine: e, handlers: {}, lang, loadMemory: async () => ({ facts: [], preferences: [], people: [], recentLog: [] }) });
  return { response: r.response, modelCalls: e.calls };
};

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0, 0));
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  store.reminders.length = 0;
});

describe("lo que no se crea se dice con su causa, sin llamar al modelo", () => {
  it.each([
    ["recuérdame hoy a las 9 de la mañana comprar pan", "es", "Esa fecha u hora ya pasó"],
    ["remind me today at 9 am to buy bread", "en", "has already passed"],
    ["lembre-me hoje às 9 da manhã de comprar pão", "pt", "já passou"],
    // Dicho de otra forma («me puedes recordar…», «avísame…»), la hora pasada
    // también se dice en vez de ir al modelo.
    ["me puedes recordar hoy a las 9 de la mañana comprar pan", "es", "Esa fecha u hora ya pasó"],
    ["avísame hoy a las 9 de la mañana que tengo que llamar a mi tía", "es", "Esa fecha u hora ya pasó"],
    ["recuérdame hoy comprar pan", "es", "¿A qué hora de hoy?"],
    ["recuérdame el 22 de diciembre llamar", "es", "Esa fecha u hora ya pasó"],
    ["recuérdame el martes 28 a las 9 llamar", "es", "El 28 no es martes, es lunes"],
    ["remind me on tuesday 28 at 9 to call", "en", "The 28th isn't a Tuesday, it's a Monday"],
    ["recuérdame a las 9 hora de Madrid llamar", "es", "la hora de tu teléfono"],
    ["remind me at 9 am EST to call", "en", "your phone's time"],
    ["lembra-me às 9 horário de Brasília de ligar", "pt", "a hora do seu telefone"],
    ["recuérdame el año que viene renovar el pasaporte", "es", "¿Qué día exactamente?"],
    ["remind me next year to renew my passport", "en", "Which day exactly?"],
    ["recuérdame en 100000 años beber", "es", "como mucho a un año"],
    ["recuérdame en 0 minutos beber", "es", "No reconozco esa hora o fecha"],
    ["recuérdame tomar antibiótico durante 7 días", "es", "Para avisarte durante 7 días necesito la hora"],
    ["remind me to take the antibiotic for 7 days", "en", "To remind you for 7 days I need the time"],
    ["me lembra de tomar o antibiótico durante 7 dias", "pt", "Para te lembrar durante 7 dias preciso da hora"],
  ] as const)("%s", async (q, lang, says) => {
    const { response, modelCalls } = await send(q, lang);
    expect(response).toContain(says);
    expect(store.reminders).toEqual([]);
    expect(modelCalls).toBe(0);
  });
});

describe("lo que sí se crea, y lo que la respuesta avisa", () => {
  it("una fecha de hace más de una semana queda para el año que viene, y se dice", async () => {
    const { response } = await send("recuérdame el 10 de diciembre pagar la luz");
    expect(store.reminders).toHaveLength(1);
    expect(new Date(store.reminders[0]!.dueAt!).getFullYear()).toBe(2027);
    expect(response).toContain("esa fecha ya pasó este año, así que queda para 2027");
  });
  it("«às 19 de jantar» es esta noche", async () => {
    await send("me lembre às 19 de jantar", "pt");
    expect(store.reminders).toHaveLength(1);
    const d = new Date(store.reminders[0]!.dueAt!);
    expect([d.getMonth(), d.getDate(), d.getHours()]).toEqual([11, 23, 19]);
  });
  it("«todo dia 10» es mensual", async () => {
    await send("me lembra todo dia 10 de pagar o aluguel", "pt");
    expect(store.reminders).toEqual([expect.objectContaining({ text: "pagar o aluguel", repeat: "month" })]);
  });
  it("«recuérdame más tarde llamar a mamá» se guarda y pregunta para cuándo", async () => {
    const { response } = await send("recuérdame más tarde llamar a mamá");
    expect(store.reminders).toEqual([expect.objectContaining({ text: "llamar a mamá", dueAt: null })]);
    expect(response).toContain("¿Para cuándo");
  });
  it("«cada 8 horas durante 7 días» son 21 avisos que se acaban", async () => {
    const { response } = await send("recuérdame tomar antibiótico cada 8 horas durante 7 días");
    expect(store.reminders).toHaveLength(21);
    expect(store.reminders.every((r) => !r.repeat && r.text === "tomar antibiótico")).toBe(true);
    expect(response).toContain("guardé 21 recordatorios");
    expect(response).not.toContain("hasta que los borres");
  });
  it("«a las 8 y a las 20 durante 7 días» son 14", async () => {
    await send("recuérdame tomar la pastilla a las 8 y a las 20 durante 7 días");
    expect(store.reminders).toHaveLength(14);
  });
  it("lo que no cabe queda diario y se dice que sonará hasta que se borre", async () => {
    const { response } = await send("recuérdame cada hora durante 7 días beber agua");
    expect(store.reminders.every((r) => r.repeat === "day")).toBe(true);
    expect(response).toContain("sonarán cada día hasta que los borres");
  });
});
