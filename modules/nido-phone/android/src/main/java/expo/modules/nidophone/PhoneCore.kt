/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidophone

import java.util.Calendar
import java.util.TimeZone

/**
 * La parte sin Android de nido-phone: husos horarios, pasos de volumen y las
 * listas cerradas de lo que se puede abrir o pulsar. Se prueba en la JVM
 * (jvm-check/PhoneCoreCheck.kt).
 */
object PhoneCore {
  /** Marca de «este huso no existe»: ningún huso se separa tanto de UTC. */
  const val UNKNOWN = -100_000

  private val ids: Set<String> by lazy { TimeZone.getAvailableIDs().toHashSet() }

  /** Minutos de un huso respecto a UTC en ese instante, con las reglas que trae el teléfono. */
  fun offsetMinutes(id: String, at: Long): Int {
    // getTimeZone devuelve GMT para un nombre desconocido: sin esta puerta, una errata daría una hora falsa.
    if (id !in ids) return UNKNOWN
    return TimeZone.getTimeZone(id).getOffset(at) / 60_000
  }

  /** Días de la semana como los pide el reloj: 0 es domingo en la app y 1 en Calendar. */
  fun alarmDays(days: List<Int>): ArrayList<Int> =
    ArrayList(days.filter { it in 0..6 }.distinct().sorted().map { it + Calendar.SUNDAY })

  /** El volumen después de una orden: «up», «down», «max», «mute» o un porcentaje. */
  fun volumeAfter(current: Int, max: Int, order: String): Int {
    if (max <= 0) return 0
    val step = maxOf(1, Math.round(max / 5f))
    return when (order) {
      "up" -> minOf(max, current + step)
      "down" -> maxOf(0, current - step)
      "max" -> max
      "mute" -> 0
      else -> {
        val pct = order.toIntOrNull() ?: return current
        Math.round(pct.coerceIn(0, 100) * max / 100f)
      }
    }
  }

  fun percent(value: Int, max: Int): Int = if (max <= 0) 0 else Math.round(value * 100f / max)

  /** Pantallas de Ajustes que NIDO sabe abrir. Lista cerrada: un nombre de fuera no abre nada. */
  val SETTINGS: Map<String, List<String>> = mapOf(
    "main" to listOf("android.settings.SETTINGS"),
    // El panel sale encima de NIDO sin salir de la app (Android 10 o posterior).
    "wifi" to listOf("android.settings.panel.action.INTERNET_CONNECTIVITY", "android.settings.WIFI_SETTINGS"),
    "bluetooth" to listOf("android.settings.BLUETOOTH_SETTINGS"),
    "airplane" to listOf("android.settings.AIRPLANE_MODE_SETTINGS", "android.settings.WIRELESS_SETTINGS"),
    "location" to listOf("android.settings.LOCATION_SOURCE_SETTINGS"),
    "display" to listOf("android.settings.DISPLAY_SETTINGS"),
    "sound" to listOf("android.settings.SOUND_SETTINGS"),
    "battery" to listOf("android.settings.BATTERY_SAVER_SETTINGS", "android.intent.action.POWER_USAGE_SUMMARY"),
    "storage" to listOf("android.settings.INTERNAL_STORAGE_SETTINGS"),
    "dnd" to listOf("android.settings.ZEN_MODE_SETTINGS", "android.settings.SOUND_SETTINGS"),
    "hotspot" to listOf("android.settings.TETHER_SETTINGS", "android.settings.WIRELESS_SETTINGS"),
    "data" to listOf("android.settings.DATA_USAGE_SETTINGS", "android.settings.DATA_ROAMING_SETTINGS"),
    "language" to listOf("android.settings.LOCALE_SETTINGS"),
    "accessibility" to listOf("android.settings.ACCESSIBILITY_SETTINGS"),
    "apps" to listOf("android.settings.APPLICATION_SETTINGS"),
    "date" to listOf("android.settings.DATE_SETTINGS"),
    "security" to listOf("android.settings.SECURITY_SETTINGS"),
    "nfc" to listOf("android.settings.NFC_SETTINGS", "android.settings.WIRELESS_SETTINGS"),
  )

  /** Teclas de reproducción (los números son los de KeyEvent). */
  val MEDIA: Map<String, Int> = mapOf("play" to 126, "pause" to 127, "next" to 87, "previous" to 88, "stop" to 86)
}
