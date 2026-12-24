/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Dos recordatorios con el mismo texto: «dímelo con el nombre entero» no
 * llevaba a ningún sitio, porque el nombre entero es el mismo (tablet emulada,
 * 2026-12-22). Se cambia el que suena antes y se dice cuál queda.
 */
import { describe, expect, it } from "vitest";
import { readReminderEdit, runReminderEdit, type EditableReminder, type ReminderStore } from "./reminderEdit";
import { extractReminderAction } from "../loop/actionRouter";
import type { Lang } from "./text";

const NOW = new Date(2026, 11, 22, 9, 0);
const at = (h: number, m: number) => new Date(2026, 11, 22, h, m).toISOString();

function store(list: EditableReminder[]) {
  const moved: string[] = [];
  const s: ReminderStore = {
    pending: async () => list,
    lastRung: async () => null,
    move: async (r, dueAt) => void moved.push(`${r.id} ${new Date(dueAt).getHours()}`),
    again: async () => {},
    complete: async (r) => { moved.push(`${r.id} hecho`); return null; },
  };
  return { s, moved };
}
const water = (text: string): EditableReminder[] => [
  { id: "tarde", text, dueAt: at(16, 30) },
  { id: "pronto", text, dueAt: at(10, 15) },
];

describe("dos recordatorios iguales", () => {
  it.each([
    ["es", "tomar agua", "cambia el recordatorio del agua a las 11 de la noche", "pronto 23", "Tienes otro igual"],
    ["en", "drink water", "move the reminder to drink water to 11 pm", "pronto 23", "You have another one like it"],
    ["pt", "beber água", "mude o lembrete de beber água para as 11 da noite", "pronto 23", "Você tem outro igual"],
    ["es", "tomar agua", "marca tomar agua como hecho", "pronto hecho", "Tienes otro igual"],
  ] as Array<[Lang, string, string, string, string]>)("%s «%s»: %s", async (lang, text, order, expected, says) => {
    const { s, moved } = store(water(text));
    const edit = readReminderEdit(order, lang);
    expect(edit).not.toBeNull();
    const answer = await runReminderEdit(edit!, s, NOW);
    expect(moved).toEqual([expected]);
    expect(answer).toContain(says);
    expect(answer).toMatch(/4:30|16:30/);
  });

  it("si solo se parecen, pregunta cuál; y uno solo no habla de otro", async () => {
    const two = store([{ id: "a", text: "llamar al banco", dueAt: at(10, 0) }, { id: "b", text: "llamar al dentista", dueAt: at(12, 0) }]);
    expect(await runReminderEdit(readReminderEdit("cambia el recordatorio de llamar a las 5", "es")!, two.s, NOW)).toContain("Hay varios que se parecen");
    expect(two.moved).toEqual([]);
    const one = store([water("tomar agua")[1]]);
    expect(await runReminderEdit(readReminderEdit("cambia el recordatorio del agua a las 11 de la noche", "es")!, one.s, NOW)).not.toContain("otro");
  });
});

// «The water reminder»: en inglés el nombre va delante. Es como se dice, y se
// iba al modelo (2026-12-22).
describe("«the water reminder»", () => {
  const list: EditableReminder[] = [{ id: "agua", text: "drink water", dueAt: at(10, 15) }, { id: "banco", text: "call the bank", dueAt: at(12, 0) }];
  it.each([
    ["move the water reminder to 11 pm", "agua 23"],
    ["change my water reminder to 5 pm", "agua 17"],
    ["reschedule the bank reminder to 6 pm", "banco 18"],
    ["snooze the water reminder 20 minutes", "agua 9"],
    ["mark the bank reminder as done", "banco hecho"],
  ])("«%s»", async (order, expected) => {
    const { s, moved } = store(list);
    await runReminderEdit(readReminderEdit(order, "en")!, s, NOW);
    expect(moved).toEqual([expected]);
  });
  it("lo que ya se entendía sigue igual", () => {
    expect(readReminderEdit("move the reminder to pay rent to tomorrow at 9", "en")).toMatchObject({ kind: "move", rest: "pay rent to tomorrow at 9", sure: true });
    expect(readReminderEdit("snooze the reminder 10 minutes", "en")).toMatchObject({ kind: "snooze", name: "" });
    for (const order of ["change the time of the reminder to 5", "move the last reminder to 5"]) expect(readReminderEdit(order, "en"), order).toMatchObject({ kind: "move", rest: "5", sure: true });
  });
});

// Auditoría 2026-12-23: una hora nueva que no vale (ya pasó, el día de la
// semana no casa, otra zona horaria) se dice; antes la frase entera se
// tomaba por el nombre y la respuesta era «No tengo ningún recordatorio de
// «pagar la luz a hoy»».
describe("una hora nueva que no vale", () => {
  const AT10 = new Date(2026, 11, 23, 10, 0);
  const list: EditableReminder[] = [{ id: "luz", text: "pagar la luz", dueAt: new Date(2026, 11, 24, 9, 0).toISOString() }];
  it.each([
    ["es", "cambia el recordatorio de pagar la luz a hoy a las 9 de la mañana", "Esa hora ya pasó"],
    ["en", "move the reminder to pagar la luz to today at 9 am", "That time has passed"],
    ["pt", "mude o lembrete de pagar la luz para hoje às 9 da manhã", "Essa hora já passou"],
    ["es", "pospón el recordatorio de pagar la luz hasta el martes 28 a las 9", "no cae en ese día de la semana"],
    ["es", "cambia el recordatorio de pagar la luz a las 9 hora de Madrid", "hora de tu teléfono"],
    ["en", "change the reminder to pagar la luz to 9 am EST", "your phone's time"],
    ["es", "cambia el recordatorio de pagar la luz a las 25", "No entiendo esa fecha u hora"],
  ] as Array<[Lang, string, string]>)("%s · %s", async (lang, order, says) => {
    const { s, moved } = store(list);
    const answer = await runReminderEdit(readReminderEdit(order, lang)!, s, AT10);
    expect(answer).toContain(says);
    expect(moved).toEqual([]);
  });
});

// IN-5 (auditoría 2026-12-23): «recuérdame más tarde…», «remind me later
// to…», «me lembra depois de amanhã…» son recordatorios NUEVOS. Se leían
// como posponer: «No tengo ningún recordatorio de…» y no se creaba nada, o
// se movía uno parecido que ya existía.
describe("«más tarde» con una tarea detrás es un recordatorio nuevo", () => {
  const AT10 = new Date(2026, 11, 23, 10, 0);
  const mom: EditableReminder[] = [{ id: "m", text: "llamar a mamá", dueAt: new Date(2026, 11, 24, 18, 0).toISOString() }];
  it.each([
    ["es", "recuérdame más tarde llamar a mamá", "llamar a mamá"],
    ["es", "recuérdame luego comprar pan", "comprar pan"],
    ["es", "recuérdame después de comer tomar la pastilla", "después de comer tomar la pastilla"],
    ["es", "recuérdame en un rato apagar el horno", "apagar el horno"],
    ["es", "avísame luego que saque la ropa", "saque la ropa"],
    ["en", "remind me later to call mom", "call mom"],
    ["en", "remind me later to call my sister", "call my sister"],
    ["pt", "me lembra mais tarde de ligar para a mãe", "ligar para a mãe"],
    ["pt", "me lembra depois de comer de tomar o remédio", "depois de comer de tomar o remédio"],
  ] as Array<[Lang, string, string]>)("%s · %s: no es posponer, lo crea el de siempre", (lang, said, title) => {
    expect(readReminderEdit(said, lang)).toBeNull();
    const r = extractReminderAction(said, AT10);
    expect(r?.text).toBe(title);
  });
  it("«me lembra depois de amanhã às 10 de pagar» es el viernes 25 a las 10", () => {
    expect(readReminderEdit("me lembra depois de amanhã às 10 de pagar", "pt")).toBeNull();
    expect(new Date(extractReminderAction("me lembra depois de amanhã às 10 de pagar", AT10)!.dueAt!).getDate()).toBe(25);
  });
  it("y nunca mueve el que ya existe", async () => {
    const { s, moved } = store(mom);
    const e = readReminderEdit("recuérdame más tarde llamar a mamá", "es");
    expect(e ? await runReminderEdit(e, s, AT10) : null).toBeNull();
    expect(moved).toEqual([]);
  });
  it("«recuérdame otra vez» con un nombre que no existe tampoco contesta que no existe: sigue al creador", async () => {
    const { s, moved } = store(mom);
    expect(await runReminderEdit(readReminderEdit("recuérdame otra vez llamar a papá", "es")!, s, AT10)).toBeNull();
    // Con el nombre entero de uno que existe, sí es ese.
    expect(await runReminderEdit(readReminderEdit("recuérdame otra vez llamar a mamá", "es")!, s, AT10)).toContain("llamar a mamá");
    expect(moved).toEqual(["m 10"]);
  });
  it("«otra vez» no mueve uno que solo se parece", async () => {
    const { s, moved } = store([{ id: "b", text: "llamar a mamá al banco", dueAt: new Date(2026, 11, 24, 18, 0).toISOString() }]);
    expect(await runReminderEdit(readReminderEdit("recuérdame otra vez llamar a mamá", "es")!, s, AT10)).toBeNull();
    expect(moved).toEqual([]);
  });
  it.each([
    ["es", "recuérdamelo más tarde", ""],
    ["es", "recuérdamelo otra vez en 15 minutos", "en 15 minutos"],
    ["es", "recuérdame más tarde", ""],
    ["es", "avísame de nuevo en media hora", "en media hora"],
    ["es", "recuérdame más tarde en 10 minutos", "en 10 minutos"],
    ["en", "remind me later", ""],
    ["en", "remind me about it later", ""],
    ["en", "remind me again in an hour", "in an hour"],
    ["pt", "me lembre de novo em uma hora", "em uma hora"],
    ["pt", "me lembra mais tarde", ""],
  ] as Array<[Lang, string, string]>)("control, sigue siendo posponer: %s · %s", (lang, said, when) => {
    expect(readReminderEdit(said, lang)).toMatchObject({ kind: "snooze", name: "", when });
  });
});
