/**
 * 2026-12-24 (grabación del video, 0.1.159): dos fallos de recordatorios.
 * 1. «Dime qué recordatorios tengo» no listaba: la regla pedía la pregunta sin el «dime».
 * 2. «Recuérdame regar las plantas a las 6 de la tarde.» guardaba «regar las plantas .».
 */
import { describe, it, expect } from "vitest";
import { extractToolAction } from "./toolRouter";
import { extractReminderAction } from "./actionRouter";

const NOW = new Date("2026-12-24T09:41:00");

describe("lista de recordatorios con «dime» delante", () => {
  it.each([
    ["Dime qué recordatorios tengo.", "es"],
    ["dime que recordatorios tengo", "es"],
    ["Dígame cuáles son mis recordatorios", "es"],
    ["Tell me what reminders I have", "en"],
    ["Tell me what my reminders are", "en"],
    ["Me diz quais lembretes eu tenho", "pt"],
  ])("«%s» lista los recordatorios", (t, lang) => {
    expect(extractToolAction(t, NOW)).toEqual({ kind: "reminderList", lang });
  });
  it("las formas que ya valían siguen valiendo", () => {
    expect(extractToolAction("Qué recordatorios tengo?", NOW)).toEqual({ kind: "reminderList", lang: "es" });
    expect(extractToolAction("What reminders do I have?", NOW)).toEqual({ kind: "reminderList", lang: "en" });
  });
  it("«dime» con otra cosa no es la lista", () => {
    expect(extractToolAction("dime un chiste de recordatorios", NOW)?.kind).not.toBe("reminderList");
  });
});

describe("el signo de cierre no entra en el texto del aviso", () => {
  it.each([
    ["Recuérdame regar las plantas a las 6 de la tarde.", "regar las plantas"],
    ["Remind me to water the plants at 6 pm!", "water the plants"],
    ["Recuérdame comprar pan mañana.", "comprar pan"],
    ["Recuérdame pagar la luz el viernes?", "pagar la luz"],
  ])("«%s» → «%s»", (t, texto) => {
    expect(extractReminderAction(t, NOW)?.text).toBe(texto);
  });
  it("una abreviatura conserva su punto", () => {
    expect(extractReminderAction("Recuérdame llamar al Dr. mañana", NOW)?.text).toBe("llamar al Dr.");
  });
});
