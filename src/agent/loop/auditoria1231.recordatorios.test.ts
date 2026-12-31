/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
/** Auditoría 2026-12-31: «antes de», dosis distintas y la mañana en los recordatorios. */
import { describe, expect, it } from "vitest";
import { extractReminderAction } from "./actionRouter";
import { expandReminders } from "./reminderMulti";

const NOW = new Date(2026, 11, 31, 10, 0, 0); // jueves
const show = (s: string): string[] => {
  const list = expandReminders(s, NOW) ?? [extractReminderAction(s, NOW)];
  return list.map((a) => {
    if (!a?.dueAt) return `sin fecha: ${a?.text ?? "nada"}`;
    const d = new Date(a.dueAt);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} ${a.text}`;
  });
};
/** [frase, lo que tiene que salir: fecha y hora, y una palabra del título] */
const CASES: Array<[string, Array<[string, RegExp]>]> = [
  ["recuérdame comprar flores dos días antes del 14 de febrero", [["2027-02-12", /^comprar flores$/i]]],
  ["recuérdame comprar flores dos días antes del 14 de febrero a las 9", [["2027-02-12 09:00", /^comprar flores$/i]]],
  ["recuérdame pagar la renta un día antes del 5 de enero a las 10", [["2027-01-04 10:00", /^pagar la renta$/i]]],
  ["recuérdame renovar el seguro una semana antes del 20 de marzo", [["2027-03-13", /^renovar el seguro$/i]]],
  ["recuérdame renovar el pasaporte un mes antes del 31 de marzo", [["2027-02-28", /^renovar el pasaporte$/i]]],
  ["recuérdame pagar la luz antes del 10 de enero", [["2027-01-09", /^pagar la luz$/i]]],
  ["recuérdame comprar pan el día antes de navidad", [["2027-12-24", /^comprar pan$/i]]],
  ["recuérdame sacar la basura la víspera del viernes a las 21", [["2026-12-31 21:00", /^sacar la basura$/i]]],
  ["recuérdame llamar al médico tres días después del 4 de enero a las 11", [["2027-01-07 11:00", /^llamar al m[ée]dico$/i]]],
  ["recuérdame pagar la luz a más tardar el 10 de enero", [["2027-01-10", /^pagar la luz$/i]]],
  ["remind me to buy flowers two days before february 14", [["2027-02-12", /^buy flowers$/i]]],
  ["remind me to pay rent the day before january 8 at 9 am", [["2027-01-07 09:00", /^pay rent$/i]]],
  ["remind me to renew my license a week before march 20", [["2027-03-13", /^renew my license$/i]]],
  ["me lembre de comprar flores dois dias antes do dia 14 de fevereiro", [["2027-02-12", /^comprar flores$/i]]],
  ["me lembre de pagar o aluguel uma semana antes de 20 de março às 9", [["2027-03-13 09:00", /^pagar o aluguel$/i]]],
  ["recuérdame tomar la pastilla una hora antes de las 5", [["2026-12-31 16:00", /^tomar la pastilla$/i]]],
  ["recuérdame salir 30 minutos antes de las 8 de la mañana mañana", [["2027-01-01 07:30", /^salir$/i]]],
  ["remind me to leave 30 minutes before 5 pm", [["2026-12-31 16:30", /^leave$/i]]],
  ["recuérdame tomar 2 pastillas a las 8 y 1 a las 20", [["2026-12-31 20:00", /1 pastilla$/i], ["2027-01-01 08:00", /2 pastillas$/i]]],
  ["recuérdame tomar dos pastillas a las 8 y una a las 20", [["2026-12-31 20:00", /una pastilla$/i], ["2027-01-01 08:00", /dos pastillas$/i]]],
  ["recuérdame tomar 5 ml a las 8 y 10 ml a las 20", [["2026-12-31 20:00", /10 ml$/i], ["2027-01-01 08:00", /\b5 ml$/i]]],
  ["recuérdame tomar la pastilla blanca a las 8 y la azul a las 20", [["2026-12-31 20:00", /la azul$/i], ["2027-01-01 08:00", /la pastilla blanca$/i]]],
  ["remind me to take 2 pills at 8 am and 1 at 8 pm", [["2026-12-31 20:00", /1 pill$/i], ["2027-01-01 08:00", /2 pills$/i]]],
  ["me lembre de tomar 2 comprimidos às 8 e 1 às 20", [["2026-12-31 20:00", /1 comprimido$/i], ["2027-01-01 08:00", /2 comprimidos$/i]]],
  ["recuérdame tomar 2 pastillas a las 8 y 1 a las 20 todos los días", [["2026-12-31 20:00", /1 pastilla$/i], ["2027-01-01 08:00", /2 pastillas$/i]]],
  ["recuérdame mañana a las 7 llevar a los niños a la escuela", [["2027-01-01 07:00", /llevar a los ni[ñn]os a la escuela$/i]]],
  ["recuérdame mañana a las 7 desayunar", [["2027-01-01 07:00", /desayunar$/i]]],
  ["remind me tomorrow at 7 to take the kids to school", [["2027-01-01 07:00", /take the kids to school$/i]]],
  ["me lembre amanhã às 7 de levar as crianças para a escola", [["2027-01-01 07:00", /levar as crian[çc]as para a escola$/i]]],
  ["me lembre da consulta terça que vem às 9", [["2027-01-05 09:00", /^(?:da )?consulta$/i]]],
  ["me lembre da reunião segunda que vem às 14", [["2027-01-04 14:00", /^(?:da )?reuni[ãa]o$/i]]],
  ["recuérdame llamar antes del viernes a las 18", [["2026-12-31 18:00", /^llamar$/i]]],
  ["recuérdame comprar regalo una semana antes del cumpleaños de Ana el 20 de marzo", [["2027-03-13", /^comprar regalo \(cumpleaños de Ana\)$/i]]],
  ["recuérdame dos días antes de mi cita del 8 de enero", [["2027-01-06", /^mi cita$/i]]],
  ["recuérdame tomar 1 pastilla a las 8, 2 a las 14 y 1 a las 20", [["2026-12-31 14:00", /2 pastillas$/i], ["2026-12-31 20:00", /1 pastilla$/i], ["2027-01-01 08:00", /1 pastilla$/i]]],
  ["recuérdame tomar 2 pastillas a las 8 y 1 por la noche", [["2027-01-01 08:00", /2 pastillas y 1(?: por la noche)?$/i]]],
  ["recuérdame levantarme mañana a las 6 y media", [["2027-01-01 06:30", /^levantarme$/i]]],
  ["recuérdame 15 minutos antes de la reunión de las 10 llevar los papeles", [["2027-01-01 09:45", /^llevar los papeles \(la reunión\)$/i]]],
  // «toMAR 2 pastillas» no es el 2 de marzo.
  ["recuérdame tomar 2 pastillas a las 20", [["2026-12-31 20:00", /^tomar 2 pastillas$/i]]],
  ["me lembre de tomar 2 comprimidos às 20", [["2026-12-31 20:00", /^tomar 2 comprimidos$/i]]],
  // Lo que ya iba bien sigue igual.
  ["recuérdame mañana a las 7 llamar a Rosa", [["2027-01-01 19:00", /^llamar a Rosa$/i]]],
  ["recuérdame recoger a los niños de la escuela mañana a las 4", [["2027-01-01 16:00", /recoger a los ni[ñn]os/i]]],
  ["recuérdame tomar la pastilla a las 8 y a las 20", [["2026-12-31 20:00", /pastilla/i], ["2027-01-01 08:00", /pastilla/i]]],
  ["recuérdame a las 8 y 20 de la noche sacar la basura", [["2026-12-31 20:20", /^sacar la basura$/i]]],
  ["recuérdame lavarme las manos antes de comer a las 14", [["2026-12-31 14:00", /antes de comer$/i]]],
  ["recuérdame comprar pan y leche a las 18", [["2026-12-31 18:00", /^comprar pan y leche$/i]]],
];
describe("recordatorios con «antes de» y dosis distintas", () => {
  it.each(CASES)("%s", (s, want) => {
    const got = show(s);
    expect(got.length, got.join(" | ")).toBe(want.length);
    want.forEach(([when, title], i) => {
      expect(got[i], got.join(" | ")).toContain(when);
      expect(got[i]!.replace(/^\S+ \S+ /, ""), got.join(" | ")).toMatch(title);
    });
  });
  it("no se atasca con frases largas", () => {
    const t0 = performance.now();
    for (const s of ["antes del ".repeat(39), "2 pastillas ".repeat(33), "a las 8 y 1 ".repeat(33), "la el la ".repeat(44)]) show(`recuérdame ${s}`.slice(0, 399));
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});
