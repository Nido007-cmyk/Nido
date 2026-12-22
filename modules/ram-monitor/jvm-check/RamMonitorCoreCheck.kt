/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.rammonitor

/**
 * Batería JVM del núcleo del monitor de RAM (S-3 reducida del
 * lote de la casa, en la forma de las baterías del bloque 6 de
 * la auditoría 0.1.112). Cobra la lógica pura que el módulo
 * sirve en el teléfono: el veredicto de presión, el saneado
 * del texto de un fallo, la tabla de motivos de cierre, el
 * parseo de /proc, la extracción de imprimibles de un
 * tombstone y el porcentaje de batería. Lo que depende del
 * teléfono (ActivityManager, los ficheros reales) no se
 * prueba aquí.
 */
private var failures = 0
private var checks = 0

private fun check(name: String, ok: Boolean) {
  checks++
  if (!ok) {
    failures++
    println("FALLO: $name")
  }
}

fun main() {
  val C = RamMonitorCore

  // El veredicto de presión (P-36): solo el nivel crítico en
  // primer plano se reenvía; los de fondo, ninguno.
  check("el nivel 15 (crítico en primer plano) se reenvía", C.isMemoryPressureLevel(15))
  check("el 20 (UI oculta) no se reenvía", !C.isMemoryPressureLevel(20))
  check("el 40 (fondo moderado) no se reenvía", !C.isMemoryPressureLevel(40))
  check("el 80 (fondo completo) no se reenvía", !C.isMemoryPressureLevel(80))
  check("el 10 (corriendo bajo) no se reenvía", !C.isMemoryPressureLevel(10))
  check("el 0 no se reenvía", !C.isMemoryPressureLevel(0))

  // El saneado del texto del fallo (SEC-05 capa A): las rutas
  // y las URIs se cortan; la pila y el resto quedan enteros.
  check(
    "una ruta /data/ se corta a <ruta>",
    C.scrubCrashText("java.io.IOException: open failed: /data/user/0/team.nido.app/files/model.gguf") ==
      "java.io.IOException: open failed: <ruta>",
  )
  check(
    "una URI file:// se corta a <ruta>",
    C.scrubCrashText("no se pudo leer file:///storage/emulated/0/nota.txt en absoluto") ==
      "no se pudo leer <ruta> en absoluto",
  )
  check(
    "una URI content:// se corta a <ruta>",
    C.scrubCrashText("content://media/external/file/1234 no abre") == "<ruta> no abre",
  )
  check(
    "la pila sin rutas queda byte a byte",
    C.scrubCrashText("at team.nido.app.Main.onCreate(Main.kt:12)") ==
      "at team.nido.app.Main.onCreate(Main.kt:12)",
  )
  check(
    "una ruta /sdcard/ se corta y el texto sigue",
    C.scrubCrashText("fallo en /sdcard/Download/x.bin: sin espacio") == "fallo en <ruta>: sin espacio",
  )

  // La tabla de motivos de cierre, entera y con su desconocido.
  val names = listOf(
    "EXIT_SELF", "SIGNALED", "LOW_MEMORY", "CRASH", "CRASH_NATIVE", "ANR",
    "INITIALIZATION_FAILURE", "PERMISSION_CHANGE", "EXCESSIVE_RESOURCE_USAGE",
    "USER_REQUESTED", "USER_STOPPED", "DEPENDENCY_DIED", "OTHER", "FREEZER",
    "PACKAGE_STATE_CHANGE", "PACKAGE_UPDATED",
  )
  for ((i, expected) in names.withIndex()) {
    check("el motivo ${i + 1} es $expected", C.exitReasonName(i + 1) == expected)
  }
  check("el motivo 0 es UNKNOWN(0)", C.exitReasonName(0) == "UNKNOWN(0)")
  check("el motivo 99 es UNKNOWN(99)", C.exitReasonName(99) == "UNKNOWN(99)")

  // El parseo de /proc: kB a bytes, la primera coincidencia,
  // y los ceros honestos.
  val status = "Name:\tnido\nVmHWM:\t  409600 kB\nVmRSS:\t  204800 kB\nThreads:\t12\n"
  check("VmRSS sale en bytes", C.procFieldBytes(status, "VmRSS:") == 204800L * 1024L)
  check("VmHWM sale en bytes", C.procFieldBytes(status, "VmHWM:") == 409600L * 1024L)
  check("un campo ausente da 0", C.procFieldBytes(status, "VmSwap:") == 0L)
  check(
    "la primera coincidencia manda",
    C.procFieldBytes("SwapTotal: 100 kB\nSwapTotal: 200 kB\n", "SwapTotal:") == 100L * 1024L,
  )
  check("una línea sin cifra da 0", C.procFieldBytes("SwapFree: kB\n", "SwapFree:") == 0L)
  check("el texto vacío da 0", C.procFieldBytes("", "VmRSS:") == 0L)
  check("solo cuenta al principio de la línea", C.procFieldBytes("NoVmRSS: 5 kB\n", "VmRSS:") == 0L)
  check("sin salto al final también", C.procFieldBytes("VmRSS: 7 kB", "VmRSS:") == 7L * 1024L)
  check("una cifra imposible da 0", C.procFieldBytes("VmRSS: 99999999999999999999 kB", "VmRSS:") == 0L)
  // Contra el /proc de verdad de esta máquina, si lo hay.
  val real = java.io.File("/proc/self/status")
  if (real.canRead()) {
    val text = String(java.io.FileInputStream(real).use { it.readBytes() }, Charsets.US_ASCII)
    val rss = C.procFieldBytes(text, "VmRSS:")
    check("el RSS de este proceso es creíble", rss in (1L shl 20)..(64L shl 30))
    check("el pico no es menor que el RSS", C.procFieldBytes(text, "VmHWM:") >= rss)
  }

  // La extracción de imprimibles: corridas de 6+, el binario
  // fuera, y el tope manda.
  val tomb = byteArrayOf(0x00, 0x01) +
    "signal 11 (SIGSEGV)".toByteArray() +
    byteArrayOf(0x00) +
    "corto".toByteArray() +
    byteArrayOf(0x7f) +
    "libnido.so".toByteArray()
  val trace = C.printableTraceText(tomb, 4000)
  check("la corrida larga entra", trace.contains("signal 11 (SIGSEGV)"))
  check("la corrida de 5 no entra", !trace.contains("corto"))
  check("la corrida al final entra", trace.contains("libnido.so"))
  check("el binario no entra", !trace.contains('\u0000'))
  check(
    "el tope corta la salida",
    C.printableTraceText("a".repeat(100).toByteArray(), 10).length == 10,
  )

  // El porcentaje de batería: la división entera de siempre
  // y el -1 sin lectura.
  check("50/100 es 50", C.batteryLevelPct(50, 100) == 50)
  check("1/3 es 33 (entera)", C.batteryLevelPct(1, 3) == 33)
  check("sin nivel es -1", C.batteryLevelPct(-1, 100) == -1)
  check("sin escala es -1", C.batteryLevelPct(50, 0) == -1)
  check("escala negativa es -1", C.batteryLevelPct(50, -5) == -1)

  // 0.1.151: listas de CPU del kernel y núcleos apagados.
  check("0-7 son ocho", C.parseCpuList("0-7") == (0..7).toList())
  check("0-3,6,7", C.parseCpuList("0-3,6,7\n") == listOf(0, 1, 2, 3, 6, 7))
  check("con espacios (related_cpus)", C.parseCpuList("4 5 6 7") == listOf(4, 5, 6, 7))
  check("vacío o roto es nada", C.parseCpuList("") == emptyList<Int>() && C.parseCpuList("x-y") == emptyList<Int>())
  check("rango al revés se ignora", C.parseCpuList("5-2") == emptyList<Int>())
  val freqs = C.maxFreqsKHz(
    8,
    mapOf(0 to 1800000L, 1 to 1800000L, 2 to 1800000L, 3 to 1800000L, 6 to 2200000L),
    listOf(listOf(0, 1, 2, 3, 4, 5) to 1800000L, listOf(6, 7) to 2200000L),
  )
  check("núcleos apagados toman la de su política", freqs == listOf(1800000L, 1800000L, 1800000L, 1800000L, 1800000L, 1800000L, 2200000L, 2200000L))
  check("sin nada, 0", C.maxFreqsKHz(2, emptyMap(), emptyList()) == listOf(0L, 0L))

  if (failures == 0) println("check-rammonitor-core: PASS ($checks comprobaciones)")
  else println("check-rammonitor-core: FAIL ($failures de $checks)")
}
