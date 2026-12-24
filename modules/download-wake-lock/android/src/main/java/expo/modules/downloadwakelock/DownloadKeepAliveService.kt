/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.downloadwakelock

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper

/**
 * DownloadKeepAliveService — 0.1.151 (pasada del dueño en la Tab A9+): «si
 * se cierra el app se corta». Al salir de NIDO durante la descarga de un
 * mapa, Android congelaba o cerraba la app y la descarga se paraba.
 *
 * Mientras haya al menos una descarga (mapa, modelo o pack), este servicio en
 * primer plano de tipo dataSync (el que Android reserva para transferir
 * datos) mantiene viva la app con la notificación «Descargando en NIDO».
 * Mismo esquema que AnswerKeepAliveService: órdenes START y STOP por Intent.
 *
 * Propio de NIDO:
 *  - Si Android no deja arrancarlo (la app ya en segundo plano), se ignora:
 *    la descarga sigue como antes y, si se corta, reanuda desde los bytes
 *    guardados al volver.
 *  - Tope de [MAX_ALIVE_MS] y onTimeout de Android 15: cuando el sistema
 *    agota el tiempo de dataSync, el servicio se para enseguida en vez de
 *    dejar que Android cierre la app.
 *  - Un reinicio del sistema (Intent nulo) no lo resucita: sin el motor de JS
 *    no hay descarga que proteger.
 */
class DownloadKeepAliveService : Service() {

  companion object {
    const val CHANNEL_ID = WakeLockCore.DOWNLOAD_CHANNEL_ID
    const val NOTIFICATION_ID = WakeLockCore.DOWNLOAD_NOTIFICATION_ID
    const val ACTION_START = "team.nido.app.download.START"
    const val ACTION_STOP = "team.nido.app.download.STOP"
    const val EXTRA_TITLE = "title"
    const val EXTRA_TEXT = "text"
    const val EXTRA_CHANNEL = "channel"
    /** El mismo tope que el wake lock de descargas (6 h). */
    const val MAX_ALIVE_MS = WakeLockCore.DOWNLOAD_MAX_ALIVE_MS

    fun start(context: Context, title: String, text: String, channelName: String): Boolean {
      val intent = Intent(context, DownloadKeepAliveService::class.java)
        .setAction(ACTION_START)
        .putExtra(EXTRA_TITLE, title)
        .putExtra(EXTRA_TEXT, text)
        .putExtra(EXTRA_CHANNEL, channelName)
      return runCatching {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent)
        else context.startService(intent)
        true
      }.getOrDefault(false)
    }

    fun stop(context: Context) {
      val intent = Intent(context, DownloadKeepAliveService::class.java).setAction(ACTION_STOP)
      runCatching { context.startService(intent) }
        .onFailure { runCatching { context.stopService(Intent(context, DownloadKeepAliveService::class.java)) } }
    }
  }

  private val handler = Handler(Looper.getMainLooper())
  private val safetyStop = Runnable { finish(lastStartId, force = true) }

  /** El último arranque entregado; el tope de seguridad para con él. */
  @Volatile private var lastStartId = 0

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    lastStartId = startId
    when (intent?.action) {
      ACTION_START -> {
        goForeground(
          intent.getStringExtra(EXTRA_TITLE) ?: "NIDO",
          intent.getStringExtra(EXTRA_TEXT) ?: "",
          intent.getStringExtra(EXTRA_CHANNEL) ?: "NIDO",
        )
        handler.removeCallbacks(safetyStop)
        handler.postDelayed(safetyStop, MAX_ALIVE_MS)
      }
      ACTION_STOP -> finish(startId)
      else -> stopSelfResult(startId)
    }
    return START_NOT_STICKY
  }

  /** Android 15+: el tiempo de dataSync se agotó. Hay que parar ya. */
  override fun onTimeout(startId: Int, fgsType: Int) {
    finish(startId, force = true)
  }

  private fun goForeground(title: String, text: String, channelName: String) {
    val notification = buildNotification(title, text, channelName)
    runCatching {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
    }.onFailure { stopSelf() }
  }

  /**
   * 2026-12-24 (tablet emulada, 0.1.159): NIDO se cerró con
   * ForegroundServiceDidNotStartInTimeException en una respuesta larga. Un START pedido
   * justo detrás de un STOP (la búsqueda acaba y empieza la generación) se perdía:
   * stopSelf() sin id paraba el servicio con ese arranque aún pendiente, y Android cierra
   * la app si un startForegroundService() no llega a startForeground(). Con el id, Android
   * solo para si este es el último arranque pedido; si hay uno detrás, el servicio sigue y
   * ese arranque vuelve a ponerlo en primer plano.
   */
  private fun finish(stopStartId: Int, force: Boolean = false) {
    if (!force && !WakeLockCore.mayStop(stopStartId, lastStartId)) return
    handler.removeCallbacks(safetyStop)
    runCatching {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        stopForeground(STOP_FOREGROUND_REMOVE)
      } else {
        @Suppress("DEPRECATION")
        stopForeground(true)
      }
    }
    if (force) stopSelf() else stopSelfResult(stopStartId)
  }

  override fun onDestroy() {
    handler.removeCallbacks(safetyStop)
    super.onDestroy()
  }

  private fun buildNotification(title: String, text: String, channelName: String): Notification {
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(CHANNEL_ID, channelName, NotificationManager.IMPORTANCE_LOW).apply {
        setShowBadge(false)
      }
      (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(channel)
      Notification.Builder(this, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    launchIntent?.let {
      builder.setContentIntent(
        PendingIntent.getActivity(this, 1, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE),
      )
    }
    val icon = resources.getIdentifier("ic_stat_nido", "drawable", packageName).takeIf { it != 0 }
      ?: applicationInfo.icon
    return builder
      .setSmallIcon(icon)
      .setContentTitle(title)
      .setContentText(text)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .build()
  }
}
