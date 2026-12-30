/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría del móvil, 2026-12-29: recordatorios que se guardaban mal y
 * contestaban «Listo» (RE-1 a RE-10 y RO-1). Cada frase, con el aviso que
 * tiene que quedar, y su vecina que ya iba bien.
 */
import { describe, expect, it } from "vitest";
import { extractReminderAction, reminderInvalidReason } from "./actionRouter";
import { plainWhen } from "./cuandoLlano";
import { expandReminders, multiReminderText } from "./reminderMulti";
import { extractToolAction } from "./toolRouter";

/** Martes 29 de diciembre de 2026, 7:30. */
const NOW = new Date(2026, 11, 29, 7, 30);
const p2 = (n: number) => String(n).padStart(2, "0");
const show = (a: { text: string; dueAt: string | null; repeat?: string | null }) => {
  if (!a.dueAt) return `sin fecha · ${a.text}`;
  const d = new Date(a.dueAt);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}${a.repeat ? ` ${a.repeat}` : ""} · ${a.text}`;
};
const all = (q: string, now = NOW): string[] => {
  const one = extractReminderAction(q, now);
  return (expandReminders(q, now) ?? (one ? [one] : [])).map(show);
};

describe("RE-1 · los plurales del día se repiten", () => {
  it.each([
    ["recuérdame los viernes a las 7 sacar la basura", "2027-01-01 07:00 week · sacar la basura"],
    ["recuérdame sacar la basura los viernes", "2027-01-01 09:00 week · sacar la basura"],
    ["recuérdame llamar a mi mamá los domingos a las 5 de la tarde", "2027-01-03 17:00 week · llamar a mi mamá"],
    ["remind me Fridays at 7 pm to take out the trash", "2027-01-01 19:00 week · take out the trash"],
    ["me lembra às sextas às 19h de tirar o lixo", "2027-01-01 19:00 week · tirar o lixo"],
    ["me lembra nas sextas às 19h de tirar o lixo", "2027-01-01 19:00 week · tirar o lixo"],
    ["me lembra aos domingos de ligar para a mãe", "2027-01-03 09:00 week · ligar para a mãe"],
    ["remind me nightly at 9 to take my pill", "2026-12-29 21:00 day · take my pill"],
    ["recuérdame diario a las 8 am tomar la pastilla", "2026-12-29 08:00 day · tomar la pastilla"],
    ["recuérdame por las noches tomar la pastilla", "2026-12-29 21:00 day · tomar la pastilla"],
  ])("%s", (q, want) => expect(all(q)).toEqual([want]));

  it("los fines de semana son sábado y domingo", () => {
    expect(all("recuérdame los fines de semana a las 8 am correr")).toEqual(["2027-01-02 08:00 week · correr", "2027-01-03 08:00 week · correr"]);
    expect(all("remind me on weekends at 8 am to run")).toEqual(["2027-01-02 08:00 week · run", "2027-01-03 08:00 week · run"]);
  });
  it("el día en singular sigue siendo una vez, y otras palabras no se tocan", () => {
    expect(all("recuérdame el viernes a las 9 sacar la basura")).toEqual(["2027-01-01 09:00 · sacar la basura"]);
    expect(all("remind me friday at 7 pm to call")).toEqual(["2027-01-01 19:00 · call"]);
    expect(all("recuérdame mañana a las 9 escribir en mi diario")).toEqual(["2026-12-30 09:00 · escribir en mi diario"]);
    expect(plainWhen("los viernes voy al cine", NOW)).toBe("los viernes voy al cine");
  });
});

describe("RE-2 · todas las horas de la lista", () => {
  it.each([
    ["recuérdame tomar la pastilla a las 8, 2 y 10", ["08:00", "14:00", "22:00"]],
    ["recuérdame tomar la pastilla a las 8 am y 8 pm", ["08:00", "20:00"]],
    ["recuérdame tomar la pastilla a las 8:00 y 20:00", ["08:00", "20:00"]],
    ["recuérdame tomar la pastilla a las 8 de la mañana y 8 de la noche", ["08:00", "20:00"]],
    ["remind me at 8, 2 and 10 to take my pill", ["08:00", "14:00", "22:00"]],
    ["me lembra às 8, 14 e 20 de tomar o remédio", ["08:00", "14:00", "20:00"]],
  ])("%s", (q, hours) => expect(all(q).map((x) => x.slice(11, 16))).toEqual(hours));

  it("cada día, las tres tomas", () => {
    expect(all("recuérdame todos los días a las 8, 2 y 10 tomar la pastilla")).toEqual([
      "2026-12-29 08:00 day · tomar la pastilla",
      "2026-12-29 14:00 day · tomar la pastilla",
      "2026-12-29 22:00 day · tomar la pastilla",
    ]);
  });
  it("«a las 8 y 20» son las 8:20, y lo que se cuenta no es una hora", () => {
    expect(all("recuérdame a las 8 y 20 salir")).toEqual(["2026-12-29 08:20 · salir"]);
    expect(all("recuérdame a las 8 comprar 2 y 3 metros de cable")).toHaveLength(1);
  });
});

describe("RE-3 · «de 8 em 8 horas»", () => {
  it.each(["lembra-me de tomar o remédio de 8 em 8 horas", "recuérdame tomar la pastilla de 8 en 8 horas", "recuérdame tomar la pastilla cada 8 horas"])("%s", (q) => {
    const got = all(q);
    expect(got).toHaveLength(3);
    expect(got.every((x) => / day · /.test(x))).toBe(true);
  });
});

describe("RE-4 · contar semanas", () => {
  it.each([
    ["remind me a week from today to call", "2027-01-05 09:00 · call"],
    ["remind me two weeks from today to call", "2027-01-12 09:00 · call"],
    ["recuérdame de hoy en ocho pagar", "2027-01-05 09:00 · pagar"],
    ["recuérdame de hoy en quince a las 10 pagar", "2027-01-12 10:00 · pagar"],
    ["recuérdame el jueves en ocho la cita", "2027-01-07 09:00 · la cita"],
    ["recuérdame el lunes en quince la cita", "2027-01-18 09:00 · la cita"],
    ["remind me a week from friday to call", "2027-01-08 09:00 · call"],
    ["recuérdame hoy a las 8 pagar", "2026-12-29 08:00 · pagar"],
  ])("%s", (q, want) => expect(all(q)).toEqual([want]));
});

describe("RE-5 · excepciones, finales y arranques", () => {
  it("«menos los domingos» son los otros seis días", () => {
    const got = all("recuérdame todos los días a las 9 menos los domingos tomar la pastilla");
    expect(got).toHaveLength(6);
    expect(got.every((x) => x.endsWith("09:00 week · tomar la pastilla"))).toBe(true);
    expect(got.some((x) => x.startsWith("2027-01-03"))).toBe(false);
    expect(all("remind me every day at 9 except sundays to take my pill")).toHaveLength(6);
    expect(all("me lembra todo dia às 9 menos aos domingos de tomar o remédio")).toHaveLength(6);
    expect(all("recuérdame todos los días a las 9 menos sábados y domingos ir a clase")).toHaveLength(5);
  });
  it("«hasta el viernes» se acaba el viernes", () => {
    expect(all("recuérdame todos los días a las 9 hasta el viernes tomar la pastilla")).toEqual([
      "2026-12-29 09:00 · tomar la pastilla",
      "2026-12-30 09:00 · tomar la pastilla",
      "2026-12-31 09:00 · tomar la pastilla",
      "2027-01-01 09:00 · tomar la pastilla",
    ]);
    expect(all("remind me every day at 9 until january 2 to take my pill")).toHaveLength(5);
  });
  it("«a partir del lunes» no suena antes del lunes, y dice que se acaba", () => {
    const got = expandReminders("recuérdame todos los días a las 9 a partir del lunes tomar la pastilla", NOW)!;
    expect(show(got[0]!)).toBe("2027-01-04 09:00 · tomar la pastilla");
    expect(got.every((a) => !a.repeat && a.runsOut)).toBe(true);
    // Si el arranque es el próximo que tocaba, el aviso diario de siempre vale.
    expect(all("recuérdame todos los días a las 7 a partir de mañana tomar la pastilla")).toEqual(["2026-12-30 07:00 day · tomar la pastilla"]);
  });
  it("los demás ritmos también se acaban, y un día suelto se salta", () => {
    expect(all("recuérdame de lunes a viernes a las 8 hasta el 15 de enero ir a clase")).toHaveLength(14);
    expect(all("recuérdame desde el lunes hasta el viernes a las 8 ir a clase").map((x) => x.slice(0, 10))).toEqual(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"]);
    const skip = all("recuérdame todos los martes menos el 5 de enero ir al taller");
    expect(skip.slice(0, 2)).toEqual(["2026-12-29 09:00 · ir al taller", "2027-01-12 09:00 · ir al taller"]);
  });
  it("«hasta» que no es un final no cambia nada", () => {
    expect(all("recuérdame mañana a las 9 caminar hasta el parque")).toEqual(["2026-12-30 09:00 · caminar hasta el parque"]);
  });
});

describe("RE-6 · ritmos de meses", () => {
  it.each([
    ["recuérdame el primer lunes de cada mes la junta", "2027-01-04 09:00 · la junta", 12],
    ["remind me the last friday of every month to pay", "2027-01-29 09:00 · pay", 12],
    ["me lembra toda primeira segunda do mês de pagar", "2027-01-04 09:00 · pagar", 12],
    ["recuérdame el último día de cada mes pagar la renta", "2026-12-31 09:00 · pagar la renta", 12],
    ["recuérdame cada 6 meses ir al dentista", "2027-06-29 09:00 · ir al dentista", 4],
    ["recuérdame cada 72 horas cambiar el parche", "2027-01-01 09:00 · cambiar el parche", 20],
  ])("%s", (q, first, count) => {
    const got = expandReminders(q, NOW)!;
    expect(show(got[0]!)).toBe(first);
    expect(got).toHaveLength(count);
    expect(got.every((a) => a.runsOut)).toBe(true);
  });
  it("«el último viernes del mes» es el de este mes, o el del que viene si ya pasó", () => {
    expect(all("recuérdame el último viernes del mes pagar")).toEqual(["2027-01-29 09:00 · pagar"]);
  });
  it("la confirmación dice cuál es el último", () => {
    const saved = [{ text: "regar", when: "el jueves" }, { text: "regar", when: "el sábado" }];
    expect(multiReminderText(saved, 0, "es", undefined, true)).toContain("el último es el sábado");
    expect(multiReminderText(saved, 0, "en", undefined, true)).toContain("the last one is");
    expect(multiReminderText(saved, 0, "pt", undefined, true)).toContain("o último é");
    expect(multiReminderText(saved, 0, "es")).not.toContain("último");
  });
});

describe("RE-7 · horas corrientes", () => {
  it.each([
    ["recuérdame en hora y media sacar el pollo", "2026-12-29 09:00 · sacar el pollo"],
    ["remind me in an hour and a half to check the oven", "2026-12-29 09:00 · check the oven"],
    ["me lembra daqui a uma hora e meia de desligar o forno", "2026-12-29 09:00 · desligar o forno"],
    ["recuérdame en un par de horas llamar", "2026-12-29 09:30 · llamar"],
    ["remind me in a couple of hours to call", "2026-12-29 09:30 · call"],
    ["recuérdame mañana a un cuarto para las diez llamar a Ana", "2026-12-30 09:45 · llamar a Ana"],
    ["me lembra amanhã às quinze para as dez de ligar", "2026-12-30 09:45 · ligar"],
    ["recuérdame el fin de semana lavar el carro", "2027-01-02 09:00 · lavar el carro"],
    ["remind me this weekend to wash the car", "2027-01-02 09:00 · wash the car"],
    ["recuérdame en navidad llamar a mamá", "2027-12-25 09:00 · llamar a mamá"],
    ["recuérdame en año nuevo llamar a mamá", "2027-01-01 09:00 · llamar a mamá"],
    ["recuérdame el último día del mes pagar la renta", "2026-12-31 09:00 · pagar la renta"],
    ["remind me on the last day of the month to pay rent", "2026-12-31 09:00 · pay rent"],
  ])("%s", (q, want) => expect(all(q)).toEqual([want]));
});

describe("RE-8 · dos fechas, dos avisos", () => {
  it.each([
    ["recuérdame mañana y pasado a las 9 tomar la pastilla", ["2026-12-30 09:00 · tomar la pastilla", "2026-12-31 09:00 · tomar la pastilla"]],
    ["recuérdame el 24 y 31 de enero pagar", ["2027-01-24 09:00 · pagar", "2027-01-31 09:00 · pagar"]],
    ["recuérdame el 5 y el 20 de cada mes pagar", ["2027-01-05 09:00 month · pagar", "2027-01-20 09:00 month · pagar"]],
    ["remind me on january 24 and 31 to pay", ["2027-01-24 09:00 · pay", "2027-01-31 09:00 · pay"]],
    ["me lembra hoje e amanhã às 9 de tomar o remédio", ["2026-12-29 09:00 · tomar o remédio", "2026-12-30 09:00 · tomar o remédio"]],
  ])("%s", (q, want) => expect(all(q)).toEqual(want));
});

it("dos tareas en dos días son dos avisos", () => {
  expect(all("recuérdame los jueves pagar y los viernes cobrar")).toEqual(["2026-12-31 09:00 week · pagar", "2027-01-01 09:00 week · cobrar"]);
});

it("con otra fecha dicha, la fiesta y el día en plural son parte de lo que se recuerda", () => {
  expect(all("recuérdame planear el fin de semana mañana a las 9")).toEqual(["2026-12-30 09:00 · planear el fin de semana"]);
  expect(all("remind me to buy gifts for christmas tomorrow at 9")).toEqual(["2026-12-30 09:00 · buy gifts for christmas"]);
  expect(all("recuérdame mañana llevar pan a los domingos en familia")).toEqual(["2026-12-30 09:00 · llevar pan a los domingos en familia"]);
});

describe("RE-9 · títulos limpios", () => {
  it.each([
    ["remind me at half past 7 to call", "call"],
    ["recuérdame el 15 de enero del 27 a las 10am cita con el dentista", "cita con el dentista"],
    ["recuérdame ver el capítulo 7 a las 9", "ver el capítulo 7"],
    ["recuérdame la cita del doctor del viernes a las 3", "la cita del doctor"],
    ["recuérdame los 14 de febrero comprar flores", "comprar flores"],
    ["recuérdame llamar al Dr. Pérez el viernes 10", "llamar al Dr. Pérez"],
  ])("%s", (q, title) => expect(extractReminderAction(q, NOW)?.text).toBe(title));
});

describe("RE-10 · la rutina de las 6 y las 7 es de la mañana", () => {
  it.each([
    ["recuérdame todos los días a las 7 tomar la pastilla", "2026-12-30 07:00 day · tomar la pastilla"],
    ["remind me every day at 6:30 to run", "2026-12-30 06:30 day · run"],
    ["recuérdame todos los días a las 7 de la tarde tomar la pastilla", "2026-12-29 19:00 day · tomar la pastilla"],
    ["recuérdame todos los días a las 7 pm tomar la pastilla", "2026-12-29 19:00 day · tomar la pastilla"],
    ["recuérdame todas las noches a las 7 tomar la pastilla", "2026-12-29 19:00 day · tomar la pastilla"],
    ["recuérdame todos los días a las 7 hacer la cena", "2026-12-29 19:00 day · hacer la cena"],
    ["recuérdame todos los días a las 5 regar", "2026-12-29 17:00 day · regar"],
  ])("%s", (q, want) => expect(all(q)).toEqual([want]));
});

describe("RO-1 · alarmas y recordatorios dichos como se dicen", () => {
  const act = (q: string) => extractToolAction(q, NOW);
  it("cancela la alarma de las 6: la de las 6:00 o la de las 18:00", () => {
    expect(act("cancela la alarma de las 6")).toMatchObject({ kind: "reminderDelete", target: { type: "ask" }, clock: [360, 1080] });
    expect(act("cancel my alarm for 6:30 am")).toMatchObject({ kind: "reminderDelete", clock: [390] });
    expect(act("cancela o alarme das 6 da manhã")).toMatchObject({ kind: "reminderDelete", clock: [360] });
    expect(act("quita la alarma de las siete de la noche")).toMatchObject({ kind: "reminderDelete", clock: [1140] });
  });
  it("quita todos los recordatorios de hoy", () => {
    expect(act("quita todos los recordatorios de hoy")).toMatchObject({ kind: "reminderDelete", target: { type: "all" }, range: "today" });
    expect(act("borra todas las alarmas")).toMatchObject({ kind: "reminderDelete", target: { type: "all" } });
  });
  it("por su nombre sigue igual", () => {
    expect(act("borra el recordatorio de pagar la luz")).toMatchObject({ kind: "reminderDelete", target: { type: "one", query: "pagar la luz" } });
  });
  it.each([
    ["recordatorio: dentista viernes 10am", "2027-01-01 10:00 · dentista"],
    ["reminder: call mom tomorrow at 9", "2026-12-30 09:00 · call mom"],
    ["lembrete: dentista amanhã às 10", "2026-12-30 10:00 · dentista"],
    ["hazme acordar de la leche a las 6 de la tarde", "2026-12-29 18:00 · la leche"],
  ])("%s", (q, want) => expect(all(q)).toEqual([want]));
});

it("una semana sin día se sigue preguntando", () => {
  expect(extractReminderAction("me lembra semana que vem de ligar para o médico", NOW)).toBeNull();
  expect(reminderInvalidReason("lembra-me na semana que vem de ligar", NOW)).toBeTruthy();
});

it("leer el cuándo cuesta poco aunque el mensaje sea raro", () => {
  for (const q of ["recuérdame " + "los ".repeat(140), "recuérdame a las " + "8, ".repeat(120), "remind me " + "every day until ".repeat(24), "recuérdame " + " ".repeat(380) + "x"]) {
    const t0 = performance.now();
    expandReminders(q, NOW);
    extractReminderAction(q, NOW);
    expect(performance.now() - t0).toBeLessThan(400);
  }
});
