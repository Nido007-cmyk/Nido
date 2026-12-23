/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.rammonitor

/**
 * Lógica pura del monitor de RAM, sin Android (S-3 reducida del
 * lote de la casa, en la forma de los núcleos de keyvault y ocr):
 * el saneado del texto de un fallo, la tabla de motivos de cierre,
 * el parseo de las cifras de /proc, la extracción de cadenas
 * imprimibles de un tombstone, el porcentaje de batería y el
 * veredicto de presión de memoria. El módulo delega en ella sin
 * cambio de valores; la CI la compila y la prueba en la JVM
 * (jvm-check/RamMonitorCoreCheck.kt). Lo que depende del teléfono
 * (ActivityManager, /proc mismo, el registro de callbacks) no se
 * prueba aquí.
 */
internal object RamMonitorCore {
  /**
   * El nivel de onTrimMemory que se reenvía a JS:
   * TRIM_MEMORY_RUNNING_CRITICAL de ComponentCallbacks2 (15).
   * Solo ese: los de fondo (20/40/60/80) no son la señal «sin
   * memoria con la app en uso» (P-36, auditoría 2026-11-13).
   */
  const val MEMORY_PRESSURE_LEVEL = 15

  /** true si el nivel de onTrimMemory es el que se reenvía a JS. */
  fun isMemoryPressureLevel(level: Int): Boolean = level == MEMORY_PRESSURE_LEVEL

  /**
   * SEC-05, capa A (al escribir): corta del texto del fallo las
   * rutas del sistema de ficheros y las URIs file:/content: — la
   * miga que el mensaje de una IOException arrastra (ruta absoluta
   * y nombre del fichero de la persona). Los marcos nunca contienen
   * estas formas (son nombres de clase), así que la pila sobrevive
   * entera y el mensaje conserva su forma.
   */
  fun scrubCrashText(text: String): String =
    text
      .replace(Regex("""/(data|storage|sdcard|mnt|vendor)/[^\s:]*"""), "<ruta>")
      .replace(Regex("""(file|content)://[^\s]*"""), "<ruta>")

  /** El nombre del motivo de cierre de ApplicationExitInfo (1..16; otro, UNKNOWN(n)). */
  fun exitReasonName(reason: Int): String = when (reason) {
    1 -> "EXIT_SELF"
    2 -> "SIGNALED"
    3 -> "LOW_MEMORY"
    4 -> "CRASH"
    5 -> "CRASH_NATIVE"
    6 -> "ANR"
    7 -> "INITIALIZATION_FAILURE"
    8 -> "PERMISSION_CHANGE"
    9 -> "EXCESSIVE_RESOURCE_USAGE"
    10 -> "USER_REQUESTED"
    11 -> "USER_STOPPED"
    12 -> "DEPENDENCY_DIED"
    13 -> "OTHER"
    14 -> "FREEZER"
    15 -> "PACKAGE_STATE_CHANGE"
    16 -> "PACKAGE_UPDATED"
    else -> "UNKNOWN($reason)"
  }

  /**
   * Los bytes de la primera línea de un fichero de /proc que empieza
   * por [field]: la cifra en kB por 1024. 0 si el campo no está o no
   * trae cifra. Sin partir el texto en líneas ni expresiones
   * regulares: se llama cada 400 ms mientras se escribe una respuesta.
   */
  fun procFieldBytes(text: String, field: String): Long {
    var at = if (text.startsWith(field)) 0 else text.indexOf("\n$field").let { if (it < 0) return 0L else it + 1 }
    at += field.length
    while (at < text.length && (text[at] == ' ' || text[at] == '\t')) at++
    var kb = 0L
    while (at < text.length && text[at] in '0'..'9') {
      if (kb > Long.MAX_VALUE / 20480) return 0L // no cabe en bytes: no es una cifra de memoria
      kb = kb * 10 + (text[at++] - '0')
    }
    return kb * 1024L
  }

  /**
   * 0.1.151 (el dueño: «verifica que NIDO lee bien todos los datos
   * técnicos del equipo»): una lista de CPU del kernel («0-3,6,7») a sus
   * números. Sirve para /sys/devices/system/cpu/possible (cuántos núcleos
   * tiene el chip, aunque algunos estén apagados ahora) y para
   * related_cpus de cada política de frecuencia. Lo que no se entiende se
   * ignora; nunca lanza.
   */
  fun parseCpuList(text: String?): List<Int> {
    if (text.isNullOrBlank()) return emptyList()
    val out = sortedSetOf<Int>()
    for (raw in text.trim().split(',', ' ', '\n', '\t')) {
      val part = raw.trim()
      if (part.isEmpty()) continue
      val dash = part.indexOf('-')
      if (dash > 0) {
        val a = part.substring(0, dash).toIntOrNull() ?: continue
        val b = part.substring(dash + 1).toIntOrNull() ?: continue
        if (a < 0 || b < a || b - a > 1023) continue
        for (i in a..b) out.add(i)
      } else {
        val v = part.toIntOrNull() ?: continue
        if (v >= 0 && v < 4096) out.add(v)
      }
    }
    return out.toList()
  }

  /**
   * La frecuencia máxima (kHz) de cada núcleo de 0 a cores-1. Primero la
   * de cada núcleo (cpuN/cpufreq); si un núcleo está apagado y no la
   * tiene, la de su política (policyM/related_cpus), que sigue ahí. 0 si
   * no hay ninguna.
   */
  fun maxFreqsKHz(cores: Int, perCore: Map<Int, Long>, policies: List<Pair<List<Int>, Long>>): List<Long> {
    val byPolicy = HashMap<Int, Long>()
    for ((cpus, khz) in policies) if (khz > 0) for (c in cpus) byPolicy[c] = khz
    return (0 until cores.coerceIn(0, 4096)).map { i ->
      val own = perCore[i] ?: 0L
      if (own > 0) own else byPolicy[i] ?: 0L
    }
  }

  /**
   * Las cadenas imprimibles (ASCII 0x20..0x7e) de un tombstone
   * binario: cada corrida de 6 o más caracteres, una por línea,
   * hasta [maxChars] de salida — señal, mensaje de abort,
   * librerías y funciones de la pila, sin el binario.
   */
  fun printableTraceText(bytes: ByteArray, maxChars: Int): String {
    val out = StringBuilder()
    val run = StringBuilder()
    for (b in bytes) {
      val c = b.toInt() and 0xff
      if (c in 0x20..0x7e) {
        run.append(c.toChar())
      } else {
        if (run.length >= 6) out.append(run).append('\n')
        run.setLength(0)
      }
      if (out.length >= maxChars) break
    }
    if (run.length >= 6) out.append(run)
    return out.toString().take(maxChars)
  }

  /**
   * El porcentaje de batería desde el nivel y la escala del
   * intent: -1 (sin lectura) si el nivel falta o la escala no
   * es positiva, como sirve el módulo.
   */
  fun batteryLevelPct(level: Int, scale: Int): Int =
    if (level >= 0 && scale > 0) level * 100 / scale else -1
}
