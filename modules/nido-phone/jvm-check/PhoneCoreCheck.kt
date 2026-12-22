/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidophone

import java.util.Calendar
import java.util.GregorianCalendar
import java.util.TimeZone

private var failures = 0
private var checks = 0

private fun check(name: String, ok: Boolean) {
  checks++
  if (!ok) {
    failures++
    println("FALLO: $name")
  }
}

private fun utc(y: Int, m: Int, d: Int, h: Int = 12): Long =
  GregorianCalendar(TimeZone.getTimeZone("UTC")).apply { clear(); set(y, m - 1, d, h, 0) }.timeInMillis

fun main() {
  val c = PhoneCore
  // Husos: con y sin horario de verano, y con medias horas.
  check("Tokio, siempre +9", c.offsetMinutes("Asia/Tokyo", utc(2026, 12, 22)) == 540)
  check("Madrid en invierno, +1", c.offsetMinutes("Europe/Madrid", utc(2026, 12, 22)) == 60)
  check("Madrid en verano, +2", c.offsetMinutes("Europe/Madrid", utc(2027, 7, 1)) == 120)
  check("Phoenix no cambia", c.offsetMinutes("America/Phoenix", utc(2027, 7, 1)) == -420 && c.offsetMinutes("America/Phoenix", utc(2026, 12, 22)) == -420)
  check("India, media hora", c.offsetMinutes("Asia/Kolkata", utc(2026, 12, 22)) == 330)
  check("un huso que no existe se dice, no se vuelve Greenwich", c.offsetMinutes("Marte/Olimpo", utc(2026, 12, 22)) == c.UNKNOWN)
  // Días de la alarma: domingo es 1 en Calendar.
  check("lunes a viernes", c.alarmDays(listOf(1, 2, 3, 4, 5)) == arrayListOf(Calendar.MONDAY, Calendar.TUESDAY, Calendar.WEDNESDAY, Calendar.THURSDAY, Calendar.FRIDAY))
  check("domingo y sábado, sin repetidos ni días que no existen", c.alarmDays(listOf(6, 0, 0, 9)) == arrayListOf(Calendar.SUNDAY, Calendar.SATURDAY))
  // Volumen.
  check("subir no pasa del tope", c.volumeAfter(14, 15, "up") == 15)
  check("bajar no pasa de cero", c.volumeAfter(1, 15, "down") == 0)
  check("al 50 %", c.volumeAfter(3, 15, "50") == 8)
  check("silencio y máximo", c.volumeAfter(7, 15, "mute") == 0 && c.volumeAfter(7, 15, "max") == 15)
  check("una orden rara no toca nada", c.volumeAfter(7, 15, "luna") == 7)
  check("un porcentaje fuera de rango se acota", c.volumeAfter(7, 15, "900") == 15)
  check("sin tope no divide entre cero", c.volumeAfter(7, 0, "up") == 0 && c.percent(3, 0) == 0)
  // Listas cerradas.
  check("Ajustes que no conoce, nada", c.SETTINGS["../otra"] == null)
  check("todas las acciones de Ajustes son de Android", c.SETTINGS.values.flatten().all { it.startsWith("android.settings.") || it.startsWith("android.intent.action.") })
  println(if (failures == 0) "check-phone-core: PASS ($checks comprobaciones)" else "PhoneCoreCheck: $failures de $checks FALLARON")
  if (failures > 0) kotlin.system.exitProcess(1)
}
