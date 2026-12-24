/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Recordatorios que se repiten (0.1.32). Puro, sin dependencias.
 *
 * Los ritmos de sistema, los que se pueden programar sin la app
 * abierta (disparadores DAILY y WEEKLY; desde la 0.1.96 los programa
 * el módulo propio nido-notify, antes expo-notifications): cada
 * día a una hora, o cada semana un día a una hora. Desde la 0.1.35,
 * «cada mes» y «cada año» también tienen soporte, por otra vía: se
 * guardan como repeticiones de calendario (isCalendarRepeat,
 * addCalendar) en su propia tabla, no como disparadores del sistema.
 * (Cabecera corregida por la auditoría completa 2026-10-31, F1 I-2:
 * el texto anterior seguía diciendo que mes y año no tenían
 * soporte.)
 */

export type ReminderRepeat = "day" | "week" | "month" | "year";

export function isReminderRepeat(v: unknown): v is ReminderRepeat {
  return v === "day" || v === "week" || v === "month" || v === "year";
}

/**
 * Lote 0.1.133 (auditoría de Claude a la 0.1.132, hallazgo
 * 3): la normalización de lo que el modelo emite en el
 * argumento `repeat`. La forma de la 0.1.132 (S-E1) solo
 * aceptaba los cuatro valores exactos y ante cualquier
 * otro devolvía error SIN guardar nada: medido por la
 * auditoría, «none», «null», «no» y «once» (el modelo
 * diciendo que NO se repite) y «daily», «weekly» y
 * «every day» (el mismo ritmo con su nombre natural)
 * perdían el recordatorio entero, que en la 0.1.131 se
 * guardaba sin repetición. Aquí se dirime lo que el
 * modelo quiso decir, en las tres lenguas de la casa:
 *
 * - los cuatro valores exactos y sus sinónimos naturales
 *   («daily», «every day», «cada semana», «todo mês»…)
 *   son la repetición que nombran;
 * - los valores que DICEN que no se repite («none»,
 *   «null», «no», «once», «nunca», «nenhuma»…) son un
 *   recordatorio único, como el modelo manda;
 * - cualquier otra cosa es «invalid»: quien llama decide
 *   qué hacer con ella (el handler guarda sin repetición
 *   y lo dice; el recordatorio no se pierde).
 *
 * La comparación pliega acentos y mayúsculas, como las
 * demás puertas de la casa: «cada día» y «cada dia» son
 * la misma entrada.
 */
export type NormalizedRepeat =
  | { kind: "repeat"; repeat: ReminderRepeat }
  | { kind: "none" }
  | { kind: "invalid" };

const REPEAT_SYNONYMS: Record<string, ReminderRepeat> = {
  daily: "day", "every day": "day", everyday: "day", "each day": "day",
  weekly: "week", "every week": "week", "each week": "week",
  monthly: "month", "every month": "month", "each month": "month",
  yearly: "year", annually: "year", "every year": "year", "each year": "year",
  diario: "day", diaria: "day", "cada dia": "day", "todos los dias": "day", "todo dia": "day", "todos os dias": "day",
  semanal: "week", "cada semana": "week", "todas las semanas": "week", "toda semana": "week", "todas as semanas": "week",
  mensual: "month", mensal: "month", "cada mes": "month", "todos los meses": "month", "todo mes": "month", "todos os meses": "month",
  anual: "year", "cada ano": "year", "todos los anos": "year", "todo ano": "year", "todos os anos": "year",
  // Barrido pre-versión 0.1.133 (clase 1): los adverbios de
  // es/pt («semanalmente», «diariamente», «mensalmente»…)
  // daban invalid mientras los de en («daily», «weekly»…)
  // normalizaban: la misma forma natural, un idioma sí y
  // dos no. Entran los cinco.
  diariamente: "day", semanalmente: "week", mensualmente: "month", mensalmente: "month", anualmente: "year",
};

const NO_REPEAT_VALUES = new Set([
  "none", "null", "no", "once", "never", "one time", "one-time", "single", "no repeat", "not repeating",
  "ninguna", "ninguno", "nunca", "una vez", "sin repeticion", "no se repite",
  "nenhuma", "nenhum", "nao", "uma vez", "sem repeticao", "nao se repete",
]);

export function normalizeReminderRepeat(raw: string): NormalizedRepeat {
  const v = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!v) return { kind: "none" };
  if (isReminderRepeat(v)) return { kind: "repeat", repeat: v };
  if (NO_REPEAT_VALUES.has(v)) return { kind: "none" };
  const syn = REPEAT_SYNONYMS[v];
  if (syn) return { kind: "repeat", repeat: syn };
  return { kind: "invalid" };
}

/** 0.1.35: «cada mes» / «cada año» (cumpleaños) se guardan en su propia tabla. */
export function isCalendarRepeat(v: unknown): v is "month" | "year" {
  return v === "month" || v === "year";
}

/**
 * Suma `n` pasos de calendario conservando el día; si el día no existe en
 * ese mes (31 en abril, 29-F en año no bisiesto) se salta a la siguiente
 * vez en que sí exista, como hace la alarma del sistema.
 */
function addCalendar(base: Date, repeat: "month" | "year", n: number, clock?: ReminderClock): Date {
  const d = new Date(base);
  const day = base.getDate();
  for (let k = n; k < n + 48; k++) {
    const t = new Date(base);
    t.setDate(1);
    if (repeat === "month") t.setMonth(base.getMonth() + k);
    else t.setFullYear(base.getFullYear() + k);
    const month = t.getMonth();
    t.setDate(day);
    if (clock) t.setHours(clock.hh, clock.mm, 0, 0);
    if (t.getMonth() === month) return t;
  }
  return d;
}

/**
 * Auditoría 2026-12-15 (MF7): la hora del reloj que pidió la persona. Se
 * guarda aparte porque la fecha guardada de un recordatorio que se repite
 * avanza con cada aviso, y la noche del cambio de hora 02:30 no existe:
 * esa vez cae a las 03:30, y sin la hora pedida todas las siguientes
 * seguían a las 03:30.
 */
export interface ReminderClock {
  hh: number;
  mm: number;
}

export function clockFromMinuteOfDay(v: unknown): ReminderClock | undefined {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 1439) return undefined;
  return { hh: Math.floor(v / 60), mm: v % 60 };
}

/**
 * S8: la fecha de un recordatorio repetido con la hora del reloj
 * PEDIDA puesta encima. `due_at` es un instante absoluto: tras un
 * cambio de zona horaria, leer su hora local da la hora de la zona
 * nueva, no la pedida, y el disparador reprogramado al arrancar se
 * movía con ella mientras la lista seguía enseñando la pedida. La
 * fecha (día, día de la semana, mes) no se toca: solo la hora y el
 * minuto salen de minute_of_day. Sin hora pedida válida, la fecha
 * vuelve tal cual.
 */
export function dateWithReminderClock(at: Date, minuteOfDay: unknown): Date {
  const clock = clockFromMinuteOfDay(minuteOfDay);
  if (!clock) return at;
  const out = new Date(at);
  out.setHours(clock.hh, clock.mm, 0, 0);
  return out;
}

/**
 * SN-5 (auditoría 2026-12-23): el día del calendario que pidió la persona
 * para un recordatorio que se repite, leído en la hora local de cuando lo
 * pidió (o lo movió). Lo guarda agent_reminder_day.
 */
export interface ReminderDay {
  /** 0 = domingo … 6 = sábado, como Date.getDay(). */
  weekday: number;
  /** 1 … 31, como Date.getDate(). */
  monthDay: number;
  /** 0 … 11, como Date.getMonth(). */
  month: number;
}

export function reminderDayOf(at: Date): ReminderDay {
  return { weekday: at.getDay(), monthDay: at.getDate(), month: at.getMonth() };
}

export function reminderDayFromRow(weekday: unknown, monthDay: unknown, month: unknown): ReminderDay | undefined {
  const ok = (v: unknown, lo: number, hi: number): v is number =>
    typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
  if (!ok(weekday, 0, 6) || !ok(monthDay, 1, 31) || !ok(month, 0, 11)) return undefined;
  return { weekday, monthDay, month };
}

/**
 * SN-5: como dateWithReminderClock, pero también con el DÍA pedido. Tras
 * un cambio de zona, el día local del instante guardado puede ser otro:
 * «cada lunes a las 00:30» creado en Madrid es domingo a las 18:30 en
 * Nueva York, y poner solo la hora daba el domingo a las 00:30. Aquí se
 * busca, a tres días como mucho del instante (ninguna diferencia de zona
 * pasa de dos), la fecha local con el día de la semana (semanal), el día
 * del mes (mensual) o el día y el mes (anual) pedidos, y se le pone la
 * hora pedida. Diario, de una vez o sin día guardado: lo de siempre.
 */
export function dateWithReminderSchedule(
  at: Date,
  repeat: ReminderRepeat | null | undefined,
  minuteOfDay: unknown,
  day: ReminderDay | undefined,
): Date {
  const base = dateWithReminderClock(at, minuteOfDay);
  if (!day || (repeat !== "week" && repeat !== "month" && repeat !== "year")) return base;
  const clock = clockFromMinuteOfDay(minuteOfDay);
  const hh = clock ? clock.hh : base.getHours();
  const mm = clock ? clock.mm : base.getMinutes();
  const ss = clock ? 0 : base.getSeconds();
  const ms = clock ? 0 : base.getMilliseconds();
  const matches = (d: Date) =>
    repeat === "week"
      ? d.getDay() === day.weekday
      : repeat === "month"
        ? d.getDate() === day.monthDay
        : d.getMonth() === day.month && d.getDate() === day.monthDay;
  for (const off of [0, -1, 1, -2, 2, -3, 3]) {
    const c = new Date(base);
    c.setDate(c.getDate() + off);
    c.setHours(hh, mm, ss, ms);
    if (matches(c)) return c;
  }
  return base;
}

/**
 * Próxima vez, ESTRICTAMENTE después de `after`, con la misma hora local
 * (y el mismo día de la semana si es semanal) que `base`.
 */
export function nextOccurrence(base: Date, repeat: ReminderRepeat, after: Date, clock?: ReminderClock): Date {
  if (isCalendarRepeat(repeat)) {
    // Por pasos de calendario desde la base: primero hacia atrás mientras
    // la anterior siga siendo futura, luego hacia delante.
    let k = 0;
    while (k > -600 && addCalendar(base, repeat, k - 1, clock).getTime() > after.getTime()) k--;
    while (addCalendar(base, repeat, k, clock).getTime() <= after.getTime()) k++;
    return addCalendar(base, repeat, k, clock);
  }
  const next = new Date(base);
  const step = repeat === "day" ? 1 : 7;
  // 0.1.37 (auditoría): tras un cambio de hora la hora local se corría
  // (02:30 → 03:30) y se quedaba corrida. Cada paso vuelve a la hora pedida.
  // Auditoría 2026-12-15 (MF7): la pedida es la guardada aparte, si la hay.
  const hh = clock ? clock.hh : base.getHours();
  const mm = clock ? clock.mm : base.getMinutes();
  const ss = clock ? 0 : base.getSeconds();
  const ms = clock ? 0 : base.getMilliseconds();
  const stepBy = (d: Date, days: number) => {
    d.setDate(d.getDate() + days);
    d.setHours(hh, mm, ss, ms);
  };
  if (next.getTime() > after.getTime()) {
    // Ya es futura: retrocede mientras la anterior también lo sea (por si
    // la base quedó muy adelante) y devuelve la primera tras `after`.
    while (true) {
      const prev = new Date(next);
      stepBy(prev, -step);
      if (prev.getTime() <= after.getTime()) return next;
      next.setTime(prev.getTime());
    }
  }
  while (next.getTime() <= after.getTime()) stepBy(next, step);
  return next;
}
