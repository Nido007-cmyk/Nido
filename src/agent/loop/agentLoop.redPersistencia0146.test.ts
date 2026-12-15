/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Auditoría de la casa sobre la 0.1.146 (A-02, A-03): un fallo de la
 * base al guardar o al leer la memoria no sale del turno como excepción
 * ni se calla. Cada caso fuerza el fallo y mira lo que la persona lee.
 * persistenceNet.guard.test.ts vigila la forma del código; aquí se
 * comprueba el comportamiento.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runAgentLoop, type AgentEngine } from "./agentLoop";

const fail = vi.hoisted(() => ({ reminder: false, fact: false, saved: [] as string[] }));

vi.mock("../memory/memoryStore", () => {
  // Auditoría 2026-12-15 (MF12): el store real devuelve también si lo creó.
  const m: Record<string, any> = {
  savePerson: vi.fn(async (p: { name: string }) => {
    fail.saved.push(`person:${p.name}`);
    return p;
  }),
  saveFact: vi.fn(async (f: { content: string }) => {
    if (fail.fact) throw new Error("disco lleno");
    fail.saved.push(`fact:${f.content}`);
    return f;
  }),
  saveReminder: vi.fn(async (r: { text: string }) => {
    if (fail.reminder) throw new Error("db bloqueada");
    fail.saved.push(`reminder:${r.text}`);
    return { id: "r1", ...r };
  }),
  };
  m.saveReminderWithStatus = async (r: any) => ({ reminder: await m.saveReminder(r), created: true });
  return m;
});

const engine: AgentEngine = { generate: vi.fn(async () => "MODELO") };
const send = (text: string, lang: "es" | "en" | "pt" = "es") =>
  runAgentLoop(text, { engine, handlers: {}, lang, loadMemory: async () => null });

beforeEach(() => {
  fail.reminder = false;
  fail.fact = false;
  fail.saved = [];
});

describe("A-03: guardar el recordatorio falla", () => {
  it("rama de los hechos con fecha: el hecho queda y se dice que el aviso no", async () => {
    fail.reminder = true;
    const r = await send("Mi cumpleaños es el 5 de mayo");
    expect(fail.saved.some((s) => s.startsWith("fact:"))).toBe(true);
    expect(r.response).toMatch(/recordatorio/i);
    expect(r.response).not.toBe("MODELO");
  });

  it("rama de personas con fecha: la persona queda y el turno no revienta", async () => {
    fail.reminder = true;
    const r = await send("Mi hermana se llama Ana y su cumpleaños es el 3 de junio");
    expect(r.response).not.toBe("MODELO");
    expect(fail.saved).toEqual(["person:Ana", "fact:Mi hermana se llama Ana y su cumpleaños es el 3 de junio"]);
    expect(r.response).toMatch(/recordaré a Ana/);
    expect(r.response).toMatch(/No pude guardar el recordatorio/);
  });
});

describe("A-03 (gemela hallada por la guarda): presentarse con el guardado roto", () => {
  it("«Me llamo Ruben» con la base rota responde que no se guardó", async () => {
    fail.fact = true;
    const r = await send("Me llamo Ruben");
    expect(r.response).not.toBe("MODELO");
    expect(fail.saved).toEqual([]);
  });
});

describe("A-02: la memoria no se pudo leer", () => {
  const broken = (lang: "es" | "en" | "pt") =>
    runAgentLoop("tell me something interesting", {
      engine,
      handlers: {},
      lang,
      loadMemory: async () => {
        throw new Error("db rota");
      },
    });
  it.each([
    ["es", /no pude leer tu memoria guardada/],
    ["en", /couldn.t read your saved memory/],
    ["pt", /mem[oó]ria/],
  ] as const)("%s: avisa y lo registra en la traza", async (lang, re) => {
    const r = await broken(lang);
    expect(r.response.startsWith("MODELO")).toBe(true);
    expect(r.response).toMatch(re);
    expect(r.routing?.memoryUnreadable).toBe(true);
  });
  it("sin fallo no hay aviso", async () => {
    const r = await send("dime algo interesante");
    expect(r.response).toBe("MODELO");
    expect(r.routing?.memoryUnreadable).toBeUndefined();
  });
});
