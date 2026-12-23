/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría del móvil del 2026-12-23 (área interfaz, IN-*) y lo que
// quedaba a medias de la del 19 dic (I-06, I-07): fechas de los
// recordatorios y del calendario en es/en/pt. Cada caso falla sin su
// arreglo. now = miércoles 23 de diciembre de 2026, 10:00 local.
import { describe, expect, it, vi } from "vitest";
import { extractReminderAction, reminderInvalidWhen } from "./actionRouter";
import { extractDateISO } from "./rememberRouter";
import { extractToolAction } from "./toolRouter";

const NOW = new Date(2026, 11, 23, 10, 0, 0);
const fmt = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const rem = (s: string) => {
  const r = extractReminderAction(s, NOW);
  return r ? { text: r.text, at: fmt(r.dueAt), repeat: r.repeat ?? null } : null;
};
const cal = (s: string): any => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  try {
    return extractToolAction(s);
  } finally {
    vi.useRealTimers();
  }
};

describe("IN-1 · «de» + verbo no es un mes abreviado", () => {
  it.each([
    ["me lembre às 19 de jantar", "jantar", "2026-12-23 19:00"],
    ["lembra-me às 7 da noite de jantar com a Ana", "jantar com a Ana", "2026-12-23 19:00"],
    ["lembra-me às 7 de marcar consulta", "marcar consulta", "2026-12-23 19:00"],
    ["lembra-me às 9 de juntar dinheiro", "juntar dinheiro", "2026-12-24 9:00"],
    ["lembra-me às 10 de decidir", "decidir", "2026-12-24 10:00"],
    ["lembra-me às 6 de outra coisa", "outra coisa", "2026-12-23 18:00"],
    ["lembra-me às 8 de setar o alarme", "setar o alarme", "2026-12-24 8:00"],
    ["lembra-me às 11 de abrir a loja", "abrir a loja", "2026-12-23 11:00"],
    ["lembra-me no dia 24/12 às 20 de jantar", "jantar", "2026-12-24 20:00"],
    ["recuérdame a las 10 de abrir la tienda", "abrir la tienda", "2026-12-24 10:00"],
    ["recuérdame a las 9 de juntar dinero", "juntar dinero", "2026-12-24 9:00"],
    ["recuérdame a las 7 de marcar al médico", "marcar al médico", "2026-12-23 19:00"],
    ["recuérdame a las 6 de octavo piso", "octavo piso", "2026-12-23 18:00"],
    ["remind me at 7 to call Omar 5 times", "call Omar 5 times", "2026-12-23 19:00"],
  ])("%s", (q, text, at) => {
    expect(rem(q)).toEqual({ text, at, repeat: null });
  });
  it.each([
    ["recuérdame el 15 de mar. pagar", "pagar", "2027-3-15 9:00"],
    ["recuérdame el 15 de marzo pagar", "pagar", "2027-3-15 9:00"],
    ["lembra-me em 15 de jan de pagar", "pagar", "2027-1-15 9:00"],
    ["lembra-me em 6 de out às 10 de pagar", "pagar", "2027-10-6 10:00"],
    ["remind me on Jan. 15 to pay", "pay", "2027-1-15 9:00"],
  ])("control, el mes abreviado sigue siendo mes: %s", (q, text, at) => {
    expect(rem(q)).toEqual({ text, at, repeat: null });
  });
  it("el calendario igual: «crea un evento a las 10 de abrir la tienda» es mañana a las 10", () => {
    const a = cal("crea un evento a las 10 de abrir la tienda");
    expect(a?.kind).toBe("calendarCreate");
    expect(fmt(a.start)).toBe("2026-12-24 10:00");
  });
  it("y el «no dia» sale del título del evento", () => {
    const a = cal("cria um evento no dia 24/12 às 20 jantar");
    expect(fmt(a.start)).toBe("2026-12-24 20:00");
    expect(a.title).toBe("jantar");
  });
  it("la memoria tampoco lee «de maionese» como mayo", () => {
    expect(extractDateISO("o bolo de 15 de maionese")).toBeNull();
    expect(extractDateISO("o aniversário é 15 de maio")).not.toBeNull();
    expect(extractDateISO("la cita es el 3 de marzo")).not.toBeNull();
  });
  it("y no se crea aviso con fecha inválida", () => {
    expect(reminderInvalidWhen("me lembre às 19 de jantar", NOW)).toBe(false);
  });
});
