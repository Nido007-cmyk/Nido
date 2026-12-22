/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Que los recordatorios suenen a su hora (0.1.157).
 *
 * Desde Android 14 las alarmas exactas vienen apagadas: sin ellas el sistema puede
 * entregar un aviso hasta una hora después de lo pedido. La tarjeta que lo contaba
 * estaba dentro de Ajustes, donde nadie mira al crear un recordatorio. Se ofrece una
 * sola vez, al programar el primero; quien diga que no lo tiene siempre en Ajustes.
 * Al permitirlas, NidoNotifyReceiver vuelve a poner a su hora lo ya programado.
 */
import { canScheduleExactAlarms, openExactAlarmSettings } from "exact-alarm";
import { showSecureAlert } from "nido-secure-dialog";
import i18n from "../i18n";
import { getExactAlarmsOffered, setExactAlarmsOffered } from "../models/settings";
import { openAndExpectReturn } from "../utils/systemDialogs";

export async function offerExactAlarms(): Promise<void> {
  // null: no se sabe (sin la parte nativa). Solo se pregunta si Android dice que no.
  if ((await canScheduleExactAlarms()) !== false) return;
  if (await getExactAlarmsOffered()) return;
  await setExactAlarmsOffered(true);
  const allow = await showSecureAlert({
    title: i18n.t("exactAlarm.offerTitle"),
    message: i18n.t("exactAlarm.offerBody"),
    cancelLabel: i18n.t("exactAlarm.offerLater"),
    confirmLabel: i18n.t("exactAlarm.offerAllow"),
  });
  if (allow) await openAndExpectReturn(() => openExactAlarmSettings());
}
