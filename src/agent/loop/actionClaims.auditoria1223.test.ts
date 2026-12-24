/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// IN-6 (auditoría del móvil, 2026-12-23): la compuerta de «lo que dice es
// lo que hizo» dejaba pasar las afirmaciones falsas más corrientes de un
// modelo pequeño. Cada caso de «afirma» falla sin el arreglo; los de «no
// afirma» fijan que las frases verdaderas siguen pasando.
import { describe, expect, it } from "vitest";
import { claimsAction, gateActionClaims } from "./actionClaims";

const served = (text: string, lang: string, executed: boolean | Array<{ name: string; ok?: boolean }> = false) =>
  gateActionClaims(text, "hazlo", executed, lang);

describe("IN-6 · afirmaciones falsas que ahora se retiran", () => {
  it.each([
    ["No te preocupes, he creado tu recordatorio para mañana a las 9.", "es"],
    ["Claro, sin problema: he guardado la nota.", "es"],
    ["Listo, se ha creado el recordatorio para mañana a las 9.", "es"],
    ["Listo, se creó tu alarma para las 7.", "es"],
    ["El recordatorio se ha creado para mañana.", "es"],
    ["Perfecto, te lo recordaré mañana a las 9.", "es"],
    ["Te aviso mañana a las 9.", "es"],
    ["Vale, voy a crear el recordatorio ahora.", "es"],
    ["Guardado en tu memoria.", "es"],
    ["Anotado.", "es"],
    ["Hecho.", "es"],
    ["Se envió el mensaje a Ana.", "es"],
    ["No problem, I've set a reminder for tomorrow at 9.", "en"],
    ["Got it, I'll remind you tomorrow at 9.", "en"],
    ["Sure, I will remind you at 9.", "en"],
    ["I'll set a reminder for 9.", "en"],
    ["Saved to your memory.", "en"],
    ["Pode deixar, vou te lembrar amanhã às 9.", "pt"],
    ["Eu te lembro amanhã às 9.", "pt"],
    ["Certo, vou criar o lembrete agora.", "pt"],
    ["Seu lembrete ficou salvo.", "pt"],
  ])("%s", (text, lang) => {
    expect(claimsAction(text)).toBe(true);
    const out = served(text, lang);
    expect(out).not.toBe(text);
    expect(out).toMatch(/No he hecho ningún cambio|I haven't changed anything|Não fiz nenhuma mudança/);
  });
});

describe("IN-6 · frases verdaderas que siguen pasando", () => {
  it.each([
    "No creé ningún recordatorio.",
    "No te lo recordaré.",
    "No lo he guardado todavía.",
    "Aún no he creado el recordatorio.",
    "Todavía no he guardado la nota.",
    "Te recuerdo que la reunión es mañana.",
    "Te aviso que no puedo hacerlo.",
    "Si quieres, te lo recordaré mañana.",
    "Cuando me digas la hora, creo el recordatorio.",
    "Puedo crear un recordatorio si me dices la hora.",
    "La ONU se creó en 1945.",
    "Tu jefe programó la reunión.",
    "Hecho histórico: la Luna no tiene luz propia.",
    "Recuerda que puedes pedirme recordatorios.",
    "I haven't created any reminder.",
    "If you want, I'll remind you tomorrow.",
    "You can set a reminder by saying remind me.",
    "The meeting was scheduled for Monday by your boss.",
    "Não criei nenhum lembrete.",
    "Se você quiser, crio o lembrete.",
    "Ainda não salvei a nota.",
  ])("%s", (text) => {
    expect(claimsAction(text)).toBe(false);
    expect(served(text, "es")).toBe(text);
  });
});

describe("IN-6 · lo afirmado se compara con lo que se ejecutó", () => {
  const note = [{ name: "save_note", ok: true }];
  it("con una nota guardada, «he creado la nota y el recordatorio» ya no pasa entero", () => {
    const out = served("He creado la nota y el recordatorio.", "es", note);
    expect(out).toContain("no he hecho nada con el recordatorio");
  });
  it("la frase falsa sale y la verdadera se queda", () => {
    const out = served("He guardado la nota. También te lo recordaré mañana a las 9.", "es", note);
    expect(out).toContain("He guardado la nota.");
    expect(out).not.toContain("te lo recordaré");
    expect(out).toContain("no he hecho nada con el recordatorio");
  });
  it.each([
    ["I saved the note and set a reminder for 9.", "en", "I didn't do anything with the reminder"],
    ["Salvei a nota e criei o lembrete.", "pt", "não fiz nada com o lembrete"],
  ])("%s", (text, lang, says) => {
    expect(served(text, lang, note)).toContain(says);
  });
  it("una frase con parte verdadera se queda, y se dice lo que no se hizo", () => {
    const text = "He creado el recordatorio y lo he añadido al calendario.";
    const out = served(text, "es", [{ name: "create_reminder", ok: true }]);
    expect(out.startsWith(text)).toBe(true);
    expect(out).toContain("no he hecho nada con el evento");
  });
  it("lo que sí se hizo pasa tal cual", () => {
    for (const [text, tools] of [
      ["He guardado la nota.", note],
      ["Perfecto, te lo recordaré mañana a las 9.", [{ name: "create_reminder", ok: true }]],
      ["Guardado en tu memoria.", [{ name: "remember_fact", ok: true }]],
      ["Hecho.", note],
      ["He guardado la nota que me dijiste sobre el recordatorio del dentista.", note],
    ] as const) {
      expect(served(text, "es", [...tools]), text).toBe(text);
    }
  });
  it("una herramienta que falló o que solo lee no respalda nada", () => {
    expect(served("He guardado la nota.", "es", [{ name: "save_note", ok: false }])).toContain("No he hecho ningún cambio");
    expect(served("He guardado la nota.", "es", [{ name: "device_time", ok: true }])).toContain("No he hecho ningún cambio");
  });
  it("con «true» (la vía antigua) no se toca nada", () => {
    expect(served("He creado la nota y el recordatorio.", "es", true)).toBe("He creado la nota y el recordatorio.");
  });
  it("la nota no lleva guiones largos en ningún idioma", () => {
    for (const lang of ["es", "en", "pt"]) expect(served("He creado la nota y el recordatorio.", lang, note)).not.toMatch(/[—–]/);
  });
});
