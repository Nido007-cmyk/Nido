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
