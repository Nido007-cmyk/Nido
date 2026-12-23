/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import { extractCalcAction, extractReminderAction, extractTimerAction, extractWeeklyPlanAction, generateWeeklyPlan, parseReminderDateTime, reminderInvalidWhen } from "./actionRouter";

describe("actionRouter: calculadora (FIX 2026-10-07)", () => {
  it("extrae 'cuánto es 245 * 38'", () => {
    const r = extractCalcAction("Cuánto es 245 * 38");
    expect(r).not.toBeNull();
    expect(r!.expression).toBe("245 * 38");
    expect(r!.result).toBe(9310);
  });

  it("extrae 'calcula 10/3'", () => {
    const r = extractCalcAction("calcula 10/3");
    expect(r).not.toBeNull();
    expect(r!.result).toBeCloseTo(3.333, 2);
  });

  it("I-12: «cuánto es 10^1000» se marca demasiado grande, no cae al modelo", () => {
    const r = extractCalcAction("cuánto es 10^1000");
    expect(r).not.toBeNull();
    expect(r!.tooLarge).toBe(true);
    expect(r!.expression).toBe("10^1000");
    // La división entre cero conserva su marca propia.
    expect(extractCalcAction("cuánto es 10/0")!.divisionByZero).toBe(true);
    expect(extractCalcAction("cuánto es 10/0")!.tooLarge).toBeUndefined();
  });

  it("retorna null sin patrón de cálculo", () => {
    expect(extractCalcAction("hola, ¿cómo estás?")).toBeNull();
    expect(extractCalcAction("cuánto cuesta el pan")).toBeNull();
  });

  it("retorna null para expresión inválida", () => {
    expect(extractCalcAction("cuánto es abc")).toBeNull();
  });
});

describe("actionRouter: recordatorios (FIX 2026-10-07)", () => {
  it("extrae 'agrégame cita con el doctor el viernes a las 10'", () => {
    const r = extractReminderAction("Agrégame cita con el doctor el viernes a las 10");
    expect(r).not.toBeNull();
    expect(r!.text).toContain("doctor");
  });

  it("extrae 'créame un recordatorio para comprar leche'", () => {
    const r = extractReminderAction("créame un recordatorio para comprar leche");
    expect(r).not.toBeNull();
    expect(r!.text).toContain("leche");
  });

  it("retorna null sin patrón", () => {
    expect(extractReminderAction("hola")).toBeNull();
  });
});

describe("WEEKLY-PLAN 2026-10-07", () => {
  it("detecta plan my week en inglés", () => {
    const a = extractWeeklyPlanAction("Help me plan my week: I work 9 to 6");
    expect(a).not.toBeNull();
    expect(a!.workStart).toBe(9);
    expect(a!.workEnd).toBe(18);
  });

  it("detecta planifica mi semana en español", () => {
    const a = extractWeeklyPlanAction("Planifica mi semana, trabajo de 9 a 18");
    expect(a).not.toBeNull();
    expect(a!.workStart).toBe(9);
    expect(a!.workEnd).toBe(18);
  });

  it("extrae ejercicio 3 veces", () => {
    const a = extractWeeklyPlanAction("plan my week, exercise 3 times, work 9 to 6");
    expect(a!.exerciseDays).toBe(3);
  });

  it("no detecta mensajes normales", () => {
    expect(extractWeeklyPlanAction("hola cómo estás")).toBeNull();
    expect(extractWeeklyPlanAction("cuánto es 2+2")).toBeNull();
  });

  it("0.1.24 (H-6): la petición en portugués genera el plan EN portugués", () => {
    // Sonda P3: «planeja minha semana…» → lang «es» y plan en español,
    // porque «semana» también es palabra portuguesa y ganaba el ES.
    const a = extractWeeklyPlanAction("planeja minha semana: trabalho das 9 às 18, exercício 1 hora, família");
    expect(a).not.toBeNull();
    expect(a!.lang).toBe("pt");
    const plan = generateWeeklyPlan(a!);
    expect(plan).toContain("Horário semanal (trabalho 9:00–18:00):");
    expect(plan).toContain("**Segunda-feira**");
    expect(plan).toContain("**Sexta-feira**");
    expect(plan).toContain("Trabalho");
    expect(plan).toContain("Tempo em família");
    expect(plan).not.toContain("Horario semanal");
    // Horas PT reales, no el defecto: «trabalho das 8 às 17».
    const b = extractWeeklyPlanAction("faz um plano semanal, trabalho das 8 às 17, exercício 3 vezes");
    expect(b!.lang).toBe("pt");
    expect(b!.workStart).toBe(8);
    expect(b!.workEnd).toBe(17);
    expect(b!.exerciseDays).toBe(3);
    // El ES sigue en español y el EN en inglés.
    expect(extractWeeklyPlanAction("organiza mi semana")!.lang).toBe("es");
    expect(extractWeeklyPlanAction("plan my week")!.lang).toBe("en");
  });

  it("genera 7 días sin traslapes", () => {
    const plan = generateWeeklyPlan({ workStart: 9, workEnd: 18, exerciseDays: 3, wantsFamilyTime: true, lang: "en" });
    // 7 días mencionados
    expect(plan).toContain("Monday");
    expect(plan).toContain("Sunday");
    // Horario de trabajo correcto (no inventa 8AM)
    expect(plan).toContain("9:00 AM");
    expect(plan).toContain("6:00 PM");
    // No contiene los turnos inventados del bug
    expect(plan).not.toContain("8:00 AM");
  });
});

describe("CALENDAR-FIX 2026-10-07: parseo de fechas", () => {
  it("parsea 'el viernes a las 10'", () => {
    const r = extractReminderAction("agrégame cita con el doctor el viernes a las 10");
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    const d = new Date(r!.dueAt!);
    expect(d.getDay()).toBe(5); // viernes
    expect(d.getHours()).toBe(10);
    // El texto no debe contener la fecha duplicada
    expect(r!.text.toLowerCase()).not.toContain("viernes");
  });

  it("parsea 'mañana'", () => {
    const r = extractReminderAction("créame un recordatorio para comprar leche mañana");
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    const d = new Date(r!.dueAt!);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect(d.getDate()).toBe(tomorrow.getDate());
  });

  it("sin fecha clara → dueAt null", () => {
    const r = extractReminderAction("agrégame un recordatorio para algo");
    expect(r).not.toBeNull();
    // "algo" no es fecha
    expect(r!.dueAt).toBeNull();
  });

  it("LOOP-1 FIX: 'recuérdame comprar pan' se captura como recordatorio", () => {
    const r = extractReminderAction("recuérdame comprar pan");
    expect(r).not.toBeNull();
    expect(r!.text.toLowerCase()).toContain("comprar pan");
  });

  it("LOOP-1 FIX: 'remember me to call mom' se captura como recordatorio", () => {
    const r = extractReminderAction("remember me to call mom");
    expect(r).not.toBeNull();
    expect(r!.text.toLowerCase()).toContain("call mom");
  });

  // M1 (no rollover silencioso) sigue: no se inventa 01:00 del día
  // siguiente. Desde 0.1.75 tampoco se guarda un aviso SIN hora (nunca
  // sonaría): no se crea y el chat lo dice (reminderInvalidWhen).
  it("M1 FIX: 'a las 25' es inválido (no rollover silencioso, no se guarda sin hora)", () => {
    expect(extractReminderAction("recuérdame comprar pan mañana a las 25")).toBeNull();
    expect(reminderInvalidWhen("recuérdame comprar pan mañana a las 25")).toBe(true);
  });

  it("M1 FIX: '10:75' es inválido (no rollover silencioso, no se guarda sin hora)", () => {
    expect(extractReminderAction("recuérdame llamar mañana a las 10:75")).toBeNull();
    expect(reminderInvalidWhen("recuérdame llamar mañana a las 10:75")).toBe(true);
  });
});

describe("0.1.19: recurrencia pedida y título 'para'", () => {
  it("'cada día recuérdame…' se repite cada día (0.1.32; antes solo se avisaba)", () => {
    const r = extractReminderAction("cada día recuérdame tomar la pastilla a las 9");
    expect(r).not.toBeNull();
    expect(r!.text).toContain("tomar la pastilla");
    expect(r!.dueAt).not.toBeNull();
    expect(r!.repeat).toBe("day");
    expect(r!.recurrenceRequested).toBeUndefined();
  });

  it("'cada 2 días' sigue sin soporte: una vez y se avisa (0.1.35: cada mes/año sí)", () => {
    const r = extractReminderAction("recuérdame regar las plantas cada 2 días a las 8");
    expect(r).not.toBeNull();
    expect(r!.repeat).toBeUndefined();
    expect(r!.recurrenceRequested).toBe(true);
    expect(r!.text).toBe("regar las plantas");
  });

  it("sin palabras de repetición, la marca no aparece", () => {
    const r = extractReminderAction("recuérdame tomar la pastilla a las 9");
    expect(r).not.toBeNull();
    expect(r!.recurrenceRequested).toBeUndefined();
  });

  it("'ponme un recordatorio para el viernes' no crea un recordatorio titulado 'para'", () => {
    expect(extractReminderAction("ponme un recordatorio para el viernes")).toBeNull();
  });

  it("con contenido, el 'para' inicial no contamina el título", () => {
    const r = extractReminderAction("ponme un recordatorio para comprar leche el viernes");
    expect(r).not.toBeNull();
    expect(r!.text).toBe("comprar leche");
    expect(r!.dueAt).not.toBeNull();
  });
});

describe("0.1.19: 'recuerda que' ambiguo y preguntas disfrazadas", () => {
  it("'recuerda que mañana tengo dentista' → recordatorio, no hecho", () => {
    const r = extractReminderAction("recuerda que mañana tengo dentista");
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    expect(r!.text.toLowerCase()).toContain("dentista");
    expect(r!.text.toLowerCase()).not.toContain("mañana");
  });

  it("'remember that tomorrow I have the dentist' → recordatorio", () => {
    const r = extractReminderAction("remember that tomorrow I have the dentist");
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
  });

  it("sin evento en primera persona NO es recordatorio (sigue memoria)", () => {
    expect(extractReminderAction("recuerda que mi mamá se llama Marta")).toBeNull();
    expect(extractReminderAction("recuerda que el cumpleaños de mi mamá es el 15 de marzo")).toBeNull();
    expect(extractReminderAction("recuerda que me gusta el café")).toBeNull();
  });

  it("una pregunta no crea un recordatorio basura", () => {
    expect(extractReminderAction("recuérdame cómo se llama la capital de Francia")).toBeNull();
    expect(extractReminderAction("recuérdame qué día es hoy")).toBeNull();
    expect(extractReminderAction("remind me what time it is")).toBeNull();
  });
});

describe("0.1.19: la hora ANTES del verbo no se pierde", () => {
  it("'en media hora recuérdame la junta' → dueAt ≈ +30 min", () => {
    const before = Date.now();
    const r = extractReminderAction("en media hora recuérdame la junta");
    expect(r).not.toBeNull();
    expect(r!.text).toBe("la junta");
    expect(r!.dueAt).not.toBeNull();
    const d = new Date(r!.dueAt!).getTime();
    expect(d - before).toBeGreaterThan(25 * 60 * 1000);
    expect(d - before).toBeLessThan(35 * 60 * 1000);
  });

  it("'mañana recuérdame comprar pan' → dueAt mañana, no null", () => {
    const r = extractReminderAction("mañana recuérdame comprar pan");
    expect(r).not.toBeNull();
    expect(r!.text).toBe("comprar pan");
    expect(r!.dueAt).not.toBeNull();
    const d = new Date(r!.dueAt!);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect(d.getDate()).toBe(tomorrow.getDate());
  });

  it("'en 20 minutos recuérdame sacar el pan' → dueAt ≈ +20 min", () => {
    const before = Date.now();
    const r = extractReminderAction("en 20 minutos recuérdame sacar el pan");
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    const d = new Date(r!.dueAt!).getTime();
    expect(d - before).toBeGreaterThan(15 * 60 * 1000);
    expect(d - before).toBeLessThan(25 * 60 * 1000);
  });

  it("sin hora en ninguna parte → dueAt sigue null (sin inventar)", () => {
    const r = extractReminderAction("por favor recuérdame comprar pan");
    expect(r).not.toBeNull();
    expect(r!.dueAt).toBeNull();
  });
});

describe("TESTFIX-2026-10-08: tiempos relativos y hora suelta", () => {
  it("parsea 'Recuerdame en 2 minutes tengo que salir' (evidencia física)", () => {
    const before = Date.now();
    const r = extractReminderAction("Recuerdame en 2 minutes tengo que salir");
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    const d = new Date(r!.dueAt!).getTime();
    // ~2 minutos en el futuro (tolerancia 90s)
    expect(d - before).toBeGreaterThan(30 * 1000);
    expect(d - before).toBeLessThan(210 * 1000);
    // El texto no debe contener el tiempo relativo
    expect(r!.text.toLowerCase()).not.toContain("2 minutes");
    expect(r!.text.toLowerCase()).toContain("tengo que salir");
  });

  it("parsea 'en dos minutos' con palabra numérica", () => {
    const before = Date.now();
    const r = extractReminderAction("recuérdame en dos minutos que tengo que salir");
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    const d = new Date(r!.dueAt!).getTime();
    expect(d - before).toBeGreaterThan(30 * 1000);
    expect(d - before).toBeLessThan(210 * 1000);
    expect(r!.text.toLowerCase()).not.toContain("dos minutos");
  });

  it("parsea 'en 1 hora' en inglés 'in 1 hour'", () => {
    const before = Date.now();
    const r = extractReminderAction("remember me to call mom in 1 hour");
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    const d = new Date(r!.dueAt!).getTime();
    expect(d - before).toBeGreaterThan(50 * 60 * 1000);
    expect(d - before).toBeLessThan(70 * 60 * 1000);
  });

  it("parsea hora suelta 'a las 6:02' como hoy (evidencia física)", () => {
    const r = extractReminderAction("recuérdame a las 23:59 que tengo que salir");
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    const d = new Date(r!.dueAt!);
    expect(d.getHours()).toBe(23);
    expect(d.getMinutes()).toBe(59);
    // Hoy o mañana (rollover M2 si ya pasó), nunca null
    const now = new Date();
    const diffDays = Math.floor((d.getTime() - now.getTime()) / 86400000);
    expect(diffDays).toBeLessThanOrEqual(1);
  });

  it("hora suelta pasada → mañana (rollover M2)", () => {
    const r = extractReminderAction("recuérdame a las 00:01 que es medianoche");
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    const d = new Date(r!.dueAt!);
    expect(d.getTime()).toBeGreaterThan(Date.now());
  });

  it("'en 0 minutos' no crea recordatorio en el pasado", () => {
    // I-06 (auditoría del 19 dic): ni en el pasado ni guardado sin fecha
    // con «en 0 minutos» en el título; se dice que esa hora no vale.
    expect(extractReminderAction("recuérdame en 0 minutos algo")).toBeNull();
    expect(reminderInvalidWhen("recuérdame en 0 minutos algo")).toBe(true);
  });

  it("sin tiempo → dueAt null (pregunta de seguimiento honesta)", () => {
    const r = extractReminderAction("recuérdame comprar pan");
    expect(r).not.toBeNull();
    expect(r!.dueAt).toBeNull();
  });
});

describe("0.1.14 — calculadora y recordatorios en inglés y portugués (guía)", () => {
  it("calculadora: what is / calculate / quanto é", () => {
    expect(extractCalcAction("what is 245 * 38")?.result).toBe(9310);
    expect(extractCalcAction("what is (100 + 50) * 2")?.result).toBe(300);
    expect(extractCalcAction("calculate 3^2")?.result).toBe(9);
    expect(extractCalcAction("quanto é 245 * 38")?.result).toBe(9310);
  });
  it("calculadora: nunca captura preguntas que no son cuentas", () => {
    expect(extractCalcAction("what is love")).toBeNull();
    expect(extractCalcAction("what's the capital of France")).toBeNull();
    expect(extractCalcAction("quanto é o dólar hoje")).toBeNull();
  });
  it("recordatorios: remind me (to) / me lembra de / lembre-me de", () => {
    expect(extractReminderAction("remind me to buy milk in 2 hours")?.text).toBe("buy milk");
    expect(extractReminderAction("remind me to call mom tomorrow at 5")?.text).toBe("call mom");
    expect(extractReminderAction("me lembra de comprar leite em 2 horas")?.text).toBe("comprar leite");
    expect(extractReminderAction("me lembra de comprar leite em 2 horas")?.dueAt).not.toBeNull();
    expect(extractReminderAction("lembre-me de ligar para a Ana amanhã às 5")?.text).toBe("ligar para a Ana");
  });
  it("'me lembra que X' es memoria, no recordatorio", () => {
    expect(extractReminderAction("me lembra que minha cor favorita é azul")).toBeNull();
  });
});

describe("0.1.20 (P3-11) — verbos de aviso crean recordatorio", () => {
  it("«avísame a las 3 de estudiar» → texto «estudiar» con hora", () => {
    const r = extractReminderAction("avísame a las 3 de estudiar");
    expect(r).not.toBeNull();
    expect(r!.text).toBe("estudiar");
    expect(r!.dueAt).not.toBeNull();
    expect(new Date(r!.dueAt!).getHours()).toBe(15);
  });

  it("«avísame cuando sean las 3» → aviso llamado «Aviso»", () => {
    // 2026-12-23 (tablet): el título era la frase entera.
    const r = extractReminderAction("avísame cuando sean las 3");
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    expect(new Date(r!.dueAt!).getHours()).toBe(15);
    expect(r!.text).toBe("Aviso");
  });

  it("2026-12-23 (tablet): «avísame en 20 minutos» no guarda la frase entera", () => {
    for (const q of ["Avísame en 20 minutos", "Avísame en 20 minutos.", "Avisame en 20 minutos!", "avísame en veinte minutos", "Me avisas en 20 minutos", "me avisa às 3"]) {
      expect(extractReminderAction(q)?.text, q).toBe("Aviso");
    }
    expect(extractReminderAction("let me know at 5")?.text).toBe("Reminder");
    // Con tarea, el título sigue siendo la tarea.
    expect(extractReminderAction("avísame en 20 minutos que saque la ropa")?.text).toBe("saque la ropa");
  });

  it("2026-12-23 (tablet): «me avisas en 20 minutos» es una cuenta atrás, como «avísame en 20 minutos»", () => {
    expect(extractTimerAction("Me avisas en 20 minutos")).toEqual({ label: null, durationMs: 20 * 60_000 });
    expect(extractTimerAction("Avísame en 20 minutos")).toEqual({ label: null, durationMs: 20 * 60_000 });
  });

  it("«despiértame a las 7» → recordatorio a las 7", () => {
    const r = extractReminderAction("despiértame a las 7");
    expect(r).not.toBeNull();
    expect(new Date(r!.dueAt!).getHours()).toBe(7);
  });

  it("EN/PT: «wake me at 7» y «me acorde às 7»", () => {
    expect(extractReminderAction("wake me at 7")).not.toBeNull();
    expect(extractReminderAction("me acorde às 7")).not.toBeNull();
    const en = extractReminderAction("let me know at 3 to study");
    expect(en?.text).toBe("study");
  });

  it("la guardia de preguntas sigue intacta con los verbos nuevos", () => {
    expect(extractReminderAction("avísame cómo llegar al centro")).toBeNull();
  });
});

describe("0.1.20 (P3-14) — plan semanal: formas naturales", () => {
  it("las que faltaban ahora entran", () => {
    expect(extractWeeklyPlanAction("hazme un plan semanal")).not.toBeNull();
    expect(extractWeeklyPlanAction("quiero un plan semanal")).not.toBeNull();
    expect(extractWeeklyPlanAction("plan semanal")).not.toBeNull();
    expect(extractWeeklyPlanAction("hazme un plan para mi semana")).not.toBeNull();
    expect(extractWeeklyPlanAction("make me a weekly plan")).not.toBeNull();
    expect(extractWeeklyPlanAction("weekly plan")).not.toBeNull();
    expect(extractWeeklyPlanAction("faz um plano semanal")).not.toBeNull();
    expect(extractWeeklyPlanAction("planeja minha semana")).not.toBeNull();
    expect(extractWeeklyPlanAction("planifica la semana")).not.toBeNull();
  });

  it("las que ya funcionaban siguen", () => {
    expect(extractWeeklyPlanAction("planifica mi semana")).not.toBeNull();
    expect(extractWeeklyPlanAction("plan my week")).not.toBeNull();
  });

  it("trampas: preguntas y otros «planes» no generan plan", () => {
    expect(extractWeeklyPlanAction("¿cuánto cuesta el plan semanal del gimnasio?")).toBeNull();
    expect(extractWeeklyPlanAction("mi plan de datos es caro")).toBeNull();
    expect(extractWeeklyPlanAction("qué buen plan para el fin de semana")).toBeNull();
  });
});

describe("0.1.20 (P3-16) — temporizador", () => {
  it("formas explícitas en los tres idiomas, con y sin etiqueta", () => {
    expect(extractTimerAction("pon un temporizador de 10 minutos")).toEqual({ label: null, durationMs: 600_000 });
    expect(extractTimerAction("ponme un temporizador de 1 hora y 30 minutos para la pasta")).toEqual({ label: "la pasta", durationMs: 5_400_000 });
    expect(extractTimerAction("temporizador de 45 segundos")).toEqual({ label: null, durationMs: 45_000 });
    expect(extractTimerAction("pon un temporizador de media hora")).toEqual({ label: null, durationMs: 1_800_000 });
    expect(extractTimerAction("set a timer for 10 minutes")).toEqual({ label: null, durationMs: 600_000 });
    expect(extractTimerAction("set a timer for half an hour for the rice")).toEqual({ label: "the rice", durationMs: 1_800_000 });
    expect(extractTimerAction("coloca um temporizador de 10 minutos para a massa")).toEqual({ label: "a massa", durationMs: 600_000 });
    expect(extractTimerAction("pon un temporizador de diez minutos")).toEqual({ label: null, durationMs: 600_000 });
  });

  it("sin duración válida o con forma de pregunta, no hay temporizador", () => {
    expect(extractTimerAction("pon un temporizador")).toBeNull();
    expect(extractTimerAction("pon un temporizador de 2 días")).toBeNull();
    expect(extractTimerAction("¿cuánto dura un temporizador de cocina?")).toBeNull();
    expect(extractTimerAction("pon un temporizador de 10 minutos para 20 minutos")).toBeNull();
    expect(extractTimerAction("recuérdame en 10 minutos comprar pan")).toBeNull();
  });
});

describe("N-01 (auditoría 2026-11-01) — el «que» complementante no es una pregunta", () => {
  // Las fechas se afirman contra el reloj real (el núcleo parsea sin
  // `now`): «mañana» es el día siguiente a las 9:00.
  const expectTomorrow9 = (dueAt: string | null) => {
    expect(dueAt).not.toBeNull();
    const d = new Date(dueAt!);
    const t = new Date();
    t.setDate(t.getDate() + 1);
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([t.getFullYear(), t.getMonth(), t.getDate()]);
    expect(d.getHours()).toBe(9);
    expect(d.getMinutes()).toBe(0);
  };
  const expectNextAt = (dueAt: string | null, hour: number) => {
    expect(dueAt).not.toBeNull();
    const d = new Date(dueAt!);
    expect(d.getHours()).toBe(hour);
    expect(d.getMinutes()).toBe(0);
    expect(d.getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(d.getTime()).toBeLessThan(Date.now() + 25 * 3600_000);
  };

  it("la forma cortés con «que» crea (con signos y en dictado sin signos)", () => {
    for (const phrase of [
      "¿Puedes recordarme que compre leche mañana?",
      "Puedes recordarme que compre leche mañana",
    ]) {
      const r = extractReminderAction(phrase);
      expect(r).not.toBeNull();
      expect(r!.text).toBe("compre leche");
      expectTomorrow9(r!.dueAt);
    }
  });

  it("«¿Podrías recordarme que pague la luz el viernes?» crea para el viernes a las 9", () => {
    const r = extractReminderAction("¿Podrías recordarme que pague la luz el viernes?");
    expect(r).not.toBeNull();
    expect(r!.text).toBe("pague la luz");
    const d = new Date(r!.dueAt!);
    expect(d.getDay()).toBe(5);
    expect(d.getHours()).toBe(9);
    expect(d.getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(d.getTime()).toBeLessThan(Date.now() + 8 * 24 * 3600_000);
  });

  it("«Recuérdame que compre leche mañana» crea (antes: null y hecho espurio)", () => {
    const r = extractReminderAction("Recuérdame que compre leche mañana");
    expect(r).not.toBeNull();
    expect(r!.text).toBe("compre leche");
    expectTomorrow9(r!.dueAt);
  });

  it("«¿Me recuerdas que llame al médico mañana?» crea", () => {
    const r = extractReminderAction("¿Me recuerdas que llame al médico mañana?");
    expect(r).not.toBeNull();
    expect(r!.text).toBe("llame al médico");
    expectTomorrow9(r!.dueAt);
  });

  it("«Avísame que saque la ropa a las 3» crea para la siguiente ocurrencia de las 15:00", () => {
    const r = extractReminderAction("Avísame que saque la ropa a las 3");
    expect(r).not.toBeNull();
    expect(r!.text).toBe("saque la ropa");
    expectNextAt(r!.dueAt, 15);
  });

  it("«Despiértame que salgo a las 7» crea para la siguiente ocurrencia de las 7:00", () => {
    const r = extractReminderAction("Despiértame que salgo a las 7");
    expect(r).not.toBeNull();
    expect(r!.text).toContain("salgo");
    expectNextAt(r!.dueAt, 7);
  });

  it("el dictado sin acentos entra entero: «Recuerdame que compre la leche manana»", () => {
    const r = extractReminderAction("Recuerdame que compre la leche manana");
    expect(r).not.toBeNull();
    expect(r!.text).toContain("leche");
    expectTomorrow9(r!.dueAt);
  });

  it("«Puedes recordarme que te llamo mañana» crea con título «te llamo» (aceptado: es lo pedido)", () => {
    const r = extractReminderAction("Puedes recordarme que te llamo mañana");
    expect(r).not.toBeNull();
    expect(r!.text).toBe("te llamo");
    expectTomorrow9(r!.dueAt);
  });

  it("la mezcla del hogar entra: «Remind me que compre leche mañana»", () => {
    const r = extractReminderAction("Remind me que compre leche mañana");
    expect(r).not.toBeNull();
    expect(r!.text).toBe("compre leche");
    expectTomorrow9(r!.dueAt);
  });

  it("inglés: «Remind me that I have a dentist tomorrow» crea SIN el «that» en el título", () => {
    const r = extractReminderAction("Remind me that I have a dentist tomorrow");
    expect(r).not.toBeNull();
    expect(r!.text).toBe("I have a dentist");
    expectTomorrow9(r!.dueAt);
  });

  it("portugués: el infinitivo «lembrar» crea con fecha (las tres formas)", () => {
    for (const phrase of [
      "Pode me lembrar de comprar leite amanhã?",
      "Você pode me lembrar de comprar leite amanhã?",
      "Você me lembra de comprar leite amanhã?",
    ]) {
      const r = extractReminderAction(phrase);
      expect(r).not.toBeNull();
      expect(r!.text).toBe("comprar leite");
      expectTomorrow9(r!.dueAt);
    }
  });

  it("portugués: el infinitivo sin fecha NO crea (requisito 0.1.41, como las formas de pregunta)", () => {
    expect(extractReminderAction("Pode me lembrar de comprar leite")).toBeNull();
    expect(extractReminderAction("Você pode me lembrar de comprar leite")).toBeNull();
  });

  it("las preguntas disfrazadas siguen sin crear (guardia y doble control)", () => {
    expect(extractReminderAction("¿Puedes recordarme qué significa esto?")).toBeNull();
    expect(extractReminderAction("¿Puedes recordarme cómo se llama la capital de Francia?")).toBeNull();
    expect(extractReminderAction("¿Puedes recordarme que cómo se llama la capital?")).toBeNull();
  });

  it("el residuo declarado: «Recuérdame que significa esto» (sin fecha) no crea", () => {
    expect(extractReminderAction("Recuérdame que significa esto")).toBeNull();
  });

  it("el hecho disfrazado sin fecha declarada no crea: «…que mi cumple es en mayo»", () => {
    expect(extractReminderAction("¿Puedes recordarme que mi cumple es en mayo?")).toBeNull();
  });

  it("la costura con recordar: hecho con fecha declarada y sin evento → decide memoria (null)", () => {
    // El ejemplo del carrusel (0.1.34, fijado en el aparato): el hecho
    // se guarda limpio y el aviso nace de la rama de hechos.
    expect(extractReminderAction("Recuérdame que el cumpleaños de mi mamá es el 15 de marzo")).toBeNull();
  });

  it("la costura con recordar: el mismo marco CON evento en primera persona sí crea aquí", () => {
    // Fecha fija: con el reloj real, la semana siguiente a un 15 de marzo
    // esa fecha ya pasó y se pregunta (IN-4, auditoría 2026-12-23).
    const r = extractReminderAction("Recuérdame que tengo la cita el 15 de marzo", new Date(2026, 0, 10, 10, 0));
    expect(r).not.toBeNull();
    expect(r!.text).toBe("tengo la cita");
    const d = new Date(r!.dueAt!);
    expect(d.getMonth()).toBe(2);
    expect(d.getDate()).toBe(15);
  });

  it("controles: las formas que ya entraban no se mueven", () => {
    expect(extractReminderAction("Puedes recordarme comprar leche mañana")).not.toBeNull();
    expect(extractReminderAction("Recuérdame mañana que compre leche")).not.toBeNull();
    expect(extractReminderAction("¿Me recuerdas mañana que llame al médico?")).not.toBeNull();
    expect(extractReminderAction("Avísame en 20 minutos que saque la ropa")).not.toBeNull();
    expect(extractReminderAction("Can you remind me to buy milk tomorrow?")).not.toBeNull();
    expect(extractReminderAction("Me lembra de comprar leite amanhã")).not.toBeNull();
  });
});

// B13 (barrido «revisa todo», clase 1 · MEDIA): las palabras-número
// pt no estaban en el tiempo relativo de recordatorios — «me lembra
// em duas horas…» creaba el recordatorio SIN hora (dueAt: null, un
// recordatorio que no suena), mientras su gemela del temporizador
// (TIMER_NUMBER_WORDS) sí trae pt y la misma frase sonaba 2 h.
// Sondas AR03 (el hueco) y AR04/AR05 (los suelos).
describe("B13 — palabras-número pt en el tiempo relativo de recordatorios", () => {
  // extractReminderCore usa su propio «ahora» (el now inyectado en
  // extractReminderAction solo gobierna la lógica de repetición):
  // la medida es la distancia al momento de la llamada, con ventana.
  const diffMs = (text: string): number => {
    const before = Date.now();
    const r = extractReminderAction(text);
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    return new Date(r!.dueAt!).getTime() - before;
  };
  const near = (text: string, ms: number) => {
    const d = diffMs(text);
    expect(d).toBeGreaterThan(ms - 10_000);
    expect(d).toBeLessThan(ms + 120_000);
  };

  it("«em duas horas» crea el recordatorio con su hora (AR03)", () => {
    near("me lembra em duas horas de regar as plantas", 2 * 3_600_000);
    const r = extractReminderAction("me lembra em duas horas de regar as plantas");
    expect(r!.text.toLowerCase()).not.toContain("duas horas");
  });

  it("otras palabras pt: «em três dias», «em meia hora», «em vinte minutos»", () => {
    near("me lembra em três dias de ligar para o banco", 3 * 24 * 3_600_000);
    near("me lembra em meia hora de sair", 30 * 60_000);
    near("me lembra em vinte minutos de sair", 20 * 60_000);
  });

  it("suelo: el dígito pt (AR04), la letra es/en y el temporizador pt (AR05) no se mueven", () => {
    near("me lembra em 2 horas de regar as plantas", 2 * 3_600_000);
    near("recuérdame en dos horas regar las plantas", 2 * 3_600_000);
    near("remind me in two hours to water the plants", 2 * 3_600_000);
    expect(extractTimerAction("coloca um temporizador de duas horas")).toEqual({
      label: null,
      durationMs: 7_200_000,
    });
  });
});

// Cobertura adoptada de B13 (medida por la adversaria de formas como
// cobertura nombrada, fuera de la familia declarada en|in|em): el
// prefijo pt «daqui a» creaba la acción con dueAt: null y el texto
// íntegro. La cadena lo adopta como pieza de la misma familia.
describe("B13 cobertura adoptada — el prefijo pt «daqui a» en el tiempo relativo", () => {
  const diffMs = (text: string): number => {
    const before = Date.now();
    const r = extractReminderAction(text);
    expect(r).not.toBeNull();
    expect(r!.dueAt).not.toBeNull();
    return new Date(r!.dueAt!).getTime() - before;
  };
  const near = (text: string, ms: number) => {
    const d = diffMs(text);
    expect(d).toBeGreaterThan(ms - 10_000);
    expect(d).toBeLessThan(ms + 120_000);
  };

  it("«daqui a duas horas» crea el recordatorio con su hora y el texto limpio", () => {
    near("me lembra daqui a duas horas de ligar para o banco", 2 * 3_600_000);
    const r = extractReminderAction("me lembra daqui a duas horas de ligar para o banco");
    expect(r!.text.toLowerCase()).not.toContain("daqui");
    expect(r!.text.toLowerCase()).not.toContain("duas horas");
    expect(r!.text.toLowerCase()).toContain("ligar para o banco");
  });

  it("el prefijo en dígito y en otras unidades: «daqui a 2 horas», «daqui a três dias»", () => {
    near("me lembra daqui a 2 horas de ligar para o banco", 2 * 3_600_000);
    near("me lembra daqui a três dias de ligar para o banco", 3 * 24 * 3_600_000);
  });

  it("suelo: la familia de B13 no se mueve y «daqui a pouco» no inventa hora", () => {
    near("me lembra em duas horas de regar as plantas", 2 * 3_600_000);
    const r = extractReminderAction("me lembra daqui a pouco de sair");
    if (r) expect(r.dueAt).toBeNull();
  });
});

// B14 (barrido «revisa todo», clase 1 · MEDIA-BAJA): la gramática de
// hora de recordatorios solo aceptaba «a las|at|às» — la 1, la única
// hora singular y la más dictada con este marco, no parseaba:
// «a la 1 de la tarde» y «à 1 da tarde» daban dueAt: null. Sondas
// AR07/AR10; suelo AR08/AR09/AR11 (plural es/pt y «at 1 pm»).
describe("B14 — hora singular «a la 1» / «à 1» en recordatorios", () => {
  const NOW = new Date("2026-11-02T10:00:00");

  it("es: «a la 1 de la tarde» parsea a las 13:00 (AR07)", () => {
    const iso = parseReminderDateTime("recuérdame a la 1 de la tarde de llamar a Ana", NOW);
    expect(iso).not.toBeNull();
    const d = new Date(iso!);
    expect(d.getHours()).toBe(13);
    expect(d.getDate()).toBe(NOW.getDate());
  });

  it("pt: «à 1 da tarde» parsea a las 13:00 (AR10)", () => {
    const iso = parseReminderDateTime("me lembra à 1 da tarde de ligar para a Ana", NOW);
    expect(iso).not.toBeNull();
    const d = new Date(iso!);
    expect(d.getHours()).toBe(13);
    expect(d.getDate()).toBe(NOW.getDate());
  });

  it("la hora singular no queda en el texto del recordatorio", () => {
    const r = extractReminderAction("recuérdame a la 1 de la tarde de llamar a Ana", NOW);
    expect(r).not.toBeNull();
    expect(r!.text.toLowerCase()).not.toContain("a la 1");
  });

  it("suelo: el plural es/pt y «at 1 pm» no se mueven (AR08/AR09/AR11)", () => {
    const es = new Date(parseReminderDateTime("recuérdame a las 10 de llamar a Ana", NOW)!);
    expect(es.getHours()).toBe(10);
    const pt = new Date(parseReminderDateTime("me lembra às 10 de ligar para a Ana", NOW)!);
    expect(pt.getHours()).toBe(10);
    const en = new Date(parseReminderDateTime("remind me at 1 pm to call Ana", NOW)!);
    expect(en.getHours()).toBe(13);
  });
});

// B17 (barrido «revisa todo», clase 1 · MEDIA-BAJA): «setiembre»
// tampoco estaba en la gramática de parseReminderDateTime — «el 15
// de setiembre a las 9» daba MAÑANA a las 9 (IN20): fecha equivocada
// en silencio. Con la palabra, la fecha nombrada manda y rueda a su
// próxima ocurrencia como su gemela «septiembre».
describe("B17 — «setiembre» en parseReminderDateTime", () => {
  const NOW = new Date("2026-11-02T10:00:00");

  it("«el 15 de setiembre a las 9» es el 15 de septiembre a las 9, no mañana (IN20)", () => {
    const iso = parseReminderDateTime("recuérdame el 15 de setiembre a las 9 de llamar a Ana", NOW);
    expect(iso).not.toBeNull();
    const d = new Date(iso!);
    expect(d.getMonth()).toBe(8);
    expect(d.getDate()).toBe(15);
    expect(d.getHours()).toBe(9);
  });

  it("suelo: «septiembre» da la misma forma", () => {
    const d = new Date(parseReminderDateTime("recuérdame el 15 de septiembre a las 9 de llamar a Ana", NOW)!);
    expect(d.getMonth()).toBe(8);
    expect(d.getDate()).toBe(15);
    expect(d.getHours()).toBe(9);
  });
});
