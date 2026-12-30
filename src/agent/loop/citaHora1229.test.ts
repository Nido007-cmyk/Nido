import { describe, expect, it } from "vitest";
import { extractReminderAction } from "./actionRouter";
import { extractToolAction } from "./toolRouter";

// Tableta emulada en portugués, 29 dic: «agende dentista sexta as 10» se apuntaba el
// viernes a las 9 con el título «dentista as 10». Lo mismo «schedule dentist friday 10am».
const now = new Date(2026, 11, 29, 18, 0);
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("sv").slice(0, 16) : null);

describe("la cita va a la hora dicha, escrita como se escribe deprisa", () => {
  it.each([
    ["agenda dentista viernes 10am", "dentista", "2027-01-01 10:00"],
    ["agenda reunion 5 de enero 3pm", "reunion", "2027-01-05 15:00"],
    ["agenda dentista viernes 16h", "dentista", "2027-01-01 16:00"],
    ["ponme una cita el martes a las 4", "cita", "2027-01-05 16:00"],
    ["schedule dentist friday 10am", "dentist", "2027-01-01 10:00"],
    ["schedule dentist tomorrow 3 p.m.", "dentist", "2026-12-30 15:00"],
    ["schedule dentist jan 5 3pm", "dentist", "2027-01-05 15:00"],
    ["schedule dentist for friday at 10", "dentist", "2027-01-01 10:00"],
    ["add lunch with Bob tomorrow at noon", "lunch with Bob", "2026-12-30 12:00"],
    ["agende dentista sexta as 10", "dentista", "2027-01-01 10:00"],
    ["agende dentista sexta feira as 10 da manha", "dentista", "2027-01-01 10:00"],
    ["agende dentista amanha as 15:30", "dentista", "2026-12-30 15:30"],
    ["agende reuniao amanha 15h", "reuniao", "2026-12-30 15:00"],
    ["agende dentista sexta as dez e meia", "dentista", "2027-01-01 10:30"],
    // Lo que se cuenta no es la hora.
    ["agende consulta com as 10 pessoas sexta às 9", "consulta com as 10 pessoas", "2027-01-01 09:00"],
    ["agende jantar com as duas amigas sexta às 20h", "jantar com as duas amigas", "2027-01-01 20:00"],
    ["agenda taller viernes 8 horas de clase", "taller 8 horas de clase", "2027-01-01 09:00"],
  ])("%s", (text, title, at) => {
    const a = extractToolAction(text, now) as { title: string; start: string } | null;
    expect([a?.title, when(a?.start)]).toEqual([title, at]);
  });
  it("una lista no es una cita", () => {
    for (const t of ["add dinner to my list", "add milk to the shopping list"]) expect(extractToolAction(t, now)).toBeNull();
  });
});

describe("y el recordatorio también", () => {
  it.each([
    ["recuerdame manana 15h llamar", "llamar", "2026-12-30 15:00"],
    ["me lembra sexta 10h de ligar", "ligar", "2027-01-01 10:00"],
    ["me lembra amanha as dez de ligar", "ligar", "2026-12-30 10:00"],
    ["me lembra às nove e quinze de ligar", "ligar", "2026-12-30 09:15"],
    ["me lembra às nove e vinte e cinco de ligar", "ligar", "2026-12-30 09:25"],
  ])("%s", (text, title, at) => {
    const a = extractReminderAction(text, now);
    expect([a?.text, when(a?.dueAt)]).toEqual([title, at]);
  });
});
