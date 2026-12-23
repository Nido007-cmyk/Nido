/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que NIDO dice después de usar una herramienta. En la tablet emulada
 * (2026-12-22), sin calendario en el teléfono, contestó «Listo, agendé…» sin
 * haber guardado nada: el texto de la herramienta empezaba por «No encontré»
 * y \b no ve frontera tras la «é».
 */
process.env.TZ = "America/Phoenix";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setPhoneFormat } from "../../utils/phoneFormat";
import { extractToolAction, HANDLER_FAILED_RE, reminderRepeatWhen, reminderWhen, runToolAction, type ToolRouterDeps } from "./toolRouter";

const NOW = new Date("2026-12-22T13:10:00Z"); // martes, 6:10 en Phoenix
beforeEach(() => setPhoneFormat({ region: "MX", clock24: false }));

describe("HANDLER_FAILED_RE: el texto de una herramienta que no pudo", () => {
  it.each([
    "No encontré ningún calendario en este teléfono.", "No encontre nada.", "No hay calendarios.", "No pude guardar el evento.", "Error: sin permiso",
    "NIDO no tiene permiso para leer el calendario.", "I couldn't find a calendar.", "I didn't find any calendar.", "There are no calendars.", "NIDO can't open that.",
    "Não encontrei nenhum calendário.", "Nao consegui salvar.", "Não há calendários.", "O NIDO não tem permissão.",
  ])("falló: %s", (t) => expect(HANDLER_FAILED_RE.test(t)).toBe(true));
  it.each([
    "Evento guardado: No hay excusas.", "Listo.", "Notas: 3", "Nota guardada: «No hay leche».", "Errores comunes · nota guardada", "Nothing to delete was left.", "Noé te espera a las 5.",
  ])("salió bien: %s", (t) => expect(HANDLER_FAILED_RE.test(t)).toBe(false));
});

describe("agendar sin calendario en el teléfono", () => {
  const deps = (text: string): ToolRouterDeps =>
    ({ now: () => NOW, isDisabled: () => false, dispatch: vi.fn(async () => ({ status: "executed", text })) }) as unknown as ToolRouterDeps;
  it.each([
    ["agenda dentista mañana a las 5 de la tarde", "No encontré ningún calendario en este teléfono."],
    ["add dentist to my calendar tomorrow at 5pm", "I couldn't find a calendar on this phone."],
  ])("%s", async (said, tool) => {
    const action = extractToolAction(said, NOW);
    expect(action?.kind).toBe("calendarCreate");
    const { response } = await runToolAction(action!, deps(tool));
    expect(response).toContain(tool.replace(/\.$/, ""));
    expect(response).not.toMatch(/^(?:listo|done|pronto)/i);
  });
});

describe("cuándo suena: con palabras de hoy", () => {
  const at = (iso: string, l: "es" | "en" | "pt") => reminderWhen(iso, l, NOW);
  it("hoy, mañana y el día que sea, con la hora del teléfono", () => {
    expect(at("2026-12-23T00:00:00Z", "es")).toBe(" hoy a las 5:00 p. m.");
    expect(at("2026-12-23T20:00:00Z", "es")).toBe(" mañana, miércoles, a la 1:00 p. m.");
    expect(at("2026-12-26T00:00:00Z", "es")).toBe(" el viernes, 25 de diciembre a las 5:00 p. m.");
    expect(at("2026-12-23T00:00:00Z", "en")).toBe(" today at 5:00 PM");
    expect(at("2026-12-23T20:00:00Z", "pt")).toMatch(/^ amanhã, quarta-feira, à 1:00/);
  });
  it("en 24 horas", () => {
    setPhoneFormat({ region: "ES", clock24: true });
    expect(at("2026-12-23T00:00:00Z", "es")).toBe(" hoy a las 17:00");
    expect(reminderRepeatWhen("2026-12-22T20:00:00Z", "day", "es")).toContain("13:00");
  });
});
