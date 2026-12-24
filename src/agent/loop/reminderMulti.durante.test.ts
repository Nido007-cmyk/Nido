/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// IN-14 (auditoría del móvil, 2026-12-23): «cada 8 horas durante 7 días»
// sonaba para siempre, con «durante 7 días» en el título, y «a las 8 y a
// las 20 durante 7 días» creaba solo los dos avisos de un día. La pauta de
// un tratamiento se crea entera y se acaba. now = miércoles 23 dic 2026, 10:00.
import { describe, expect, it } from "vitest";
import { durationWithoutTime, expandReminders, multiReminderText, MAX_REMINDERS_PER_REQUEST } from "./reminderMulti";

const NOW = new Date(2026, 11, 23, 10, 0, 0);
const at = (iso: string | null | undefined) => {
  const d = new Date(iso!);
  return `${d.getMonth() + 1}-${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const plan = (q: string) => expandReminders(q, NOW)!;

describe("IN-14 · «cada 8 horas durante 7 días» se acaba a los 7 días", () => {
  it.each([
    ["recuérdame tomar antibiótico cada 8 horas durante 7 días", "tomar antibiótico", 21, "12-23 18:00", "12-30 10:00"],
    ["recuérdame cada 8 horas durante 10 días tomar antibiótico", "tomar antibiótico", 30, "12-23 18:00", "1-2 10:00"],
    ["remind me every 8 hours for 7 days to take antibiotic", "take antibiotic", 21, "12-23 18:00", "12-30 10:00"],
    ["me lembra de tomar o antibiótico a cada 8 horas durante 7 dias", "tomar o antibiótico", 21, "12-23 18:00", "12-30 10:00"],
    ["recuérdame cada 12 horas durante 5 días tomar la pastilla", "tomar la pastilla", 10, "12-23 22:00", "12-28 10:00"],
    ["recuérdame 3 veces al día durante 5 días tomar el jarabe", "tomar el jarabe", 15, "12-23 14:00", "12-28 08:00"],
    ["remind me twice a day for 3 days to take the pill", "take the pill", 6, "12-23 21:00", "12-26 09:00"],
    ["recuérdame cada 8 horas durante una semana tomar antibiótico", "tomar antibiótico", 21, "12-23 18:00", "12-30 10:00"],
  ])("%s", (q, text, n, first, last) => {
    const r = plan(q);
    expect(r).toHaveLength(n);
    expect(r.every((a) => !a.repeat && a.text === text)).toBe(true);
    expect(at(r[0]!.dueAt)).toBe(first);
    expect(at(r[r.length - 1]!.dueAt)).toBe(last);
  });
});

describe("IN-14 · «a las 8 y a las 20 durante 7 días» crea los dos cada día", () => {
  it.each([
    ["recuérdame tomar la pastilla a las 8 y a las 20 durante 7 días", "tomar la pastilla", 14, "12-23 20:00", "12-30 08:00"],
    ["remind me to take the pill at 8 am and 8 pm for 5 days", "take the pill", 10, "12-23 20:00", "12-28 08:00"],
    ["me lembra de tomar o remédio às 8 e às 20 por uma semana", "tomar o remédio", 14, "12-23 20:00", "12-30 08:00"],
    ["recuérdame tomar la pastilla a las 8 durante 5 días", "tomar la pastilla", 5, "12-24 08:00", "12-28 08:00"],
    ["recuérdame todos los días a las 9 durante 7 días tomar el antibiótico", "tomar el antibiótico", 7, "12-24 09:00", "12-30 09:00"],
  ])("%s", (q, text, n, first, last) => {
    const r = plan(q);
    expect(r).toHaveLength(n);
    expect(r.every((a) => !a.repeat && a.text === text)).toBe(true);
    expect(at(r[0]!.dueAt)).toBe(first);
    expect(at(r[r.length - 1]!.dueAt)).toBe(last);
  });
  it("los días de la semana con duración: «los lunes y miércoles durante 4 semanas» son 8 avisos", () => {
    const r = plan("recuérdame los lunes y miércoles a las 9 durante 4 semanas ir al gimnasio");
    expect(r).toHaveLength(8);
    expect(r.every((a) => !a.repeat && a.text === "ir al gimnasio")).toBe(true);
    expect(at(r[7]!.dueAt)).toBe("1-20 09:00");
  });
  it("cada varios días con duración: «cada 2 días durante 2 semanas» son 7", () => {
    const r = plan("recuérdame cada 2 días durante 2 semanas regar");
    expect(r).toHaveLength(7);
    expect(r[0]!.text).toBe("regar");
  });
});

describe("IN-14 · lo que no cabe se dice, y la duración nunca va al título", () => {
  it("«cada hora durante 7 días» no cabe: quedan diarios y la respuesta dice que sonarán hasta que se borren", () => {
    const r = plan("recuérdame cada hora durante 7 días beber agua");
    expect(r.length).toBeLessThanOrEqual(MAX_REMINDERS_PER_REQUEST);
    expect(r.every((a) => a.repeat === "day" && a.untilDays === 7 && a.text === "beber agua")).toBe(true);
    const saved = r.map((a) => ({ text: a.text, when: at(a.dueAt) }));
    expect(multiReminderText(saved, 0, "es", 7)).toContain("sonarán cada día hasta que los borres");
    expect(multiReminderText(saved, 0, "en", 7)).toContain("every day until you delete them");
    expect(multiReminderText(saved, 0, "pt", 7)).toContain("todo dia até você apagá-los");
    expect(multiReminderText(saved, 0, "es")).not.toContain("Ojo");
  });
  it.each(["recuérdame tomar antibiótico durante 7 días", "remind me to take the antibiotic for 7 days", "me lembra de tomar o antibiótico durante 7 dias"])(
    "sin hora se pide la hora: %s",
    (q) => {
      expect(expandReminders(q, NOW)).toBeNull();
      expect(durationWithoutTime(q, NOW)).toBe(7);
    },
  );
  it.each(["recuérdame mañana a las 9 pagar por 3 días de hotel", "recuérdame llamar a Ana mañana a las 5", "recuérdame tomar la pastilla a las 8 y media"])("control, no es una pauta: %s", (q) => {
    expect(expandReminders(q, NOW)).toBeNull();
    expect(durationWithoutTime(q, NOW)).toBeNull();
  });
});
