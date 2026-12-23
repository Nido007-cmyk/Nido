/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidophone

import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.os.StatFs
import android.provider.AlarmClock
import android.provider.MediaStore
import android.text.format.DateFormat
import android.view.KeyEvent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.text.DecimalFormatSymbols
import java.util.Locale
import java.util.TimeZone

/**
 * Lo que el teléfono sabe o puede hacer sin internet y que se le pide a
 * cualquier asistente: la hora de otra ciudad, la batería, abrir una
 * aplicación, la alarma, la linterna, el volumen y las pantallas de Ajustes.
 *
 * Nada sale del teléfono. Quien decide cuándo se llama es la vía
 * determinista del chat, con un mensaje escrito o dictado por la persona:
 * el modelo no tiene acceso a estas funciones.
 *
 * Los husos horarios salen de java.util.TimeZone y no de Intl: en Hermes,
 * un fallo de Intl cierra la app (CRASH-2026-10-10).
 */
class NidoPhoneModule : Module() {
  private val ctx: Context?
    get() = appContext.reactContext

  private fun start(intent: Intent): Boolean {
    val c = ctx ?: return false
    return try {
      c.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    } catch (_: Exception) {
      false
    }
  }

  override fun definition() = ModuleDefinition {
    Name("NidoPhone")

    Function("zoneOffset") { id: String, at: Double -> PhoneCore.offsetMinutes(id, at.toLong()) }

    Function("format") {
      val c = ctx
      val locale = c?.resources?.configuration?.locales?.get(0) ?: Locale.getDefault()
      mapOf(
        "clock24" to (c?.let { DateFormat.is24HourFormat(it) } ?: true),
        "zone" to TimeZone.getDefault().id,
        "region" to locale.country,
        "decimal" to DecimalFormatSymbols.getInstance(locale).decimalSeparator.toString(),
      )
    }

    Function("status") {
      val c = ctx ?: return@Function null
      val bm = c.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
      val fs = StatFs(Environment.getDataDirectory().path)
      mapOf(
        "battery" to bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY),
        "charging" to bm.isCharging,
        "saver" to (c.getSystemService(Context.POWER_SERVICE) as PowerManager).isPowerSaveMode,
        "chargeMs" to (if (Build.VERSION.SDK_INT >= 28 && bm.isCharging) bm.computeChargeTimeRemaining() else -1L).toDouble(),
        "free" to (fs.availableBlocksLong * fs.blockSizeLong).toDouble(),
        "total" to (fs.blockCountLong * fs.blockSizeLong).toDouble(),
        "brand" to Build.MANUFACTURER,
        "model" to Build.MODEL,
        "android" to Build.VERSION.RELEASE,
      )
    }

    // Las aplicaciones del menú del teléfono, con el nombre que se ve debajo del icono.
    AsyncFunction("apps") {
      val pm = ctx?.packageManager ?: return@AsyncFunction emptyList<Map<String, String>>()
      val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      pm.queryIntentActivities(main, 0)
        .map { mapOf("label" to it.loadLabel(pm).toString(), "id" to it.activityInfo.packageName) }
        .distinctBy { it["id"] }
    }

    AsyncFunction("openApp") { id: String ->
      val intent = ctx?.packageManager?.getLaunchIntentForPackage(id) ?: return@AsyncFunction false
      start(intent)
    }

    AsyncFunction("openCamera") { start(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)) }

    AsyncFunction("openSettings") { which: String ->
      (PhoneCore.SETTINGS[which] ?: emptyList()).any { start(Intent(it)) }
    }

    /** Crea la alarma en el reloj del teléfono, que suena hasta que se apaga (un aviso, no). */
    AsyncFunction("setAlarm") { hour: Int, minute: Int, days: List<Int>, label: String ->
      if (hour !in 0..23 || minute !in 0..59) return@AsyncFunction false
      val intent = Intent(AlarmClock.ACTION_SET_ALARM)
        .putExtra(AlarmClock.EXTRA_HOUR, hour)
        .putExtra(AlarmClock.EXTRA_MINUTES, minute)
        .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
      if (label.isNotBlank()) intent.putExtra(AlarmClock.EXTRA_MESSAGE, label.take(80))
      if (days.isNotEmpty()) intent.putExtra(AlarmClock.EXTRA_DAYS, PhoneCore.alarmDays(days))
      start(intent)
    }

    AsyncFunction("showAlarms") { start(Intent(AlarmClock.ACTION_SHOW_ALARMS)) }

    /** true: hecho; false: este teléfono no tiene linterna o la cámara está en uso. */
    AsyncFunction("torch") { on: Boolean ->
      val cm = ctx?.getSystemService(Context.CAMERA_SERVICE) as? CameraManager ?: return@AsyncFunction false
      try {
        val id = cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }
          ?: return@AsyncFunction false
        cm.setTorchMode(id, on)
        true
      } catch (_: Exception) {
        false
      }
    }

    /** Aplica «up», «down», «max», «mute» o un porcentaje; devuelve cómo quedó (0 a 100), o -1. */
    AsyncFunction("volume") { order: String ->
      val am = ctx?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return@AsyncFunction -1
      try {
        val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        val next = PhoneCore.volumeAfter(am.getStreamVolume(AudioManager.STREAM_MUSIC), max, order)
        am.setStreamVolume(AudioManager.STREAM_MUSIC, next, AudioManager.FLAG_SHOW_UI)
        PhoneCore.percent(am.getStreamVolume(AudioManager.STREAM_MUSIC), max)
      } catch (_: Exception) {
        -1
      }
    }

    /** Pulsa una tecla de reproducción, como la de unos auriculares. Devuelve si suena música después. */
    AsyncFunction("media") { key: String ->
      val am = ctx?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return@AsyncFunction false
      val code = PhoneCore.MEDIA[key] ?: return@AsyncFunction false
      am.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, code))
      am.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, code))
      Thread.sleep(900)
      am.isMusicActive
    }
  }
}
