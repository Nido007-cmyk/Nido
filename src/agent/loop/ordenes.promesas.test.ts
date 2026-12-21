/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Escudo permanente de X-03, X-05, X-07 a X-10, X-12 y N-03 (auditoría
 * de las dos NIDO, 2026-12-21). El mismo fichero corre en las dos apps.
 */
import { describe, expect, it } from "vitest";
import { extractCalcAction, extractReminderAction, extractTimerAction } from "./actionRouter";
import { appendMutationConfirmation } from "./agentLoop";
import { claimsAction, didSomething, gateActionClaims } from "./actionClaims";
import { extractContactAction } from "./contactRouter";
import { classifyIntent } from "./intent";
import { expandReminders, multiReminderText } from "./reminderMulti";
import { extractToolAction } from "./toolRouter";

// Lunes 21 de diciembre de 2026, 08:00.
const NOW = new Date(2026, 11, 21, 8, 0, 0);
const at = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const many = (q: string) => (expandReminders(q, NOW) ?? []).map((a) => `${at(a.dueAt)}${a.repeat ? ` ${a.repeat}` : ""} ${a.text}`);

describe("X-03 · dos horas en una frase son dos avisos", () => {
  it.each([
    ["recuérdame tomar la pastilla a las 8 y a las 20", ["12-21 20:00 tomar la pastilla", "12-22 08:00 tomar la pastilla"]],
    ["remind me to take the pill at 8 am and 8 pm", ["12-21 20:00 take the pill", "12-22 08:00 take the pill"]],
    ["me lembra de tomar o remédio às 8 e às 20", ["12-21 20:00 tomar o remédio", "12-22 08:00 tomar o remédio"]],
    ["recuérdame tomar el jarabe a las 9, a las 15 y a las 21", ["12-21 09:00 tomar el jarabe", "12-21 15:00 tomar el jarabe", "12-21 21:00 tomar el jarabe"]],
    ["recuérdame todos los días tomar la pastilla a las 8 y a las 20", ["12-21 20:00 day tomar la pastilla", "12-22 08:00 day tomar la pastilla"]],
    ["recuérdame comprar pan mañana a las 9 y leche a las 10", ["12-22 09:00 comprar pan", "12-22 10:00 leche"]],
    ["remind me to buy bread tomorrow at 9 and milk at 10", ["12-22 09:00 buy bread", "12-22 10:00 milk"]],
  ])("%s", (q, expected) => {
    expect(many(q)).toEqual(expected);
    expect(classifyIntent(q)).toBe("actuar");
  });
  it("una hora de 24 fija la otra: «a las 7 y a las 19» no son las 19 dos veces", () => {
    expect(many("recuérdame la insulina a las 7 y a las 19")).toEqual(["12-21 19:00 la insulina", "12-22 07:00 la insulina"]);
  });
  it("control: «a las 8 y 20», «y media» y «pan y leche» son un solo aviso", () => {
    for (const q of ["recuérdame salir a las 8 y 20", "recuérdame salir a las 8 y media", "recuérdame comprar pan y leche mañana a las 9", "recuérdame llamar a Ana mañana", "qué hora es"]) {
      expect(expandReminders(q, NOW), q).toBeNull();
    }
  });
});

describe("X-07 · días de la semana y duraciones", () => {
  it.each([
    ["recuérdame los lunes y miércoles a las 9 ir al gimnasio", ["12-21 09:00 week ir al gimnasio", "12-23 09:00 week ir al gimnasio"]],
    ["remind me on mondays and wednesdays at 9 to go to the gym", ["12-21 09:00 week go to the gym", "12-23 09:00 week go to the gym"]],
    ["me lembra às segundas e quartas às 9 de ir à academia", ["12-21 09:00 week ir à academia", "12-23 09:00 week ir à academia"]],
    ["recuérdame el martes y el jueves a las 10 regar", ["12-22 10:00 regar", "12-24 10:00 regar"]],
  ])("%s", (q, expected) => expect(many(q)).toEqual(expected));

  it.each(["recuérdame de lunes a viernes a las 9 el colegio", "remind me monday to friday at 9 about school", "me lembra de segunda a sexta às 9 da escola", "remind me every weekday at 9 to stretch"])(
    "cinco avisos semanales: %s",
    (q) => {
      const r = expandReminders(q, NOW)!;
      expect(r).toHaveLength(5);
      expect(new Set(r.map((a) => new Date(a.dueAt!).getDay()))).toEqual(new Set([1, 2, 3, 4, 5]));
      expect(r.every((a) => a.repeat === "week" && new Date(a.dueAt!).getHours() === 9)).toBe(true);
    },
  );
  it.each(["recuérdame todos los días a las 9 durante 7 días tomar el antibiótico", "remind me every day at 9 for 7 days to take the antibiotic", "me lembra todos os dias às 9 por uma semana de tomar o antibiótico"])(
    "siete avisos y se acaba: %s",
    (q) => {
      const r = expandReminders(q, NOW)!;
      expect(r).toHaveLength(7);
      expect(r.every((a) => !a.repeat)).toBe(true);
      expect(at(r[6]!.dueAt)).toBe("12-27 09:00");
      expect(r[0]!.text).not.toMatch(/durante|for 7|por uma/);
    },
  );
  it("la confirmación dice todos los avisos y no esconde los que fallaron", () => {
    const t = multiReminderText([{ text: "pastilla", when: "el lunes a las 8:00" }, { text: "pastilla", when: "el lunes a las 20:00" }], 1, "es");
    expect(t).toContain("guardé 2 recordatorios");
    expect(t).toContain("20:00");
    expect(t).toContain("1 no se pudieron guardar");
  });
});

describe("X-08, X-09, X-10 y X-12 · recordatorios que se entendían mal", () => {
  it("«não me lembre de…» no crea nada; con coma es una corrección", () => {
    expect(extractReminderAction("não me lembre de comprar leite amanhã às 9", NOW)).toBeNull();
    expect(at(extractReminderAction("não, me lembre de comprar leite amanhã às 9", NOW)?.dueAt)).toBe("12-22 09:00");
    expect(at(extractReminderAction("não me deixe esquecer de pagar a luz amanhã às 10", NOW)?.dueAt)).toBe("12-22 10:00");
  });
  it("«14h30» son las dos y media", () => {
    const r = extractReminderAction("me lembra às 14h30 da reunião", NOW);
    expect(at(r?.dueAt)).toBe("12-21 14:30");
    expect(r?.text).toBe("reunião");
  });
  it.each(["ponme una alarma a las 7", "set an alarm at 7", "coloca um alarme às 7"])("la alarma de las 7 es de mañana: %s", (q) => {
    expect(at(extractReminderAction(q, NOW)?.dueAt)).toBe("12-22 07:00");
  });
  it("y «a las 7 de la tarde» sigue siendo de tarde", () => {
    expect(at(extractReminderAction("ponme una alarma a las 7 de la tarde", NOW)?.dueAt)).toBe("12-21 19:00");
  });
  it.each([
    ["alarma a las 6", "12-22 06:00"], ["alarm at 6", "12-22 06:00"], ["alarme às 6", "12-22 06:00"],
    ["acuérdame de llamar a Juan el viernes a las 5 de la tarde", "12-25 17:00"],
    ["tengo que pagar la renta mañana, recuérdamelo a las 9", "12-22 09:00"],
  ])("%s", (q, when) => expect(at(extractReminderAction(q, NOW)?.dueAt)).toBe(when));

  it("cuentas, temporizadores, conversiones, notas, contactos y calendario", () => {
    expect(extractCalcAction("cuánto es 80 menos el 25%")?.result).toBe(60);
    for (const q of ["count down 5 minutes", "cuenta atrás de 5 minutos", "bota um cronômetro de 5 minutos"]) expect(extractTimerAction(q)?.durationMs, q).toBe(300_000);
    for (const q of ["change 30 celsius to fahrenheit", "cambia 30 celsius a fahrenheit", "muda 30 celsius para fahrenheit"]) expect(extractToolAction(q, NOW)?.kind, q).toBe("convert");
    for (const q of ["lee mis notas", "read my notes", "lê minhas notas"]) expect(extractToolAction(q, NOW)?.kind, q).toBe("noteList");
    for (const q of ["find Ana's phone number", "busca el teléfono de Ana", "procura o telefone da Ana"]) expect(extractContactAction(q), q).toMatchObject({ kind: "find", query: "Ana" });
    for (const q of ["put dinner with Ana on the calendar saturday at 8 pm", "pon cena con Ana en el calendario el sábado a las 8 de la noche", "coloca jantar com Ana na agenda sábado às 20"]) {
      const a = extractToolAction(q, NOW);
      expect(a?.kind, q).toBe("calendarCreate");
      if (a?.kind === "calendarCreate") {
        expect(at(a.start), q).toBe("12-26 20:00");
        expect(a.title, q).toMatch(/^(?:dinner with|cena con|jantar com) Ana$/);
      }
    }
  });
});

describe("X-05 · nunca promete lo que no hizo", () => {
  const CLAIMS = [
    "Listo, ya creé tu recordatorio para el viernes a las 5.", "He guardado la nota.", "Tu recordatorio ha sido creado.", "Hecho, borré todo lo que sabía de ti.",
    "Done, I deleted everything I knew about you.", "I've set an alarm for 7.", "Your reminder has been created.", "Done, I added dinner with Ana to your calendar.",
    "Pronto, já criei seu lembrete para amanhã às 10.", "Seu lembrete foi criado.", "Já apaguei suas notas.",
  ];
  const HONEST = [
    "No creé ningún recordatorio.", "Puedo crear un recordatorio si me dices la hora.", "¿Quieres que guarde una nota?", "I can't set alarms by myself.",
    "Colón creó un mapa y guardó sus notas en un diario.", "Un recordatorio es un aviso con fecha.", "Não criei nenhum lembrete.", "A great way to remember is to take notes.",
    "Beethoven created nine symphonies.", "La penicilina se descubrió en 1928.",
  ];
  it.each(CLAIMS)("afirma: %s", (c) => {
    expect(claimsAction(c)).toBe(true);
    const out = gateActionClaims(c, "acuérdate de esto", false, "es");
    expect(out).toContain("No he hecho ningún cambio");
    expect(claimsAction(out)).toBe(false);
  });
  it.each(HONEST)("no afirma: %s", (c) => {
    expect(gateActionClaims(c, "hola", false, "es")).toBe(c);
  });
  it("con la acción ejecutada, o si se pidió un texto, no toca nada", () => {
    expect(gateActionClaims(CLAIMS[0]!, "recuérdame", true, "es")).toBe(CLAIMS[0]);
    expect(gateActionClaims(CLAIMS[5]!, "translate: puse una alarma a las 7", false, "en")).toBe(CLAIMS[5]);
  });
  it("leer la hora no respalda «ya lo guardé», y una herramienta que falló tampoco", () => {
    expect(didSomething([{ name: "device_time", ok: true }])).toBe(false);
    expect(didSomething([{ name: "create_reminder", ok: false }])).toBe(false);
    expect(didSomething([{ name: "create_reminder", ok: true }])).toBe(true);
  });
  it("N-03: un guardado que falló no se confirma", () => {
    expect(appendMutationConfirmation("Vale.", [{ name: "remember_fact", result: "Error", ok: false }], "es")).toBe("Vale.");
    expect(appendMutationConfirmation("Vale.", [{ name: "remember_fact", result: "ok", ok: true }], "es")).toContain("Guardado en memoria.");
  });
});
