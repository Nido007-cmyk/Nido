/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidonotify

import java.util.Calendar

/**
 * Cuándo toca el próximo aviso. Kotlin puro, sin Android: se compila en la
 * JVM y se prueba en la CI (scripts/check-notify-triggers.mjs).
 *
 * Es la misma cuenta que hacía expo-notifications 57.0.24
 * (notifications/triggers/NotificationTriggers.kt, nextTriggerDate), línea
 * a línea, para que los avisos de NIDO caigan a la misma hora que antes de
 * cambiar de motor:
 *  - el calendario es Calendar.getInstance() del teléfono (zona y semana
 *    del sistema), con su modo indulgente;
 *  - segundos y milisegundos a cero;
 *  - si la hora calculada ya pasó, se suma un día, una semana
 *    (DAY_OF_WEEK_IN_MONTH), un mes o un año;
 *  - un aviso de fecha fija que ya pasó no se programa (null).
 *
 * weekday sigue a Calendar: 1 = domingo … 7 = sábado. month empieza en 0.
 */
data class TriggerSpec(
  val type: String,
  val timestamp: Long = 0L,
  val hour: Int = 0,
  val minute: Int = 0,
  val weekday: Int = 0,
  val day: Int = 0,
  val month: Int = 0,
) {
  val repeats: Boolean get() = type != TYPE_DATE

  companion object {
    const val TYPE_DATE = "date"
    const val TYPE_DAILY = "daily"
    const val TYPE_WEEKLY = "weekly"
    const val TYPE_MONTHLY = "monthly"
    const val TYPE_YEARLY = "yearly"
  }
}

object NotifyTriggers {
  /**
   * La primera vez, desde [rightNow] inclusive, en que existe el día
   * [spec.day] (y el mes [spec.month] si el paso es anual) a la hora
   * pedida. Busca 48 pasos como mucho; null si no existe nunca.
   */
  private fun nextCalendarDay(rightNow: Calendar, spec: TriggerSpec, field: Int): Long? {
    for (k in 0 until 48) {
      val next = rightNow.clone() as Calendar
      next[Calendar.DATE] = 1
      if (field == Calendar.YEAR) next[Calendar.MONTH] = spec.month
      next.add(field, k)
      if (next.getActualMaximum(Calendar.DAY_OF_MONTH) < spec.day) continue
      next[Calendar.DATE] = spec.day
      next[Calendar.HOUR_OF_DAY] = spec.hour
      next[Calendar.MINUTE] = spec.minute
      next[Calendar.SECOND] = 0
      next[Calendar.MILLISECOND] = 0
      if (!next.before(rightNow)) return next.timeInMillis
    }
    return null
  }

  /**
   * El próximo disparo en milisegundos, o null si no habrá ninguno.
   * [now] es «ahora» con el calendario del teléfono; las pruebas pasan uno
   * fijo. No se modifica.
   */
  // S11: un campo imposible no se «arregla» con la indulgencia de
  // Calendar (la hora 24 sería mañana, el día 32 el mes que viene):
  // un disparador imposible no tiene próximo disparo, como un tipo
  // desconocido. La puerta principal está en triggers.ts y en
  // triggerFrom; esto es la red del lado nativo.
  private fun horaValida(spec: TriggerSpec): Boolean = spec.hour in 0..23 && spec.minute in 0..59

  fun nextTriggerMillis(spec: TriggerSpec, now: Calendar): Long? {
    val rightNow = now.clone() as Calendar
    return when (spec.type) {
      TriggerSpec.TYPE_DATE -> if (spec.timestamp < rightNow.timeInMillis) null else spec.timestamp
      TriggerSpec.TYPE_DAILY -> {
        if (!horaValida(spec)) return null
        val next = rightNow.clone() as Calendar
        next[Calendar.HOUR_OF_DAY] = spec.hour
        next[Calendar.MINUTE] = spec.minute
        next[Calendar.SECOND] = 0
        next[Calendar.MILLISECOND] = 0
        if (next.before(rightNow)) next.add(Calendar.DATE, 1)
        next.timeInMillis
      }
      TriggerSpec.TYPE_WEEKLY -> {
        if (!horaValida(spec) || spec.weekday !in 1..7) return null
        val next = rightNow.clone() as Calendar
        next[Calendar.DAY_OF_WEEK] = spec.weekday
        next[Calendar.HOUR_OF_DAY] = spec.hour
        next[Calendar.MINUTE] = spec.minute
        next[Calendar.SECOND] = 0
        next[Calendar.MILLISECOND] = 0
        if (next.before(rightNow)) next.add(Calendar.DAY_OF_WEEK_IN_MONTH, 1)
        next.timeInMillis
      }
      // Auditoría 2026-12-15 (MF3): sin la indulgencia de Calendar. Un
      // mensual del 31 caía el 1 del mes siguiente en un mes de 30 (o el 3
      // de marzo tras febrero) y la app, que salta los meses sin ese día
      // (reminderRepeat.ts), mostraba otra fecha. Ahora se salta igual:
      // la próxima vez que ese día exista. Lo mismo con el 29 de febrero.
      TriggerSpec.TYPE_MONTHLY ->
        if (!horaValida(spec) || spec.day !in 1..31) null else nextCalendarDay(rightNow, spec, Calendar.MONTH)
      TriggerSpec.TYPE_YEARLY ->
        if (!horaValida(spec) || spec.month !in 0..11 || spec.day !in 1..31) null
        else nextCalendarDay(rightNow, spec, Calendar.YEAR)
      else -> null
    }
  }
}
