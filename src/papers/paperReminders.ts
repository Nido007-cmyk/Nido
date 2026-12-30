/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * paperReminders.ts: de una fecha del papel a los avisos que se pueden poner.
 *
 * Solo ofrece avisos que todavía llegan a tiempo, y nunca pone uno sin que la
 * persona toque cuál quiere. Puro.
 */
import { formatDay, onDay } from "../agent/loop/toolRouter";
import { formatClock, type DisplayLang } from "../utils/safeFormat";
import { addDays, type CalendarDay, type PaperDate } from "./readPaper";

export type ReminderChoiceId = "sameDay" | "hoursBefore" | "dayBefore" | "weekBefore";

export interface ReminderChoice {
  id: ReminderChoiceId;
  at: Date;
}

const MORNING = 9 * 60;
/** Para una cita con hora: dos horas antes da tiempo a salir. */
const LEAD_MINUTES = 120;

const at = (c: CalendarDay, minutes: number): Date => new Date(c.y, c.m - 1, c.d, Math.floor(minutes / 60), minutes % 60, 0, 0);

/** Los avisos posibles para ese día, del más temprano al más tardío. */
export function reminderChoices(date: PaperDate, day: CalendarDay, now: Date): ReminderChoice[] {
  const all: ReminderChoice[] = [
    { id: "weekBefore", at: at(addDays(day, -7), MORNING) },
    { id: "dayBefore", at: at(addDays(day, -1), MORNING) },
    date.role === "appointment" && date.minutes !== null && date.minutes >= LEAD_MINUTES
      ? { id: "hoursBefore", at: at(day, date.minutes - LEAD_MINUTES) }
      : { id: "sameDay", at: at(day, date.minutes !== null && date.minutes < MORNING ? Math.max(0, date.minutes - 60) : MORNING) },
  ];
  return all.filter((c) => c.at.getTime() > now.getTime() + 60_000);
}

/** «viernes, 15 de enero de 2027». El año siempre: en un papel importa. */
export function dayLabel(c: CalendarDay, lang: DisplayLang): string {
  const text = formatDay(new Date(c.y, c.m - 1, c.d), lang);
  return lang === "en" ? `${text}, ${c.y}` : `${text} de ${c.y}`;
}

/** Con su artículo: «el viernes, 15 de…», «on Friday…», «na sexta-feira…», «no domingo…». */
export function onDayLabel(c: CalendarDay, lang: DisplayLang): string {
  const text = onDay(new Date(c.y, c.m - 1, c.d), lang);
  return lang === "en" ? `${text}, ${c.y}` : `${text} de ${c.y}`;
}

/** La hora del papel, como la escribe el reloj del teléfono. */
export function timeLabel(minutes: number, lang: DisplayLang): string {
  return formatClock(new Date(2027, 0, 1, Math.floor(minutes / 60), minutes % 60), lang);
}
