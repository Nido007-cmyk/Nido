/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * notifications.ts — NIDO: rutinas proactivas 100% locales.
 *
 * Notificaciones programadas en el dispositivo (AlarmManager del sistema
 * vía el módulo propio nido-notify; hasta la 0.1.95, expo-notifications,
 * que traía Firebase y Google Play). Ningún servidor interviene: el
 * teléfono decide y dispara solo.
 *
 * - Recordatorios: al crear uno con fecha se programa un aviso real.
 * - Resumen diario: se (re)programa cada vez que se abre la app, con el
 *   contenido del día (eventos + recordatorios vencidos).
 */

import * as Notifications from "nido-notify";
import { withPermissionRequest } from "../p2p/permissionGuard";

const REMINDER_PREFIX = "nido-reminder-";
/** El aviso que vuelve tras tocar «Posponer» (lo programa nido-notify, sin abrir la app). */
const SNOOZE_PREFIX = "nido-snooze-";
const BRIEFING_IDENTIFIER = "nido-daily-briefing";
/** Tope para programar un aviso (ms): nunca bloquear la respuesta del chat. */
export const SCHEDULE_TIMEOUT_MS = 5_000;

/** Resuelve con `fallback` si `p` no termina a tiempo; nunca rechaza. */
export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([p.catch(() => fallback), deadline]).finally(() => clearTimeout(timer));
}

/**
 * Notification copy in the user's language. Resolved lazily — never a
 * top-level import — because the i18n/settings chain pulls native modules
 * that unit tests cannot load. If resolution fails, English (the app
 * default) is used.
 */
interface NotifyStrings {
  reminderChannel: string;
  briefingChannel: string;
  reminderTitle: string;
  briefingTitle: string;
  messagesChannel: string;
  messageTitle: string;
  messageBody: string;
}

const EN_STRINGS: NotifyStrings = {
  reminderChannel: "NIDO Reminders",
  briefingChannel: "NIDO Daily Briefing",
  reminderTitle: "NIDO · Reminder",
  briefingTitle: "NIDO · Your day",
  messagesChannel: "NIDO messages",
  messageTitle: "NIDO",
  messageBody: "New NIDO message",
};

function notifyStrings(): NotifyStrings {
  try {
    const i18n = require("../i18n").default as { t(k: string): string };
    return {
      reminderChannel: i18n.t("notifications.reminderChannel"),
      briefingChannel: i18n.t("notifications.briefingChannel"),
      reminderTitle: i18n.t("notifications.reminderTitle"),
      briefingTitle: i18n.t("notifications.briefingTitle"),
      messagesChannel: i18n.t("notifications.messagesChannel"),
      messageTitle: i18n.t("notifications.messageTitle"),
      messageBody: i18n.t("notifications.messageBody"),
    };
  } catch {
    return EN_STRINGS;
  }
}

/** Título localizado de las notificaciones de recordatorio (para las
 * rutas que disparan notifyNow fuera del programador, p. ej. el aviso de
 * vencidos al arrancar: antes llevaba «NIDO · Recordatorio» fijo en
 * español en cualquier idioma — auditoría 2026-10-12). */
export function reminderNotificationTitle(): string {
  return notifyStrings().reminderTitle;
}

/** El idioma en el que habla NIDO, que puede no ser el del teléfono. */
function appLanguage(): string {
  try {
    return (require("../i18n").default as { language: string }).language.slice(0, 2);
  } catch {
    return "en";
  }
}

/**
 * Los canales y los botones de los avisos, en el idioma de NIDO. Va antes de
 * pedir el permiso: a quien lo daba más tarde, desde Ajustes, los recordatorios
 * le llegaban por el canal de respaldo, que se llama «Miscellaneous» (tablet
 * emulada, 2026-12-22).
 */
async function prepareChannels(): Promise<void> {
  await Notifications.setLanguageAsync(appLanguage());
  await Notifications.setNotificationChannelAsync("nido-reminders", {
    name: notifyStrings().reminderChannel,
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    sound: "default",
    // M-1: el contenido (textos de recordatorios) no debe leerse en la
    // pantalla de bloqueo sin pasar la puerta biométrica de NIDO.
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.SECRET,
  });
  await Notifications.setNotificationChannelAsync("nido-briefing", {
    name: notifyStrings().briefingChannel,
    importance: Notifications.AndroidImportance.DEFAULT,
    // M-1: el resumen diario incluye eventos del calendario y datos de
    // memoria; oculto en la pantalla de bloqueo por defecto.
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.SECRET,
  });
  // 0.1.47: mensajes de otro NIDO. El aviso no lleva remitente ni texto,
  // y además se oculta en la pantalla de bloqueo.
  await Notifications.setNotificationChannelAsync("nido-messages", {
    name: notifyStrings().messagesChannel,
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.SECRET,
  });
}

/** Al cambiar el idioma de NIDO cambian con él los nombres de los canales y los botones. */
let followingLanguage = false;
function followAppLanguage(): void {
  if (followingLanguage) return;
  try {
    const i18n = require("../i18n").default as { on(event: "languageChanged", f: () => void): void };
    i18n.on("languageChanged", () => {
      prepareChannels().catch(() => {}); // silencio-justificado: el próximo arranque los vuelve a preparar.
    });
    followingLanguage = true;
  } catch {
    // Las pruebas unitarias no cargan la cadena de idiomas.
  }
}

/** Permisos + canales. Llamar una vez al arrancar la app. */
// FIX 2026-10-09 (N2): guard contra doble inicialización (Fast Refresh,
// re-init). Sin esto se apilan listeners duplicados.
let notificationsInitialized = false;
/** Solo para tests: resetea el guard de inicialización. */
export function __resetNotificationsForTests(): void {
  notificationsInitialized = false;
}
export async function initNotifications(): Promise<boolean> {
  if (notificationsInitialized) return true;
  try {
    // Con la app abierta, el aviso se muestra igual que cerrada (banner,
    // lista y sonido, sin número en el icono): lo que respondía el
    // setNotificationHandler de expo lo hace ya el lado nativo.
    await prepareChannels();
    followAppLanguage();
    const { status } = await withPermissionRequest(() => Notifications.requestPermissionsAsync());
    if (status !== "granted") return false;
    // FIX 2026-10-08: marcar el recordatorio como completado cuando su
    // notificación programada se entrega. Antes nada lo marcaba: al
    // reiniciar la app, getDueReminders() lo encontraba pendiente+vencido
    // y lo disparaba OTRA VEZ con notifyNow (duplicado reportado en
    // pruebas físicas). El listener solo corre si la app está viva al
    // entregarse; si no, el fallback de startup (getDueReminders) sigue
    // funcionando igual.
    Notifications.addNotificationReceivedListener(async (notification) => {
      try {
        const identifier = notification.request.identifier ?? "";
        if (!identifier.startsWith(REMINDER_PREFIX)) return;
        const reminderId = identifier.slice(REMINDER_PREFIX.length);
        if (!reminderId) return;
        const { completeReminder } = await import("../agent/memory/memoryStore");
        await completeReminder(reminderId);
      } catch {
        // Best-effort: si falla, el fallback de startup lo avisará.
      }
    });
    notificationsInitialized = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * 0.1.96: true una sola vez, la primera vez que arranca la versión con el
 * módulo propio después de una con expo-notifications. Las alarmas que
 * dejó expo apuntan a un receptor que ya no existe, así que lo pendiente
 * hay que programarlo de nuevo (lo hace el arranque). El almacén viejo,
 * que guardaba el texto de los avisos, se borra en el mismo paso.
 */
export async function consumeEngineMigration(): Promise<boolean> {
  try {
    return await Notifications.consumeLegacyStoreAsync();
  } catch {
    return false;
  }
}

/**
 * Lote 0.1.132 (auditoría n.º 2, E-1): los recordatorios que el
 * sistema YA mostró mientras el proceso estaba muerto. El
 * motor nativo deja constancia de cada entrega y esta lectura
 * la consume: devuelve los ids de recordatorio entregados
 * (sin el prefijo) para que el arranque los complete sin
 * volver a avisarlos (el listener de entregas solo corre con
 * la app viva, y el fallback de arranque los re-avisaba:
 * dos avisos del mismo hecho). Sin módulo o sin constancia,
 * conjunto vacío: el arranque avisa como siempre.
 */
export async function consumeDeliveredReminderIds(): Promise<Set<string>> {
  try {
    const ids = await Notifications.consumeDeliveredIdentifiersAsync();
    const out = new Set<string>();
    for (const id of ids) {
      if (id.startsWith(REMINDER_PREFIX)) out.add(id.slice(REMINDER_PREFIX.length));
    }
    return out;
  } catch {
    return new Set<string>();
  }
}

/** Programa el aviso de un recordatorio. Devuelve false si no se pudo. */
// 2026-10-10: variable eliminada junto con el Alert (ver abajo).
export async function scheduleReminderNotification(
  reminderId: string,
  text: string,
  at: Date,
  repeat?: "day" | "week" | "month" | "year" | null,
  /** `restoring`: no lo acaba de pedir la persona (arranque, respaldo): se programa sin ofrecer nada. */
  { restoring = false }: { restoring?: boolean } = {}
): Promise<boolean> {
  // S11: una fecha inválida no se rechaza sola en ninguna comparación
  // (NaN < x es falso): sin esta puerta, el aviso se «programaba» con
  // un disparador imposible y el anterior quedaba cancelado.
  if (!Number.isFinite(at.getTime())) {
    return false;
  }
  // FIX 2026-10-09 (N4): rechazar fechas pasadas. Un trigger DATE en el
  // pasado tiene comportamiento indefinido según el backend. Un aviso que
  // se repite no tiene «pasado»: solo importan su hora y su día.
  if (!repeat && at.getTime() < Date.now() - 60_000) {
    return false;
  }
  try {
    // CRASH-2026-10-10: eliminada también la consulta a `exact-alarm`. Ese
    // módulo nativo no se compila en el APK (no tiene build.gradle), así que
    // la llamada solo fallaba en silencio; el resultado no se usaba.
    // nido-notify decide solo entre alarma exacta e inexacta, como expo.
    // CRASH-2026-10-10: el aviso se programa con tope de tiempo. Si el lado
    // nativo nunca responde, la confirmación del recordatorio no se queda
    // colgada: el recordatorio ya está guardado y se avisa al abrir la app.
    // Auditoría 2026-12-15 (MF3): el disparador se valida ANTES de
    // cancelar el aviso anterior. Si no vale, el anterior sigue en pie.
    const trigger = reminderTrigger(at, repeat);
    Notifications.toNativeTrigger(trigger);
    const scheduled = (async () => {
      await cancelReminderAlarm(reminderId);
      await Notifications.scheduleNotificationAsync({
        identifier: REMINDER_PREFIX + reminderId,
        content: {
          title: notifyStrings().reminderTitle,
          body: text,
          sound: "default",
        },
        trigger,
      });
      return true;
    })();
    const ok = await withTimeout(scheduled, SCHEDULE_TIMEOUT_MS, false);
    if (ok && !restoring) void offerOnTime();
    return ok;
  } catch {
    return false;
  }
}

/** Ofrece una vez que suene a su hora. El recordatorio ya está puesto: un fallo aquí no lo toca. */
async function offerOnTime(): Promise<void> {
  try {
    const { offerExactAlarms } = await import("./exactAlarms");
    await offerExactAlarms();
  } catch (e) {
    console.warn(`[notify] no se pudieron ofrecer las alarmas exactas: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/**
 * 0.1.32: disparador del aviso. Una vez → DATE; cada día → DAILY a esa
 * hora; cada semana → WEEKLY ese día (1 = domingo … 7 = sábado). Los
 * repetidos los dispara el sistema aunque la app no se abra.
 */
export function reminderTrigger(at: Date, repeat?: "day" | "week" | "month" | "year" | null): Notifications.NotificationTriggerInput {
  if (repeat === "day") {
    return {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: at.getHours(),
      minute: at.getMinutes(),
      channelId: "nido-reminders",
    };
  }
  if (repeat === "month") {
    return {
      type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
      day: at.getDate(),
      hour: at.getHours(),
      minute: at.getMinutes(),
      channelId: "nido-reminders",
    };
  }
  if (repeat === "year") {
    // Mes base 0 (como Date).
    return {
      type: Notifications.SchedulableTriggerInputTypes.YEARLY,
      month: at.getMonth(),
      day: at.getDate(),
      hour: at.getHours(),
      minute: at.getMinutes(),
      channelId: "nido-reminders",
    };
  }
  if (repeat === "week") {
    return {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: at.getDay() + 1,
      hour: at.getHours(),
      minute: at.getMinutes(),
      channelId: "nido-reminders",
    };
  }
  return {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date: at,
    channelId: "nido-reminders",
  };
}

/**
 * S7: cancela TODOS los avisos de recordatorio programados. Lo usa
 * la restauración de un respaldo: los avisos que suenan son los de
 * la base que se acaba de sustituir, con sus textos y sus horas;
 * los de la base restaurada los vuelve a programar el arranque.
 * De mejor esfuerzo: sin módulo o sin permiso, no hay nada que
 * cancelar que se pueda alcanzar.
 */
export async function cancelAllReminderNotifications(): Promise<void> {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of all) {
      if (n.identifier.startsWith(REMINDER_PREFIX) || n.identifier.startsWith(SNOOZE_PREFIX)) {
        try {
          await Notifications.cancelScheduledNotificationAsync(n.identifier);
        } catch {
          // Uno que no se deja cancelar no frena a los demás.
        }
      }
    }
  } catch {
    // Sin módulo de avisos: nada programado que cancelar.
  }
}

/**
 * Quita el aviso programado de un recordatorio que la persona borra o cambia,
 * y también el pospuesto si lo hay.
 */
export async function cancelReminderNotification(reminderId: string): Promise<void> {
  await cancelReminderAlarm(reminderId);
  await cancelQuietly(SNOOZE_PREFIX + reminderId);
}

/**
 * Solo la alarma del propio recordatorio (al arrancar o al volver a
 * programarlo): si la persona tocó «Posponer», ese aviso sigue en pie.
 */
export async function cancelReminderAlarm(reminderId: string): Promise<void> {
  await cancelQuietly(REMINDER_PREFIX + reminderId);
}

async function cancelQuietly(identifier: string): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  } catch {
    // No estaba programado: nada que hacer.
  }
}

/** Aviso inmediato (p.ej. recordatorios ya vencidos al abrir la app). */
export async function notifyNow(title: string, body: string): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: "default" },
      // 0.1.29 (auditoría 2026-10-13): con `trigger: null` el aviso iba al
      // canal por defecto, que muestra el texto en la pantalla de bloqueo.
      // Por aquí salen los resultados de las tareas programadas (que desde
      // 0.1.24 pueden leer notas) y los recordatorios vencidos al arrancar.
      // El canal de recordatorios lo oculta (SECRET), como el resto.
      trigger: { channelId: "nido-reminders" },
    });
  } catch {
    // Sin permiso o sin módulo: silencioso.
  }
}

/** 0.1.60: quita el resumen diario programado (interruptor apagado). */
export async function cancelBriefingNotification(): Promise<void> {
  // El identificador sin número es el aviso DAILY de antes de MF4.
  const ids = [BRIEFING_IDENTIFIER];
  for (let k = 0; k < BRIEFING_DAYS_AHEAD; k++) ids.push(`${BRIEFING_IDENTIFIER}-${k}`);
  for (const id of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // Nada programado o sin permiso: no hay nada que quitar.
    }
  }
}

/** Cuántos resúmenes por delante se dejan programados (uno por día). */
export const BRIEFING_DAYS_AHEAD = 7;

/**
 * Auditoría 2026-12-15 (MF4): las próximas `count` horas de las 8:00,
 * empezando hoy si aún no son las 8:00 y mañana si ya pasaron.
 */
export function nextBriefingTimes(now: Date, count: number = BRIEFING_DAYS_AHEAD): Date[] {
  const first = new Date(now);
  first.setHours(8, 0, 0, 0);
  if (first.getTime() <= now.getTime()) first.setDate(first.getDate() + 1);
  const out: Date[] = [];
  for (let k = 0; k < count; k++) {
    const d = new Date(first);
    d.setDate(first.getDate() + k);
    d.setHours(8, 0, 0, 0);
    out.push(d);
  }
  return out;
}

/**
 * Auditoría 2026-12-15 (MF4): el resumen diario era UN aviso DAILY con
 * el texto calculado al abrir la app («Hoy es lunes…»), así que a las
 * 8:00 del día siguiente decía la fecha de ayer, y así cada día hasta
 * volver a abrir la app. Ahora cada día lleva su propio aviso de fecha
 * fija con su propio texto, y se dejan programados los próximos días
 * para que siga llegando aunque la app no se abra (lo que buscaba N3).
 */
export async function refreshBriefingNotifications(items: ReadonlyArray<{ at: Date; body: string }>): Promise<void> {
  await cancelBriefingNotification();
  for (let k = 0; k < items.length; k++) {
    const { at, body } = items[k];
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: `${BRIEFING_IDENTIFIER}-${k}`,
        content: {
          title: notifyStrings().briefingTitle,
          body: body.slice(0, 4000),
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: at,
          channelId: "nido-briefing",
        },
      });
    } catch {
      // Sin permiso: el resumen seguirá disponible dentro del chat. Un día
      // que falla no deja sin programar a los demás.
    }
  }
}

const TASK_PREFIX = "nido-task-";

/**
 * Aviso a la hora de una tarea programada. La tarea corre dentro de NIDO,
 * así que si la app está cerrada este aviso es lo que invita a abrirla.
 * El texto es genérico a propósito: no revela la instrucción en la pantalla.
 */
export async function scheduleTaskNotification(
  taskId: string,
  title: string,
  body: string,
  at: Date | null,
): Promise<boolean> {
  try {
    await Notifications.cancelScheduledNotificationAsync(TASK_PREFIX + taskId).catch(() => {});
    if (!at || at.getTime() < Date.now() - 60_000) return false;
    await Notifications.scheduleNotificationAsync({
      identifier: TASK_PREFIX + taskId,
      content: { title, body, sound: "default" },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId: "nido-reminders",
      },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * S7 (resto, auditoría 2026-12-23): cancela TODOS los avisos de tareas
 * programadas. Lo usa la restauración de un respaldo, como
 * cancelAllReminderNotifications: los que había eran los de la base
 * sustituida y sonaban una vez con el nombre de una tarea que ya no
 * existe. Los de la base restaurada los vuelve a programar el arranque
 * (resyncTasks). De mejor esfuerzo; nunca lanza.
 */
export async function cancelAllTaskNotifications(): Promise<void> {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of all) {
      if (!n.identifier.startsWith(TASK_PREFIX)) continue;
      try {
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
      } catch {
        // Uno que no se deja cancelar no frena a los demás.
      }
    }
  } catch {
    // Sin módulo de avisos: nada programado que cancelar.
  }
}

export async function cancelTaskNotification(taskId: string): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(TASK_PREFIX + taskId);
  } catch {
    // No estaba programado: nada que hacer.
  }
}

const MESSAGE_IDENTIFIER = "nido-p2p-message";

/**
 * 0.1.47: aviso de mensaje NIDO nuevo. Siempre el mismo identificador (un
 * solo aviso, no uno por mensaje) y sin datos: ni quién escribe ni qué.
 */
export async function notifyIncomingP2P(): Promise<void> {
  try {
    const s = notifyStrings();
    await Notifications.scheduleNotificationAsync({
      identifier: MESSAGE_IDENTIFIER,
      content: { title: s.messageTitle, body: s.messageBody, sound: "default" },
      trigger: { channelId: "nido-messages" },
    });
  } catch {
    // Sin permiso: el mensaje está igual en el chat NIDO.
  }
}

/** Al abrir el chat NIDO, el aviso ya no hace falta. */
export async function dismissIncomingP2P(): Promise<void> {
  try {
    await Notifications.dismissNotificationAsync(MESSAGE_IDENTIFIER);
  } catch {
    /* no estaba */
  }
}
