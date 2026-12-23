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
import { extractReminderAction, reminderInvalidReason, reminderInvalidWhen } from "./actionRouter";
import { extractDateISO } from "./rememberRouter";
import { extractToolAction, invalidWhenMessage, routerMessage } from "./toolRouter";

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

const why = (s: string) => reminderInvalidReason(s, NOW);

describe("I-06 · desfases imposibles: no se guarda nada sin fecha", () => {
  it.each([
    ["recuérdame en 0 minutos beber", "impossible"],
    ["recuérdame en -5 minutos beber", "impossible"],
    ["remind me in 0 minutes to drink", "impossible"],
    ["lembra-me em 0 minutos de beber", "impossible"],
    ["recuérdame en 999999999 minutos beber", "tooFar"],
    ["recuérdame en 100000 años beber", "tooFar"],
    ["recuérdame dentro de 1000 días beber", "tooFar"],
    ["remind me in 500 days to drink", "tooFar"],
    ["lembra-me daqui a 2 anos de renovar", "tooFar"],
    ["recuérdame anteayer pagar", "past"],
    ["recuérdame antier pagar", "past"],
    ["lembra-me anteontem de pagar", "past"],
    ["remind me the day before yesterday to pay", "past"],
    ["recuérdame el 1 de enero de 99999 comprar pan", "impossible"],
    ["recuérdame el 1 de enero de 2300 comprar pan", "impossible"],
    ["remind me on January 1, 99999 to buy bread", "impossible"],
  ])("%s → %s", (q, kind) => {
    expect(extractReminderAction(q, NOW)).toBeNull();
    expect(why(q)?.kind).toBe(kind);
  });
  it.each([
    ["recuérdame en un minuto beber", "beber", "2026-12-23 10:01"],
    ["recuérdame dentro de 1 año renovar", "renovar", "2027-12-23 10:00"],
    ["recuérdame el 1 de enero de 2030 comprar pan", "comprar pan", "2030-1-1 9:00"],
  ])("control: %s", (q, text, at) => {
    expect(rem(q)).toEqual({ text, at, repeat: null });
  });
});

describe("I-07 · «hoy» a una hora que ya pasó no salta a mañana en silencio", () => {
  it.each([
    "recuérdame hoy a las 9 de la mañana comprar pan",
    "remind me today at 9 am to buy bread",
    "lembre-me hoje às 9 da manhã de comprar pão",
    "recuérdame hoy a las 9:30 de la mañana comprar pan",
    "recuérdame a las 8 de la mañana de hoy comprar pan",
  ])("%s → ya pasó", (q) => {
    expect(extractReminderAction(q, NOW)).toBeNull();
    expect(why(q)?.kind).toBe("past");
  });
  it.each(["recuérdame hoy comprar pan", "remind me today to buy bread", "lembra-me hoje de comprar pão"])("«%s» a las 10: se pide la hora", (q) => {
    expect(extractReminderAction(q, NOW)).toBeNull();
    expect(why(q)?.kind).toBe("needTime");
  });
  it.each([
    ["recuérdame hoy a las 3 comprar pan", "comprar pan", "2026-12-23 15:00"],
    ["recuérdame hoy a las 9 comprar pan", "comprar pan", "2026-12-23 21:00"],
    ["remind me today at 3 pm to call mom", "call mom", "2026-12-23 15:00"],
    ["recuérdame esta noche sacar la basura", "sacar la basura", "2026-12-23 20:00"],
    ["recuérdame a las 9 comprar pan", "comprar pan", "2026-12-24 9:00"],
  ])("control, lo que aún no pasó o no dijo «hoy»: %s", (q, text, at) => {
    expect(rem(q)).toEqual({ text, at, repeat: null });
  });
  it("y por la mañana temprano «hoy» sin hora sigue a las 9", () => {
    const r = extractReminderAction("recuérdame hoy comprar pan", new Date(2026, 11, 23, 7, 0));
    expect(fmt(r?.dueAt)).toBe("2026-12-23 9:00");
  });
  it("el calendario igual", () => {
    const a = cal("crea un evento hoy a las 9 de la mañana reunión");
    expect(a).toMatchObject({ kind: "calendarCreate", invalidWhen: true, start: null });
    expect(a.invalidReason.kind).toBe("past");
    expect(invalidWhenMessage(a.invalidReason, "es", "event")).toContain("ya pasó");
  });
});

describe("IN-4 · una fecha de hace unos días no salta un año entero", () => {
  it.each([
    ["recuérdame el 22 de diciembre llamar", "past"],
    ["recuérdame el 23 de diciembre a las 9 x", "past"],
    ["remind me on Dec 22 to pay", "past"],
    ["lembra-me em 22 de dezembro de ligar", "past"],
    ["recuérdame el 17 de diciembre llamar", "past"],
    ["recuérdame el 22/12 pagar", "past"],
    ["recuérdame el 23 de diciembre llamar", "needTime"],
  ])("%s → %s", (q, kind) => {
    expect(extractReminderAction(q, NOW)).toBeNull();
    expect(why(q)?.kind).toBe(kind);
  });
  it("a primeros de enero, «el 30 de diciembre» también es de hace unos días", () => {
    expect(reminderInvalidReason("recuérdame el 30 de diciembre pagar", new Date(2027, 0, 2, 10, 0))?.kind).toBe("past");
  });
  it("más allá de una semana se pasa al año que viene y se dice", () => {
    const r = extractReminderAction("recuérdame el 10 de diciembre pagar", NOW)!;
    expect(fmt(r.dueAt)).toBe("2027-12-10 9:00");
    expect(r.nextYear).toBe(2027);
    expect(routerMessage("whenNextYearNote", "es", { year: "2027" })).toContain("2027");
  });
  it.each(["recuérdame el 15 de enero pagar", "recuérdame el 23 de diciembre a las 11 x", "remind me on January 10 to pay"])("control, sin nota: %s", (q) => {
    const r = extractReminderAction(q, NOW)!;
    expect(r.dueAt).not.toBeNull();
    expect(r.nextYear).toBeUndefined();
  });
  it("el 29 de febrero sin año es el de 2028, y se dice", () => {
    const r = extractReminderAction("recuérdame el 29 de febrero pagar", NOW)!;
    expect(fmt(r.dueAt)).toBe("2028-2-29 9:00");
    expect(r.nextYear).toBe(2028);
  });
  it("el calendario lo dice igual", () => {
    expect(cal("agenda dentista el 22 de diciembre a las 10").invalidReason.kind).toBe("past");
    expect(cal("agenda dentista el 10 de diciembre a las 10").nextYear).toBe(2027);
  });
});

describe("IN-13 · restos de fecha y hora", () => {
  it.each([
    ["recuérdame el martes 28 a las 9 x", 28, 2, 1],
    ["remind me on tuesday 28 at 9 to x", 28, 2, 1],
    ["lembra-me na terça 28 às 9 de x", 28, 2, 1],
    ["recuérdame el martes 30 comprar", 30, 2, 3],
  ])("%s: el día del mes no casa con el de la semana", (q, day, said, actual) => {
    expect(extractReminderAction(q, NOW)).toBeNull();
    expect(why(q)).toEqual({ kind: "weekdayMismatch", day, said, actual });
  });
  it("y se dice cuál es cuál", () => {
    const r = why("recuérdame el martes 28 a las 9 x");
    expect(invalidWhenMessage(r, "es", "reminder")).toContain("El 28 no es martes, es lunes");
    expect(invalidWhenMessage(r, "en", "reminder")).toContain("The 28th isn't a Tuesday, it's a Monday");
    expect(invalidWhenMessage(r, "pt", "reminder")).toContain("O dia 28 não é terça-feira, é segunda-feira");
  });
  it.each([
    ["recuérdame el lunes 28 a las 9 x", "x", "2026-12-28 9:00"],
    ["remind me on monday 28 at 9 to call", "call", "2026-12-28 9:00"],
    ["recuérdame este viernes a las 9 regar", "regar", "2026-12-25 9:00"],
    ["remind me this friday at 9 to water", "water", "2026-12-25 9:00"],
    ["lembra-me nesta sexta às 9 de regar", "regar", "2026-12-25 9:00"],
    ["recuérdame el lunes 2 pastillas", "2 pastillas", "2026-12-28 9:00"],
    ["recuérdame el viernes 10 llamar", "llamar", "2026-12-25 10:00"],
  ])("el título queda limpio: %s", (q, text, at) => {
    expect(rem(q)).toEqual({ text, at, repeat: null });
  });
  it.each([
    "recuérdame a las 9 hora de Madrid llamar",
    "remind me at 9 am EST to call",
    "remind me at 9 Eastern time to call",
    "lembra-me às 9 horário de Brasília de ligar",
    "recuérdame mañana a las 9 hora de México llamar",
    "remind me tomorrow at 9 am GMT+2 to call",
  ])("una hora con otra zona horaria se pregunta: %s", (q) => {
    expect(extractReminderAction(q, NOW)).toBeNull();
    expect(why(q)?.kind).toBe("zone");
  });
  it.each([
    ["remind me at 5 pm to feed my pet", "feed my pet"],
    ["recuérdame a la hora de comer tomar la pastilla", "a la hora de comer tomar la pastilla"],
    ["remind me at 5 pm to buy art supplies", "buy art supplies"],
  ])("control, no es una zona: %s", (q, text) => {
    expect(extractReminderAction(q, NOW)?.text).toBe(text);
  });
  it.each([
    ["recuérdame el 1 de enero del año que viene renovar", "renovar", "2027-1-1 9:00"],
    ["remind me on January 1 next year to renew", "renew", "2027-1-1 9:00"],
    ["lembra-me em 1 de janeiro do ano que vem de renovar", "renovar", "2027-1-1 9:00"],
    ["recuérdame en un mes renovar", "renovar", "2027-1-23 10:00"],
    ["remind me in a month to renew", "renew", "2027-1-23 10:00"],
    ["lembra-me daqui a um mês de renovar", "renovar", "2027-1-23 10:00"],
    ["recuérdame dentro de 2 meses renovar", "renovar", "2027-2-23 10:00"],
  ])("«el año que viene» y «en un mes» se leen: %s", (q, text, at) => {
    expect(rem(q)).toEqual({ text, at, repeat: null });
  });
  it.each(["recuérdame el año que viene renovar", "remind me next year to renew", "lembra-me no ano que vem de renovar", "recuérdame la semana que viene llamar", "remind me next month to call", "lembra-me na semana que vem de ligar"])(
    "sin día, se pregunta cuál: %s",
    (q) => {
      expect(extractReminderAction(q, NOW)).toBeNull();
      expect(why(q)?.kind).toBe("vague");
    },
  );
  it("«en un mes» desde el 31 de enero es el 28 de febrero, no el 3 de marzo", () => {
    expect(fmt(extractReminderAction("recuérdame en un mes pagar", new Date(2027, 0, 31, 10, 0))?.dueAt)).toBe("2027-2-28 10:00");
  });
  it.each([
    ["agenda uma reunião às 9 de marcar prazos", "reunião de marcar prazos", "2026-12-24 9:00", "pt"],
    ["agenda um evento amanhã às 9", "evento", "2026-12-24 9:00", "pt"],
    ["agenda um jantar amanhã às 20", "jantar", "2026-12-24 20:00", "pt"],
    ["agenda una reunión a las 9 mañana", "reunión", "2026-12-24 9:00", "es"],
    ["agenda dentista el viernes a las 10", "dentista", "2026-12-25 10:00", "es"],
  ])("«agenda» con artículo portugués es portugués: %s", (q, title, at, lang) => {
    const a = cal(q);
    expect(a).toMatchObject({ kind: "calendarCreate", title, lang });
    expect(fmt(a.start)).toBe(at);
  });
  it.each([
    ["es", "reminder"],
    ["en", "reminder"],
    ["pt", "reminder"],
    ["es", "event"],
    ["en", "event"],
    ["pt", "event"],
  ] as const)("los avisos existen en %s (%s) y no llevan guiones largos", (lang, kind) => {
    for (const k of ["past", "needTime", "zone", "vague", "tooFar", "impossible"] as const) {
      const t = invalidWhenMessage({ kind: k }, lang, kind);
      expect(t.length).toBeGreaterThan(20);
      expect(t).not.toMatch(/[—–]/);
      expect(t).not.toContain("{{");
    }
  });
});
