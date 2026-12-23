/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.rammonitor

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.app.usage.StorageStatsManager
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.os.BatteryManager
import android.os.Build
import android.os.Debug
import android.os.Environment
import android.os.PowerManager
import android.os.StatFs
import android.os.storage.StorageManager
import android.util.Log
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream

/**
 * Reports this process's real memory usage, unlike the JS heap size (which
 * only covers JS-allocated objects and misses the mmap'd model weights,
 * native inference buffers, etc). Two figures are exposed:
 *
 * - rssBytes: resident set size from /proc/self/status (VmRSS) — includes
 *   mmap'd pages actually resident in RAM right now, which is the figure
 *   that matters for auditing the 12GB RAM cap while a GGUF model is
 *   memory-mapped.
 * - totalPssBytes: proportional set size via ActivityManager. Only read when
 *   the kernel gave no RSS: with a model mapped, the system walks every one of
 *   its pages to work it out, and the caller (JavaScript) waits meanwhile.
 */
class RamMonitorModule : Module() {
  companion object {
    /** Último fallo Java/JS registrado por el manejador (sobrevive al cierre). */
    const val CRASH_FILE = "nido-last-crash.txt"
    const val MAX_CRASH_CHARS = 16_000
    const val MAX_TRACE_CHARS = 4_000
    @Volatile private var crashRecorderInstalled = false
  }

  override fun definition() = ModuleDefinition {
    Name("RamMonitor")

    // Evento de presión de memoria (optimización 2026-11-08, fase 5):
    // onTrimMemory en nivel RUNNING_CRITICAL (15) llega a JS para que
    // la app descargue los motores antes de que el sistema la cierre.
    // P-36: solo ese nivel — los de fondo (20/40/60/80) no se reenvían.
    Events("onMemoryPressure")

    OnCreate {
      installCrashRecorder()
      registerMemoryPressure()
    }

    // ---------------------------------------------------- informe de cierres
    //
    // Diagnóstico SIN cable ni adb para la alpha: cuando la app se cierra
    // sola, la siguiente vez se puede ver en Acerca de el motivo exacto.
    //  1) Manejador de excepciones no capturadas: guarda la traza de un fallo
    //     Java/Kotlin o de un error fatal de JS (React Native lo relanza como
    //     JavascriptException con la pila JS) en un archivo PRIVADO de la app.
    //  2) ApplicationExitInfo (Android 11+): el motivo que el sistema registró
    //     de cada muerte del proceso — falta de memoria, fallo nativo (C/C++),
    //     ANR, etc. — aunque no haya excepción Java.
    // Nada sale del teléfono: el usuario decide si copia el informe.

    Function("installCrashRecorder") {
      installCrashRecorder()
      crashRecorderInstalled
    }

    Function("getCrashReport") {
      val ctx = appContext.reactContext?.applicationContext
      mapOf(
        "lastCrash" to readLastCrash(ctx),
        "exits" to readRecentExits(ctx),
        "sdkInt" to Build.VERSION.SDK_INT,
        "device" to "${Build.MANUFACTURER} ${Build.MODEL}",
      )
    }

    Function("clearCrashReport") {
      try {
        appContext.reactContext?.applicationContext?.let { File(it.filesDir, CRASH_FILE).delete() }
      } catch (_: Exception) {
      }
      true
    }

    // 2026-12-21: una sola lectura de /proc/self/status para las dos cifras.
    // Antes se leía dos veces y byte a byte (unas 3.000 lecturas al sistema
    // por consulta), con el PSS encima, y se consulta cada 400 ms mientras se
    // escribe una respuesta: ese rato la pantalla no podía moverse.
    Function("getMemoryInfo") {
      val status = readProc("/proc/self/status")
      val rss = RamMonitorCore.procFieldBytes(status, "VmRSS:")
      mapOf(
        "rssBytes" to rss,
        "totalPssBytes" to if (rss > 0) 0L else readTotalPssBytes(),
        // 0.1.118: el pico de RSS que el kernel guarda para el proceso
        // (VmHWM). Exacto: no depende de muestrear cada pocos segundos y
        // no se pierde los picos cortos de una carga.
        "peakRssBytes" to RamMonitorCore.procFieldBytes(status, "VmHWM:")
      )
    }

    // El almacenamiento como lo cuenta Android en Ajustes: el tamaño del
    // aparato entero (los «128 GB» de la caja) y lo libre. La partición de
    // datos sola, que es lo que se leía antes, daba unos 20 GB menos.
    Function("getStorageInfo") {
      readStorageInfo()
    }

    // Total physical RAM on this device, for the model catalog's
    // compatibility badges (comparing a candidate model's size against what
    // the device actually has, not just the bounty's 12GB ceiling).
    Function("getDeviceTotalRamBytes") {
      readDeviceTotalRamBytes()
    }

    // 0.1.118 (lectura exacta del aparato): la RAM que el fabricante
    // anuncia (MemoryInfo.advertisedMem, Android 14+; 0 si no hay) junto
    // a la que el sistema deja usar (totalMem, lo que el presupuesto ya
    // usaba), y la memoria de intercambio comprimida (zram, «RAM Plus»
    // en Samsung) de /proc/meminfo. La swap se informa, no se presupuesta:
    // es RAM comprimida y lenta, no RAM libre para un modelo.
    Function("getDeviceRamInfo") {
      readDeviceRamInfo()
    }

    // 2026-11-06 (prueba física, tableta de 3,3 GB): la memoria que el
    // sistema tiene libre AHORA (ActivityManager.MemoryInfo). El pre-flight
    // solo miraba la RAM total menos una reserva fija y dejó cargar un
    // modelo que agotó la memoria: con otras apps abiertas, lo libre de
    // verdad era menos. availMem incluye la caché que el sistema puede
    // soltar; threshold es el nivel en que Android empieza a matar apps.
    Function("getAvailableMemory") {
      readAvailableMemory()
    }

    // Logical cores on this device, for the inference thread policy
    // (P-03): without it the app pinned 4 threads blind on every device.
    Function("getProcessorCount") {
      Runtime.getRuntime().availableProcessors()
    }

    // 0.1.121 (etapa 1): la frecuencia máxima de cada núcleo (kHz) de
    // /sys/devices/system/cpu/cpuN/cpufreq/cpuinfo_max_freq. Distingue los
    // núcleos rápidos de los de ahorro (big.LITTLE). 0 en un núcleo sin
    // lectura (apagado o sin permiso).
    Function("getCpuMaxFreqsKHz") {
      readCpuMaxFreqsKHz()
    }

    // Optimización 2026-11-08 (fase 3): batería del aparato para la
    // política de presión. El nivel sale del intent pegajoso
    // ACTION_BATTERY_CHANGED (sin receptor registrado, sin permisos);
    // el modo de ahorro, de PowerManager. levelPct -1 = sin lectura.
    // 0.1.151: fabricante, modelo, chip, Android y arquitecturas.
    Function("getDeviceIdentity") {
      readDeviceIdentity()
    }

    Function("getBatteryStatus") {
      readBatteryStatus()
    }

    // Optimización 2026-11-08 (fase 3): estado térmico del sistema,
    // escala de PowerManager 0 (ninguno) a 6 (apagado); -1 si el
    // aparato no lo reporta (API 29+ y no todos los fabricantes).
    Function("getThermalStatus") {
      readThermalStatus()
    }
  }

  @Volatile private var memoryPressureRegistered = false

  /**
   * Fase 5: registra un ComponentCallbacks2 sobre el contexto de la
   * aplicación; onTrimMemory con nivel TRIM_MEMORY_RUNNING_CRITICAL
   * (15) se reenvía a JS como evento «onMemoryPressure» (P-36: solo
   * ese nivel, no los de fondo). Idempotente; un fallo al registrar
   * deja la app sin el evento, nunca caída.
   *
   * F3-04 (auditoría 2026-11-13): onLowMemory también reenvía el
   * evento, con el nivel RUNNING_CRITICAL. Es la señal «el sistema
   * se quedó sin memoria» — distinta de los trim por nivel — y hasta
   * la 0.1.98 caía en un override vacío: el aviso llegaba al proceso
   * y no salía de él, así que la política JS de presión nunca se
   * enteraba del peor de los avisos.
   */
  private fun registerMemoryPressure() {
    if (memoryPressureRegistered) return
    val ctx = appContext.reactContext?.applicationContext ?: return
    try {
      ctx.registerComponentCallbacks(object : ComponentCallbacks2 {
        override fun onTrimMemory(level: Int) {
          // P-36 (auditoría 2026-11-13, F3-18): SOLO el nivel crítico
          // en primer plano (15). Con «>=» se reenviaban también
          // UI_HIDDEN (20) y los de proceso en segundo plano
          // (40/60/80), que no son la señal «sin memoria con la app en
          // uso» y tumbaban generaciones y motores en segundo plano.
          if (RamMonitorCore.isMemoryPressureLevel(level)) {
            try {
              sendEvent("onMemoryPressure", mapOf("level" to level))
            } catch (_: Throwable) {
            }
          }
        }

        override fun onConfigurationChanged(newConfig: Configuration) {}

        override fun onLowMemory() {
          try {
            sendEvent(
              "onMemoryPressure",
              mapOf("level" to ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL),
            )
          } catch (_: Throwable) {
          }
        }
      })
      memoryPressureRegistered = true
    } catch (_: Throwable) {
    }
  }

  private fun readBatteryStatus(): Map<String, Any> {
    val ctx = appContext.reactContext?.applicationContext
      ?: return mapOf(
        "levelPct" to -1,
        "charging" to false,
        "powerSave" to false,
        "temperatureTenthsC" to Int.MIN_VALUE,
        "chargeCounterUah" to Int.MIN_VALUE,
      )
    var levelPct = -1
    var charging = false
    // Medición de energía de la evaluación (2026-12-05): temperatura de la
    // batería en décimas de °C (EXTRA_TEMPERATURE del mismo intent) y
    // carga restante en µAh (BATTERY_PROPERTY_CHARGE_COUNTER). Int.MIN_VALUE
    // = sin lectura; no todos los fabricantes reportan el contador.
    var temperatureTenthsC = Int.MIN_VALUE
    var chargeCounterUah = Int.MIN_VALUE
    try {
      val intent = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
      val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
      val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
      levelPct = RamMonitorCore.batteryLevelPct(level, scale)
      val status = intent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
      charging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
        status == BatteryManager.BATTERY_STATUS_FULL
      temperatureTenthsC = intent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE) ?: Int.MIN_VALUE
    } catch (_: Exception) {
    }
    try {
      val bm = ctx.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
      chargeCounterUah = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER)
    } catch (_: Exception) {
    }
    var powerSave = false
    try {
      val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
      powerSave = pm.isPowerSaveMode
    } catch (_: Exception) {
    }
    return mapOf(
      "levelPct" to levelPct,
      "charging" to charging,
      "powerSave" to powerSave,
      "temperatureTenthsC" to temperatureTenthsC,
      "chargeCounterUah" to chargeCounterUah,
    )
  }

  private fun readThermalStatus(): Int {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return -1
    val ctx = appContext.reactContext?.applicationContext ?: return -1
    return try {
      val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.currentThermalStatus
    } catch (_: Exception) {
      -1
    }
  }

  private fun installCrashRecorder() {
    if (crashRecorderInstalled) return
    val ctx = appContext.reactContext?.applicationContext ?: return
    val dir = ctx.filesDir
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
      try {
        val text = buildString {
          append("time=").append(System.currentTimeMillis()).append('\n')
          append("thread=").append(thread.name).append('\n')
          append(Log.getStackTraceString(error))
        }
        File(dir, CRASH_FILE).writeText(scrubCrashText(text).take(MAX_CRASH_CHARS))
      } catch (_: Throwable) {
        // Nunca impedir el comportamiento normal de cierre.
      }
      previous?.uncaughtException(thread, error)
    }
    crashRecorderInstalled = true
  }

  // SEC-05, capa A: el saneado vive en RamMonitorCore (con su
  // comentario entero y su batería JVM); la capa B del fragmento
  // de las JSONException sigue en JS (maskCrashCrumbs, con tests).
  private fun scrubCrashText(text: String): String = RamMonitorCore.scrubCrashText(text)

  private fun readLastCrash(ctx: Context?): String? {
    if (ctx == null) return null
    return try {
      val f = File(ctx.filesDir, CRASH_FILE)
      if (f.exists()) f.readText().take(MAX_CRASH_CHARS) else null
    } catch (_: Exception) {
      null
    }
  }

  private fun reasonName(reason: Int): String = RamMonitorCore.exitReasonName(reason)

  /**
   * Fragmento legible de la traza que guarda el sistema: texto para ANR; para
   * fallos nativos es un tombstone binario, del que se extraen las cadenas
   * imprimibles (señal, mensaje de abort, librerías y funciones de la pila).
   */
  private fun traceSnippet(info: ApplicationExitInfo): String? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    if (info.reason != ApplicationExitInfo.REASON_ANR &&
      info.reason != ApplicationExitInfo.REASON_CRASH_NATIVE
    ) return null
    return try {
      info.traceInputStream?.use { input ->
        val bytes = input.readBytes()
        if (info.reason == ApplicationExitInfo.REASON_ANR) {
          String(bytes, Charsets.UTF_8).take(MAX_TRACE_CHARS)
        } else {
          // La extracción de imprimibles vive en RamMonitorCore.
          RamMonitorCore.printableTraceText(bytes, MAX_TRACE_CHARS)
        }
      }
    } catch (_: Exception) {
      null
    }
  }

  private fun readRecentExits(ctx: Context?): List<Map<String, Any?>> {
    if (ctx == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return emptyList()
    return try {
      val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      // Ventana de 10 (H-09, adversaria 2026-11-01): el cruce de M2
      // elige el PRIMER cierre posterior al registro, y cada arranque
      // inocente posterior a una muerte empuja esa muerte una
      // posición hacia fuera de la ventana. Con 5, cinco aperturas
      // bastaban para borrarla de toda superficie; 10 duplica el
      // margen con el mismo coste de lectura.
      am.getHistoricalProcessExitReasons(ctx.packageName, 0, 10).map { info ->
        mapOf(
          "timestamp" to info.timestamp,
          "reason" to reasonName(info.reason),
          "description" to info.description,
          "status" to info.status,
          "importance" to info.importance,
          "pssKb" to info.pss,
          "rssKb" to info.rss,
          "trace" to traceSnippet(info),
        )
      }
    } catch (_: Exception) {
      emptyList()
    }
  }

  private fun readAvailableMemory(): Map<String, Any> {
    return try {
      val context = appContext.reactContext ?: return mapOf("availBytes" to 0L, "thresholdBytes" to 0L, "lowMemory" to false)
      val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val info = ActivityManager.MemoryInfo()
      am.getMemoryInfo(info)
      mapOf("availBytes" to info.availMem, "thresholdBytes" to info.threshold, "lowMemory" to info.lowMemory)
    } catch (e: Exception) {
      mapOf("availBytes" to 0L, "thresholdBytes" to 0L, "lowMemory" to false)
    }
  }

  private fun readDeviceRamInfo(): Map<String, Long> {
    var total = 0L
    var advertised = 0L
    try {
      val context = appContext.reactContext
      if (context != null) {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val info = ActivityManager.MemoryInfo()
        am.getMemoryInfo(info)
        total = info.totalMem
        if (Build.VERSION.SDK_INT >= 34) advertised = info.advertisedMem
      }
    } catch (_: Exception) {
    }
    var swapTotal = 0L
    var swapFree = 0L
    readProc("/proc/meminfo").let {
      swapTotal = RamMonitorCore.procFieldBytes(it, "SwapTotal:")
      swapFree = RamMonitorCore.procFieldBytes(it, "SwapFree:")
    }
    return mapOf(
      "totalBytes" to total,
      "advertisedBytes" to advertised,
      "swapTotalBytes" to swapTotal,
      "swapFreeBytes" to swapFree,
    )
  }

  private fun readDeviceTotalRamBytes(): Long {
    return try {
      val context = appContext.reactContext ?: return 0L
      val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val info = ActivityManager.MemoryInfo()
      am.getMemoryInfo(info)
      info.totalMem
    } catch (e: Exception) {
      0L
    }
  }

  private fun readCpuMaxFreqsKHz(): List<Long> {
    // 0.1.151: availableProcessors() cuenta solo los núcleos encendidos
    // ahora; con alguno apagado por ahorro, la ficha decía «6 núcleos» en
    // un chip de 8. Se cuentan los del chip (possible) y, para un núcleo
    // apagado sin su cpufreq, se usa la frecuencia de su política.
    val possible = RamMonitorCore.parseCpuList(readSmallFile("/sys/devices/system/cpu/possible"))
    val cores = if (possible.isNotEmpty()) possible.last() + 1 else Runtime.getRuntime().availableProcessors()
    val perCore = HashMap<Int, Long>()
    for (i in 0 until cores) {
      readSmallFile("/sys/devices/system/cpu/cpu$i/cpufreq/cpuinfo_max_freq")?.trim()?.toLongOrNull()?.let { perCore[i] = it }
    }
    val policies = ArrayList<Pair<List<Int>, Long>>()
    try {
      File("/sys/devices/system/cpu/cpufreq").listFiles { f -> f.name.startsWith("policy") }?.sortedBy { it.name }?.forEach { dir ->
        val khz = readSmallFile("${dir.path}/cpuinfo_max_freq")?.trim()?.toLongOrNull() ?: 0L
        val cpus = RamMonitorCore.parseCpuList(readSmallFile("${dir.path}/related_cpus"))
        if (khz > 0 && cpus.isNotEmpty()) policies.add(cpus to khz)
      }
    } catch (_: Exception) {
    }
    return RamMonitorCore.maxFreqsKHz(cores, perCore, policies)
  }

  /** La primera línea de un fichero del kernel, o null. */
  private fun readSmallFile(path: String): String? = readProc(path).lineSequence().firstOrNull()?.takeIf { it.isNotEmpty() }

  /**
   * 0.1.151: la ficha del equipo para «Uso y rendimiento»: fabricante y
   * modelo, chip (Android 12+ lo dice: SOC_MANUFACTURER y SOC_MODEL), la
   * versión de Android y las arquitecturas que el sistema admite. Todo de
   * Build: sin permisos y sin red.
   */
  private fun readDeviceIdentity(): Map<String, Any?> {
    val soc = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      listOf(Build.SOC_MANUFACTURER, Build.SOC_MODEL)
    } else {
      listOf(null, null)
    }
    return mapOf(
      "manufacturer" to Build.MANUFACTURER,
      "model" to Build.MODEL,
      "socManufacturer" to soc[0]?.takeIf { it.isNotBlank() && it != Build.UNKNOWN },
      "socModel" to soc[1]?.takeIf { it.isNotBlank() && it != Build.UNKNOWN },
      "hardware" to Build.HARDWARE,
      "androidRelease" to Build.VERSION.RELEASE,
      "sdkInt" to Build.VERSION.SDK_INT,
      "abis" to Build.SUPPORTED_ABIS.toList(),
    )
  }


  /** Un fichero de /proc o /sys entero y de una vez ("" si no se puede leer). */
  private fun readProc(path: String): String = try {
    FileInputStream(path).use { String(it.readBytes(), Charsets.US_ASCII) }
  } catch (_: Exception) {
    ""
  }

  private fun readStorageInfo(): Map<String, Long> {
    val ctx = appContext.reactContext
    if (ctx != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      try {
        val stats = ctx.getSystemService(Context.STORAGE_STATS_SERVICE) as StorageStatsManager
        val total = stats.getTotalBytes(StorageManager.UUID_DEFAULT)
        val free = stats.getFreeBytes(StorageManager.UUID_DEFAULT)
        if (total > 0 && free in 0..total) return mapOf("totalBytes" to total, "freeBytes" to free)
      } catch (_: Exception) {
        // Sin el servicio de estadísticas, la partición de datos.
      }
    }
    return try {
      val fs = StatFs(Environment.getDataDirectory().path)
      mapOf("totalBytes" to fs.totalBytes, "freeBytes" to fs.availableBytes)
    } catch (_: Exception) {
      mapOf("totalBytes" to 0L, "freeBytes" to 0L)
    }
  }

  private fun readTotalPssBytes(): Long {
    return try {
      val context = appContext.reactContext ?: return 0L
      val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val pid = android.os.Process.myPid()
      val infos: Array<Debug.MemoryInfo> = am.getProcessMemoryInfo(intArrayOf(pid))
      if (infos.isEmpty()) 0L else infos[0].totalPss.toLong() * 1024L
    } catch (e: Exception) {
      0L
    }
  }
}
