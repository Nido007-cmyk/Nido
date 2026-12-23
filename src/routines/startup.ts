/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * startup.ts — NIDO: rutinas proactivas que corren al abrir la app.
 *
 * Todo local: notificaciones del sistema, memoria cifrada en el
 * dispositivo, calendario del teléfono. Ningún servidor interviene.
 */

import {
  getDueReminders,
  completeReminder,
  listReminders,
  backfillReminderDay,
  snapshot as memorySnapshot,
} from "../agent/memory/memoryStore";
import { dateWithReminderClock, dateWithReminderSchedule, reminderDayFromRow } from "../agent/memory/reminderRepeat";
import {
  initNotifications,
  notifyNow,
  refreshBriefingNotifications,
  nextBriefingTimes,
  cancelBriefingNotification,
  cancelReminderAlarm,
  scheduleReminderNotification,
  scheduleTaskNotification,
  reminderNotificationTitle,
  consumeEngineMigration,
  consumeDeliveredReminderIds,
} from "../notify/notifications";
import { upcomingEventsForBriefing } from "../agent/tools/handlers";
import { formatDay } from "../agent/loop/toolRouter";

/**
 * Construye el texto del resumen diario, en el idioma de la app (0.1.60).
 * Auditoría 2026-12-15 (MF4): `at` es el día y la hora en que sale el
 * aviso; la fecha y los eventos son los de ESE día, no los de hoy.
 */
export async function buildBriefingBody(at: Date): Promise<string> {
  const parts: string[] = [];
  const now = at;
  const { getLanguageId } = await import("../models/settings");
  const lang = await getLanguageId().catch(() => "es" as const);
  parts.push(briefingDateLine(now, lang));

  // TOOLS-AUDIT 2026-10-11: el resumen respeta el interruptor "Listar
  // eventos del calendario" de Acerca de (antes lo ignoraba) y nunca pide
  // el permiso al arrancar ni mete textos de permiso/error en el resumen.
  // Los ajustes se leen aquí mismo: App.tsx los carga en paralelo y esta
  // rutina podía ganar la carrera.
  try {
    const { getDisabledToolNames } = await import("../models/settings");
    // Si no se pueden leer los ajustes, no se toca el calendario (fail-closed).
    const disabled = await getDisabledToolNames().catch(() => null);
    if (disabled && !disabled.includes("list_calendar_events")) {
      const events = await upcomingEventsForBriefing(5, lang, now);
      if (events) parts.push(events);
    }
  } catch {
    // Sin calendario: el resumen sigue con lo demás.
  }

  try {
    const snap = await memorySnapshot();
    const factCount = snap.facts?.length ?? 0;
    if (factCount > 0) parts.push(briefingFactsLine(factCount, lang));
  } catch {
    // Sin memoria: no pasa nada.
  }

  return parts.join("\n");
}

/** 0.1.60: líneas del resumen en es/en/pt (antes solo en español). */
export function briefingDateLine(now: Date, lang: "es" | "en" | "pt"): string {
  const day = formatDay(now, lang);
  return lang === "en" ? `Today is ${day}.` : lang === "pt" ? `Hoje é ${day}.` : `Hoy es ${day}.`;
}

export function briefingFactsLine(n: number, lang: "es" | "en" | "pt"): string {
  if (lang === "en") return n === 1 ? "You have 1 fact saved in memory." : `You have ${n} facts saved in memory.`;
  if (lang === "pt") return n === 1 ? "Você tem 1 dado salvo na memória." : `Você tem ${n} dados salvos na memória.`;
  return n === 1 ? "Tienes 1 dato guardado en memoria." : `Tienes ${n} datos guardados en memoria.`;
}

/**
 * Corre una vez al arrancar:
 * 1. Inicializa notificaciones locales.
 * 2. Avisa los recordatorios vencidos (y los marca como cumplidos).
 * 3. (Re)programa el resumen diario de las 8:00 si la persona lo activó
 *    (0.1.60: opcional y apagado por defecto); si no, lo quita.
 */
export async function runStartupRoutines(): Promise<void> {
  // S14: antes de tocar ninguna base, el barrido de la restauración
  // interrumpida: si el proceso murió entre los dos renombrados de
  // una restauración, las bases quedaron de épocas distintas y este
  // arranque las devuelve a la pareja de antes en vez de arrancar
  // sobre la mezcla. Nunca bloquea el arranque: si no puede, la
  // comprobación de salud de la interfaz ofrece la vuelta atrás.
  try {
    const { resolveInterruptedRestore, sweepOrphanRestoreTemps } = await import("../security/backup");
    await resolveInterruptedRestore();
    // S14 (resto): los temporales nido-restore-* de una restauración
    // muerta (incluida la copia recifrada de «Restaurar con clave»).
    await sweepOrphanRestoreTemps();
  } catch {
    // El barrido nunca impide arrancar.
  }

  // S15 (V-13): el barrido de WAV de dictado también al arrancar.
  // Hasta ahora solo corría al empezar el próximo dictado: un
  // proceso muerto grabando dejaba el audio en claro en la caché
  // hasta entonces. Nunca bloquea el arranque.
  try {
    const { sweepDictationWavs } = await import("../voice/VoiceInput");
    await sweepDictationWavs({ skipWhileDictating: true });
  } catch {
    // La higiene nunca impide arrancar.
  }

  // S18: el borrado pendiente del portapapeles secreto se retoma
  // al arrancar: si el proceso murió antes del plazo, el secreto
  // copiado no se queda en el portapapeles para siempre. Nunca
  // bloquea el arranque.
  try {
    const { resumePendingSecretClearNow } = await import("../utils/secretClipboard");
    await resumePendingSecretClearNow();
  } catch {
    // La higiene nunca impide arrancar.
  }

  const notifyOk = await initNotifications();

  try {
    // Lote 0.1.132 (E-1): la constancia nativa de lo ya
    // entregado con el proceso muerto, consumida una vez.
    // Auditoría 2026-12-15 (MF15): primero los vencidos y DESPUÉS la
    // constancia. Al revés, si la memoria aún no estaba lista la
    // constancia quedaba consumida sin usarse y el siguiente arranque
    // volvía a avisar lo que el sistema ya había mostrado.
    const due = await getDueReminders();
    let deliveredIds: ReadonlySet<string> = new Set<string>();
    try {
      deliveredIds = await consumeDeliveredReminderIds();
    } catch {
      deliveredIds = new Set<string>();
    }
    for (const r of due) {
      // 0.1.32: un recordatorio que se repite lo avisa el sistema con su
      // disparador diario/semanal aunque la app esté cerrada; aquí solo se
      // avanza su fecha. Ni se repite el aviso ni se cancela (cancelarlo
      // apagaría todas las veces siguientes).
      if (r.repeat) {
        await completeReminder(r.id);
        continue;
      }
      // Lote 0.1.132 (E-5): sin permiso de notificaciones no se
      // completa: completarlo aquí lo cerraba sin haberse
      // mostrado en ninguna superficie (ni aviso, ni lista de
      // pendientes, porque ya no lo era). Queda pendiente y
      // visible en «qué recordatorios tengo» y en el gestor,
      // hasta que haya permiso o la persona lo toque.
      if (!notifyOk) continue;
      // Lote 0.1.132 (E-1): si el sistema ya lo mostró, se
      // completa sin re-avisar; notifyNow queda solo para lo
      // vencido nunca entregado.
      if (!deliveredIds.has(r.id)) {
        await notifyNow(reminderNotificationTitle(), r.text);
      }
      // Solo su alarma: un «Posponer» que la persona acaba de tocar sigue en pie.
      await cancelReminderAlarm(r.id);
      await completeReminder(r.id);
    }
  } catch {
    // La memoria aún no está lista: se reintentará en el próximo arranque.
  }

  // 0.1.32: los repetidos se vuelven a programar al arrancar (mismo
  // identificador, así que no se duplican). Cubre un aviso que no se pudo
  // programar al crearlo y una copia de seguridad recién restaurada.
  // S7: los de una sola vez con fecha futura también se reprograman:
  // hasta ahora solo entraban si la migración de motor de la 0.1.96
  // estaba pendiente, así que un aviso de una vez que no se pudo
  // programar al crearlo (o que llega con un respaldo restaurado, cuyas
  // alarmas se cancelan al restaurar) no volvía nunca. Los ya vencidos
  // no entran aquí: los trata el bloque de vencidos de arriba.
  if (notifyOk) {
    try {
      const pending = await listReminders(200);
      const nowMs = Date.now();
      for (const r of pending) {
        if (!r.due_at) continue;
        if (r.repeat) {
          // S8: el disparador se construye con la hora del reloj
          // pedida (minute_of_day), no con la hora local que el
          // instante due_at tenga en la zona actual: tras un cambio
          // de zona, el aviso se quedaba en otra hora del reloj
          // mientras la lista seguía enseñando la pedida.
          // SN-5: y con el DÍA pedido (de la semana, del mes), no con el
          // día local que el instante tenga en la zona actual: el lunes
          // 00:30 de Madrid ya no pasa a domingo en Nueva York. Los de
          // antes de esta versión, sin día guardado, lo reciben ahora con
          // la lectura local de hoy (la de siempre).
          const day = reminderDayFromRow(r.req_weekday, r.req_month_day, r.req_month);
          if (!day && r.repeat !== "day") {
            try {
              await backfillReminderDay(r.id, dateWithReminderClock(new Date(r.due_at), r.minute_of_day));
            } catch (e) {
              // Sin día guardado se programa como hasta ahora; se reintenta en el próximo arranque.
              console.warn(`[startup] no se pudo guardar el día pedido de un recordatorio: ${e instanceof Error ? e.message : String(e)}`);
            }
          }
          await scheduleReminderNotification(
            r.id,
            r.text,
            dateWithReminderSchedule(new Date(r.due_at), r.repeat, r.minute_of_day, day),
            r.repeat,
            { restoring: true }
          );
        } else if (new Date(r.due_at).getTime() > nowMs) {
          await scheduleReminderNotification(r.id, r.text, new Date(r.due_at), null, { restoring: true });
        }
      }
    } catch {
      // Sin memoria o sin permiso: siguen guardados y se reintenta al abrir.
    }
  }

  // Y los avisos de las tareas programadas, también en cada arranque (0.1.157):
  // hasta la 0.1.156 solo se rehacían al estrenar el módulo propio de avisos, y
  // los que el teléfono no llegó a guardar no volvían nunca.
  if (notifyOk) {
    // 0.1.96: borra el almacén que dejó expo-notifications, si queda.
    await consumeEngineMigration();
    try {
      const { listTasks } = await import("../agent/scheduled/taskStore");
      const strings = taskNotifyStrings();
      await resyncTasks({
        tasks: await listTasks(),
        now: Date.now(),
        scheduleTask: (t) =>
          scheduleTaskNotification(t.id, strings.dueTitle(t.name), strings.dueBody, new Date(t.nextRunAt as number)),
      });
    } catch {
      // Sin memoria todavía: las tareas siguen guardadas y se reintenta al abrir.
    }
  }

  try {
    if (notifyOk) await applyDailySummarySetting();
  } catch {
    // El resumen seguirá disponible dentro del chat.
  }
}

/** Textos del aviso de una tarea: los mismos que usa la pantalla de tareas. */
function taskNotifyStrings(): { dueTitle(name: string): string; dueBody: string } {
  try {
    const i18n = require("../i18n").default as { t(k: string, o?: Record<string, string>): string };
    return {
      dueTitle: (name) => i18n.t("scheduledTasks.notifyDue", { name }),
      dueBody: i18n.t("scheduledTasks.notifyDueBody"),
    };
  } catch {
    return { dueTitle: (name) => `NIDO · ${name}`, dueBody: "A scheduled task is ready. Open NIDO to run it." };
  }
}

/** Parte pura (para los tests): vuelve a programar los avisos de las tareas activas que aún no han llegado. */
export async function resyncTasks(deps: {
  tasks: ReadonlyArray<{ id: string; name: string; enabled: boolean; nextRunAt: number | null }>;
  now: number;
  scheduleTask: (t: { id: string; name: string; nextRunAt: number | null }) => Promise<unknown>;
}): Promise<number> {
  let scheduled = 0;
  for (const t of deps.tasks) {
    if (!t.enabled || !t.nextRunAt || t.nextRunAt <= deps.now) continue;
    await deps.scheduleTask(t).catch(() => {}); // silencio-justificado: una que no se deja programar no frena a las demás
    scheduled += 1;
  }
  return scheduled;
}

/**
 * 0.1.60: programa o quita el resumen diario según el interruptor de
 * Ajustes. Lo llaman el arranque y el propio interruptor. Sin poder leer
 * los ajustes no se programa nada (fail-closed): nunca se avisa sin que la
 * persona lo haya pedido.
 */
export async function applyDailySummarySetting(): Promise<void> {
  const { getDailySummaryEnabled } = await import("../models/settings");
  const enabled = await getDailySummaryEnabled().catch(() => false);
  await decideDailySummary(enabled, {
    schedule: async () => {
      const items: Array<{ at: Date; body: string }> = [];
      for (const at of nextBriefingTimes(new Date())) items.push({ at, body: await buildBriefingBody(at) });
      await refreshBriefingNotifications(items);
    },
    cancel: cancelBriefingNotification,
  });
}

/** Parte pura, para los tests: encendido → programa; apagado → quita. */
export async function decideDailySummary(
  enabled: boolean,
  deps: { schedule: () => Promise<void>; cancel: () => Promise<void> },
): Promise<"scheduled" | "cancelled"> {
  if (enabled) {
    await deps.schedule();
    return "scheduled";
  }
  await deps.cancel();
  return "cancelled";
}
