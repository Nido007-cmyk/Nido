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

describe("IN-2 · «todo dia 10», «cada día 5»: cada mes ese día", () => {
  it.each([
    ["me lembra todo dia 10 de pagar o aluguel", "pagar o aluguel", "2027-1-10 9:00"],
    ["me lembre todo dia 5 de pagar a conta de luz", "pagar a conta de luz", "2027-1-5 9:00"],
    ["me lembra todo dia 15 do mês de pagar", "pagar", "2027-1-15 9:00"],
    ["me lembra todos os dias 7 de regar", "regar", "2027-1-7 9:00"],
    ["me lembra todo dia dez do mês de pagar", "pagar", "2027-1-10 9:00"],
    ["recuérdame cada día 5 pagar la luz", "pagar la luz", "2027-1-5 9:00"],
    ["recuérdame todos los días 5 pagar", "pagar", "2027-1-5 9:00"],
    ["recuérdame pagar la luz cada día 5", "pagar la luz", "2027-1-5 9:00"],
    ["recuérdame cada día 5 del mes pagar", "pagar", "2027-1-5 9:00"],
    ["recuérdame todo dia 10 a las 8 pagar", "pagar", "2027-1-10 8:00"],
    ["recuérdame cada día 28 pagar el alquiler", "pagar el alquiler", "2026-12-28 9:00"],
  ])("%s", (q, text, at) => {
    expect(rem(q)).toEqual({ text, at, repeat: "month" });
  });
  it.each([
    ["recuérdame tomar cada día 2 pastillas", "tomar 2 pastillas"],
    ["recuérdame cada día 5 minutos de ejercicio", "5 minutos de ejercicio"],
    ["recuérdame cada día 3 veces beber agua", "3 veces beber agua"],
    ["recuérdame cada día a las 9 tomar la pastilla", "tomar la pastilla"],
    ["me lembra todo dia às 10 de beber água", "beber água"],
  ])("control, siguen siendo diarios: %s", (q, text) => {
    const r = rem(q);
    expect(r?.repeat).toBe("day");
    expect(r?.text).toBe(text);
  });
});

describe("IN-3 · el día dicho delante de «de cada mes»", () => {
  it.each([
    ["recuérdame todos los 5 de cada mes pagar", "pagar", "2027-1-5 9:00"],
    ["recuérdame los días 5 de cada mes pagar el alquiler", "pagar el alquiler", "2027-1-5 9:00"],
    ["recuérdame pagar 5 de cada mes", "pagar", "2027-1-5 9:00"],
    ["recuérdame el quince de cada mes pagar", "pagar", "2027-1-15 9:00"],
    ["recuérdame el día veintiuno de cada mes pagar", "pagar", "2027-1-21 9:00"],
    ["recuérdame el primero de cada mes pagar", "pagar", "2027-1-1 9:00"],
    ["me lembra no dia 10 de cada mês de pagar", "pagar", "2027-1-10 9:00"],
    ["me lembra todos os 25 de cada mês de pagar", "pagar", "2026-12-25 9:00"],
    ["me lembra o primeiro dia de cada mês de pagar", "pagar", "2027-1-1 9:00"],
    ["remind me on the first of every month to pay rent", "pay rent", "2027-1-1 9:00"],
    ["remind me on the 5th of every month to pay", "pay", "2027-1-5 9:00"],
  ])("%s", (q, text, at) => {
    expect(rem(q)).toEqual({ text, at, repeat: "month" });
  });
  it.each(["recuérdame el último día de cada mes pagar", "remind me on the last day of every month to pay", "me lembra no último dia de cada mês de pagar", "recuérdame el 40 de cada mes pagar"])(
    "un día que no se puede programar se pregunta, no se inventa: %s",
    (q) => {
      expect(extractReminderAction(q, NOW)).toBeNull();
      expect(reminderInvalidWhen(q, NOW)).toBe(true);
    },
  );
});
