/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Batería adversaria DETERMINISTA permanente (escudo de la TANDA C,
 * auditoría ROMPER 2026-12-21, frente 2: F2-1…F2-9).
 *
 * Versiona, como casos ejecutables, todas las frases y cuentas que
 * la auditoría adversaria enumeró para la capa determinista y el
 * enrutador de herramientas, con sus controles limpios. Cualquier
 * cambio en actionRouter.ts, toolRouter.ts, calc.ts, convert.ts o
 * handlers.ts debe pasarla ENTERA en CI: es el escudo individual de
 * cada cura de la tanda y el conjunto que EC-7 (batería completa
 * pre-versión) engancha por nombre al barrido.
 *
 * Se invoca como cualquier suite del repo:
 *   npx vitest run src/agent/loop/determinista.romperTandaC.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  extractCalcAction,
  extractReminderAction,
  extractTimerAction,
  reminderInvalidWhen,
  timerOutOfRange,
} from "./actionRouter";
import { extractToolAction, runToolAction, type ToolRouterDeps } from "./toolRouter";
import { evaluateExpression } from "../tools/calc";
import { convertErrorMessage, ConvertError } from "../tools/convert";

const NOW = new Date(2026, 11, 21, 8, 0, 0); // 21-dic-2026 08:00

const deps: ToolRouterDeps = {
  dispatch: async () => ({ status: "executed", text: "ok" }),
  isDisabled: () => false,
  listNotes: async () => [],
  now: () => NOW,
};

describe("F2-1 · la fecha con forma de fracción y hora no crea nada en silencio", () => {
  it("«recuérdame el 03/04 a las 10 comprar pan» avisa y no crea", () => {
    expect(extractReminderAction("recuérdame el 03/04 a las 10 comprar pan", NOW)).toBeNull();
    expect(reminderInvalidWhen("recuérdame el 03/04 a las 10 comprar pan", NOW)).toBe(true);
  });
  it("«agenda dentista el 03/04 a las 10» sale invalidWhen, no un evento mañana", () => {
    const a = extractToolAction("agenda dentista el 03/04 a las 10", NOW);
    expect(a?.kind).toBe("calendarCreate");
    expect(a?.kind === "calendarCreate" && a.invalidWhen).toBe(true);
    expect(a?.kind === "calendarCreate" && a.start).toBeNull();
  });
  it("control: «recuérdame mañana a las 10 comprar pan» sigue creando", () => {
    const r = extractReminderAction("recuérdame mañana a las 10 comprar pan", NOW);
    expect(r?.text).toBe("comprar pan");
    expect(r?.dueAt).not.toBeNull();
  });
  it("control: la fracción de cocina sin hora no se marca («1/2 taza» no es orden)", () => {
    expect(reminderInvalidWhen("la receta lleva 1/2 taza de harina", NOW)).toBe(false);
  });
});

describe("F2-2 · la coma decimal española en el temporizador", () => {
  it("«1,5 horas» son 90 minutos", () => {
    expect(extractTimerAction("pon un temporizador de 1,5 horas")?.durationMs).toBe(90 * 60_000);
  });
  it("«2,5 minutos» enruta", () => {
    expect(extractTimerAction("pon un temporizador de 2,5 minutos")?.durationMs).toBe(150_000);
  });
  it("«0,5 minutos» son 30 s, nunca «cero»", () => {
    expect(extractTimerAction("pon un temporizador de 0,5 minutos")?.durationMs).toBe(30_000);
    expect(timerOutOfRange("pon un temporizador de 0,5 minutos")).toBeNull();
  });
  it("control EN: «1.5 hours» sin cambios", () => {
    expect(extractTimerAction("set a timer for 1.5 hours")?.durationMs).toBe(90 * 60_000);
  });
  it("control: «1,000 minutos» no se lee como decimal (miles ambiguo)", () => {
    expect(extractTimerAction("pon un temporizador de 1,000 minutos")).toBeNull();
  });
});

describe("F2-3 · el error honesto de conversión llega por la vía determinista", () => {
  it("«-500 grados fahrenheit a celsius» responde el aviso del cero absoluto", () => {
    const a = extractToolAction("convierte -500 grados fahrenheit a celsius", NOW);
    expect(a?.kind).toBe("convertError");
    expect(a?.kind === "convertError" && a.code).toBe("belowAbsoluteZero");
  });
  it("«-10 kelvin» responde el aviso del cero absoluto", () => {
    const a = extractToolAction("convierte -10 kelvin a celsius", NOW);
    expect(a?.kind === "convertError" && a.code).toBe("belowAbsoluteZero");
  });
  it("«1000 metros a kg» responde que miden cosas distintas", () => {
    const a = extractToolAction("convierte 1000 metros a kg", NOW);
    expect(a?.kind === "convertError" && a.code).toBe("mismatch");
  });
  it("el texto servido es el del handler (debajo del cero absoluto)", async () => {
    const a = extractToolAction("convierte -500 grados fahrenheit a celsius", NOW);
    if (a?.kind !== "convertError") throw new Error("sin acción convertError");
    const out = await runToolAction(a, deps);
    expect(out.response).toContain("por debajo del cero absoluto");
    expect(out.response).toBe(
      convertErrorMessage(new ConvertError("", "belowAbsoluteZero"), "es"),
    );
  });
  it("control: las conversiones válidas no cambian", () => {
    const a = extractToolAction("convierte 5 pies a cm", NOW);
    expect(a?.kind).toBe("convert");
    expect(a?.kind === "convert" && a.value).toBe(5);
  });
});

describe("F2-4 · una sola semántica de porcentaje en las dos rutas", () => {
  it("la herramienta calculate: «100+10%» = 110", () => {
    expect(evaluateExpression("100+10%")).toBe(110);
  });
  it("la vía rápida da lo mismo", () => {
    expect(extractCalcAction("cuánto es 100+10%")?.result).toBeCloseTo(110, 9);
  });
  it("«100-30%» = 70 en la herramienta (antes 99,7)", () => {
    expect(evaluateExpression("100-30%")).toBe(70);
    expect(evaluateExpression("200+15%")).toBe(230);
  });
  it("controles: el % a secas sigue valiendo /100", () => {
    expect(evaluateExpression("15%")).toBe(0.15);
    expect(evaluateExpression("(15%+8%)*1200")).toBe(276);
    expect(evaluateExpression("10%3")).toBe(1);
    expect(evaluateExpression("15%*200")).toBe(30);
  });
});

describe("F2-5 · NaN no es «demasiado grande»", () => {
  it("«(-8)^(1/3)» se clasifica sin resultado real", () => {
    let code = "";
    try {
      evaluateExpression("(-8)^(1/3)");
    } catch (e) {
      code = (e as { code?: string }).code ?? "";
    }
    expect(code).toBe("noRealResult");
  });
  it("la vía rápida lo dice con su marca, no con tooLarge", () => {
    const a = extractCalcAction("cuánto es (-8)^(1/3)");
    expect(a?.noRealResult).toBe(true);
    expect(a?.tooLarge).toBeUndefined();
  });
  it("control: «10^1000» sigue siendo demasiado grande", () => {
    expect(extractCalcAction("cuánto es 10^1000")?.tooLarge).toBe(true);
  });
});

describe("F2-6 · el hueco y el solape de DST se avisan", () => {
  let prevTz: string | undefined;
  beforeAll(() => {
    prevTz = process.env.TZ;
    process.env.TZ = "America/New_York";
  });
  afterAll(() => {
    if (prevTz === undefined) delete process.env.TZ;
    else process.env.TZ = prevTz;
  });

  it("02:30 del 8-mar-2026 (hueco) nace a las 3:30 con su nota", () => {
    const feb = new Date(2026, 1, 10, 8, 0, 0);
    const r = extractReminderAction("recuérdame el 8 de marzo de 2026 a las 2:30 de la mañana llamar al banco", feb);
    expect(r).not.toBeNull();
    const d = new Date(r!.dueAt!);
    expect([d.getHours(), d.getMinutes()]).toEqual([3, 30]);
    expect(r?.dstNote?.kind).toBe("gap");
    expect(r?.dstNote?.requested).toBe("2:30");
    expect(r?.dstNote?.actual).toBe("3:30");
  });
  it("1:30 del 1-nov-2026 (solape) avisa de la elección", () => {
    const oct = new Date(2026, 9, 20, 8, 0, 0);
    const r = extractReminderAction("recuérdame el 1 de noviembre de 2026 a la 1:30 de la mañana llamar al banco", oct);
    expect(r?.dstNote?.kind).toBe("overlap");
    const d = new Date(r!.dueAt!);
    expect([d.getHours(), d.getMinutes()]).toEqual([1, 30]);
  });
  it("el evento de calendario lleva la misma nota y la respuesta la dice", async () => {
    const feb = new Date(2026, 1, 10, 8, 0, 0);
    const a = extractToolAction("agenda revisión el 8 de marzo de 2026 a las 2:30 de la mañana", feb);
    expect(a?.kind === "calendarCreate" && a.dstNote?.kind).toBe("gap");
    if (a?.kind !== "calendarCreate") throw new Error("sin evento");
    const out = await runToolAction(a, { ...deps, now: () => feb });
    expect(out.response).toContain("cambio de horario");
    expect(out.response).toContain("3:30");
  });
  it("control: una hora normal no lleva nota", () => {
    const feb = new Date(2026, 1, 10, 8, 0, 0);
    const r = extractReminderAction("recuérdame el 9 de marzo de 2026 a las 2:30 de la mañana llamar al banco", feb);
    expect(r).not.toBeNull();
    expect(r?.dstNote).toBeUndefined();
  });
});

describe("F2-7 · residuos menores", () => {
  it("«a las 12 del mediodía» no deja «del» en el título", () => {
    const r = extractReminderAction("recuérdame a las 12 del mediodía comprar pan", NOW);
    expect(r?.text).toBe("comprar pan");
  });
  it("«100 menos 30 por ciento» sin «de» = 70", () => {
    expect(extractCalcAction("cuánto es 100 menos 30 por ciento")?.result).toBe(70);
  });
  it("control: «15 por ciento de 200» sigue = 30", () => {
    expect(extractCalcAction("cuánto es 15 por ciento de 200")?.result).toBe(30);
  });
});

describe("F2-8 · la hora de otra ciudad: honestidad determinista", () => {
  const FRASES: Array<[string, "es" | "en" | "pt", string]> = [
    ["qué hora es en Tokio", "es", "Tokio"],
    ["qué hora es en Londres", "es", "Londres"],
    ["qué hora es en Nueva York", "es", "Nueva York"],
    ["what time is it in Tokyo", "en", "Tokyo"],
    ["what time is it in London", "en", "London"],
    ["what time is it in New York", "en", "New York"],
    ["que horas são em Tóquio", "pt", "Tóquio"],
    ["que horas são em Londres", "pt", "Londres"],
    ["que horas são em Nova York", "pt", "Nova York"],
  ];
  it("las 9 frases auditadas enrutan a timeOtherCity en su idioma", () => {
    for (const [frase, lang, city] of FRASES) {
      const a = extractToolAction(frase, NOW);
      expect(a?.kind, frase).toBe("timeOtherCity");
      expect(a?.kind === "timeOtherCity" && a.lang).toBe(lang);
      expect(a?.kind === "timeOtherCity" && a.city).toBe(city);
    }
  });
  // Tokio y las demás las contesta instant/zones.ts con los husos del
  // teléfono; aquí llega solo el nombre que no está en su tabla.
  it("de un sitio que no conoce no se inventa la hora", async () => {
    const a = extractToolAction("qué hora es en Nárnia", NOW);
    if (a?.kind !== "timeOtherCity") throw new Error("sin acción");
    const out = await runToolAction(a, deps);
    expect(out.response).toContain("Nárnia");
    expect(out.response).toContain("inventada");
    expect(out.response).not.toMatch(/\d:\d\d/);
  });
  it("control: «qué hora es» local sigue enrutando a time", () => {
    expect(extractToolAction("qué hora es", NOW)?.kind).toBe("time");
    expect(extractToolAction("what time is it", NOW)?.kind).toBe("time");
    expect(extractToolAction("que horas são", NOW)?.kind).toBe("time");
  });
});

describe("F2-9 · conversiones compuestas: la suma de la misma dimensión", () => {
  it("«5 pies 6 pulgadas a cm» convierte el total (167,64 cm vía handler)", () => {
    const a = extractToolAction("convierte 5 pies 6 pulgadas a cm", NOW);
    expect(a?.kind).toBe("convert");
    expect(a?.kind === "convert" && a.value).toBeCloseTo(5.5, 9);
    expect(a?.kind === "convert" && a.to).toBe("cm");
  });
  it("«5 feet 6 inches to cm» (EN) convierte el total", () => {
    const a = extractToolAction("5 feet 6 inches to cm", NOW);
    expect(a?.kind === "convert" && a.value).toBeCloseTo(5.5, 9);
  });
  it("«1 hora 30 minutos a minutos» convierte el total (90 min)", () => {
    const a = extractToolAction("convierte 1 hora 30 minutos a minutos", NOW);
    expect(a?.kind).toBe("convert");
    expect(a?.kind === "convert" && a.value).toBeCloseTo(1.5, 9);
    expect(a?.kind === "convert" && a.to).toBe("minutos");
  });
  it("«1 hour 30 minutes to minutes» (EN) convierte el total", () => {
    const a = extractToolAction("1 hour 30 minutes to minutes", NOW);
    expect(a?.kind === "convert" && a.value).toBeCloseTo(1.5, 9);
  });
  it("control: las simples no cambian", () => {
    const a = extractToolAction("convierte 2 horas a minutos", NOW);
    expect(a?.kind === "convert" && a.value).toBe(2);
  });
  it("control: dimensiones mezcladas no componen («5 pies 6 kilos a cm»)", () => {
    expect(extractToolAction("convierte 5 pies 6 kilos a cm", NOW)).toBeNull();
  });
});
