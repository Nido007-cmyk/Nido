/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.downloadwakelock

import android.content.Context
import android.os.PowerManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * One PARTIAL_WAKE_LOCK (CPU on, screen free to turn off) held while model
 * downloads run. Not reference-counted: acquire while held is a no-op and a
 * single release frees it, so repeated calls can never stack locks. JS
 * (src/services/downloadWakeLock.ts) decides when downloads start and end.
 */
class DownloadWakeLockModule : Module() {
  private var wakeLock: PowerManager.WakeLock? = null

  override fun definition() = ModuleDefinition {
    Name("DownloadWakeLock")

    Function("acquire") {
      acquire()
    }

    Function("release") {
      release()
    }

    // 0.1.55: «NIDO está respondiendo…» mientras la IA escribe (ver
    // AnswerKeepAliveService). Nunca lanza: si Android no lo permite, la
    // respuesta sigue igual, solo sin la protección.
    Function("startAnswering") { title: String, text: String, channelName: String ->
      val context = appContext.reactContext ?: return@Function false
      AnswerKeepAliveService.start(context.applicationContext, title, text, channelName)
    }

    // 0.1.151: «Descargando en NIDO» mientras haya descargas (dataSync).
    Function("startDownloading") { title: String, text: String, channelName: String ->
      val context = appContext.reactContext ?: return@Function false
      DownloadKeepAliveService.start(context.applicationContext, title, text, channelName)
    }

    Function("stopDownloading") {
      val context = appContext.reactContext ?: return@Function Unit
      DownloadKeepAliveService.stop(context.applicationContext)
    }

    Function("stopAnswering") {
      val context = appContext.reactContext ?: return@Function Unit
      AnswerKeepAliveService.stop(context.applicationContext)
    }

    // JS reload or app teardown: nothing on the JS side will release it anymore.
    OnDestroy {
      release()
      appContext.reactContext?.let {
        AnswerKeepAliveService.stop(it.applicationContext)
        DownloadKeepAliveService.stop(it.applicationContext)
      }
    }
  }

  private fun acquire(): Boolean {
    val lock = wakeLock ?: run {
      val context = appContext.reactContext ?: return false
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, TAG).apply { setReferenceCounted(false) }
    }.also { wakeLock = it }
    // Timeout is a backstop only; JS releases it when the download settles.
    // La decisión (adquirir solo si no está sujeto: el lock no es
    // reference-counted) es de WakeLockCore, probada en JVM.
    when (val plan = WakeLockCore.planAcquire(lock.isHeld)) {
      is WakeLockCore.AcquirePlan.Acquire -> lock.acquire(plan.timeoutMs)
      WakeLockCore.AcquirePlan.None -> Unit
    }
    return true
  }

  private fun release() {
    val lock = wakeLock ?: return
    if (WakeLockCore.planRelease(lock.isHeld) == WakeLockCore.ReleasePlan.RELEASE) {
      lock.release()
    }
  }

  companion object {
    const val TAG = WakeLockCore.TAG
    const val MAX_HOLD_MS = WakeLockCore.MAX_HOLD_MS
  }
}
