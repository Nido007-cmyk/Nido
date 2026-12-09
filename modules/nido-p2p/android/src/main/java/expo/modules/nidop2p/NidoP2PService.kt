/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidop2p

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
import android.os.PowerManager
import androidx.core.app.NotificationCompat

/**
 * NidoP2PService — Foreground Service para el servidor Bluetooth de NIDO.
 *
 * Arquitectura basada en Briar (bramble-android): el servidor RFCOMM y su
 * accept loop viven en un foreground service con notificación persistente,
 * independiente del ciclo de vida de cualquier Activity o del bridge JS.
 *
 * Por qué es necesario:
 * Sin foreground service, Android congela el proceso ~30s después de que la
 * app va a background (o se apaga la pantalla). El kernel sigue aceptando
 * conexiones en el backlog del server socket, pero el hilo `accept()` nunca
 * corre porque el proceso está congelado. El dialer conecta a nivel TCP pero
 * nadie lee el HELLO → timeout de 15s ("el otro lado no respondió como NIDO").
 *
 * Con foreground service, el proceso está exento del freezer y `accept()`
 * siempre responde, aunque la pantalla esté apagada.
 *
 * El servicio se inicia vía `NidoP2PModule.startServer()` y se detiene vía
 * `stopServer()`. Mientras corre, muestra una notificación persistente
 * (requerido por Android para foreground services).
 */
class NidoP2PService : Service() {

  companion object {
    const val CHANNEL_ID = "nido_p2p_service"
    const val NOTIFICATION_ID = 0x1D0
    const val ACTION_START = "team.nido.app.p2p.START"
    const val ACTION_STOP = "team.nido.app.p2p.STOP"

    /**
     * Textos del aviso persistente y de su canal, en el idioma de la app.
     * Los fija JS (setServiceTexts, con i18n) antes de arrancar Mensajes
     * NIDO, igual que el aviso «respondiendo» de download-wake-lock. Los
     * valores por defecto (inglés) solo se ven si nadie los fijó.
     * Auditoría de la 0.1.143: el aviso decía «NIDO P2P activo», fijo en
     * español en los tres idiomas, y el canal se llamaba «NIDO P2P»: un
     * tercer nombre de la función, visible siempre en la barra.
     */
    @Volatile var noticeTitle: String = "NIDO messages"
    @Volatile var noticeText: String = "Ready to receive messages from your contacts"
    @Volatile var channelName: String = "NIDO messages"
    @Volatile var channelDescription: String = "Keeps the NIDO messages service running so your contacts' messages can arrive"

    /** true mientras el servicio está en primer plano (para refrescar el aviso). */
    @Volatile var running: Boolean = false

    /**
     * Guarda los textos y, si el servicio ya corre, vuelve a publicar el
     * aviso con ellos (ACTION_START es idempotente: solo repinta).
     */
    fun setTexts(context: Context, title: String, text: String, channel: String, description: String) {
      noticeTitle = title
      noticeText = text
      channelName = channel
      channelDescription = description
      if (running) start(context)
    }

    /** Tope de cada adquisición del wake lock: la red contra un servicio zombi. */
    const val WAKE_LOCK_TIMEOUT_MS = 10 * 60 * 1000L

    /** Cada cuánto se comprueba si el tope venció (antes de que venza). */
    const val WAKE_LOCK_RENEW_INTERVAL_MS = 8 * 60 * 1000L

    /**
     * Inicia el servicio como foreground. Idempotente: si ya corre, no hace nada.
     */
    fun start(context: Context) {
      val intent = Intent(context, NidoP2PService::class.java).setAction(ACTION_START)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    /**
     * Detiene el servicio.
     */
    fun stop(context: Context) {
      val intent = Intent(context, NidoP2PService::class.java).setAction(ACTION_STOP)
      context.startService(intent)
    }
  }

  private var wakeLock: PowerManager.WakeLock? = null
  private val wakeLockHandler = Handler(Looper.getMainLooper())

  /**
   * Renovación del wake lock (T-15, m-59): cada 8 min, si el tope de
   * 10 min ya venció y el servicio sigue vivo, se re-adquiere con el
   * mismo tope. Antes, el comentario de la adquisición prometía esta
   * renovación y ninguna ruta la hacía: pasados 10 min con la pantalla
   * apagada, el servicio se quedaba sin wake lock. La renovación se ata
   * al ciclo de vida del servicio (se cancela en onDestroy y al parar):
   * un temporizador que sobreviviera al servicio sería el daño
   * contrario, una fuga de batería.
   */
  private val wakeLockRenewal = object : Runnable {
    override fun run() {
      val lock = wakeLock ?: return
      if (!lock.isHeld) {
        try {
          lock.acquire(WAKE_LOCK_TIMEOUT_MS)
        } catch (_: Exception) {
        }
      }
      wakeLockHandler.postDelayed(this, WAKE_LOCK_RENEW_INTERVAL_MS)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    return when (intent?.action) {
      ACTION_STOP -> {
        stopForegroundService()
        START_NOT_STICKY
      }
      ACTION_START -> {
        startForegroundService()
        START_STICKY
      }
      else -> {
        // DIAG-2026-10-07: reinicio del sistema (intent null tras muerte del
        // proceso). El server socket y el accept loop vivían en el
        // NidoP2PManager del módulo (JS-driven) y murieron con el proceso;
        // sin runtime JS no se pueden reconstruir desde aquí, así que NO se
        // publica la notificación "listo para recibir" (mentiría). La app
        // reconstruye todo al abrir la pantalla P2P (startLink).
        stopSelf()
        START_NOT_STICKY
      }
    }
  }

  private fun startForegroundService() {
    // Wake lock parcial: permite que el accept() y el handshake sobrevivan
    // a Doze mientras el servicio está activo (patrón wakefulIoExecutor de Briar).
    // Tope de 10 min por adquisición, con renovación temporizada mientras
    // el servicio siga vivo (ver wakeLockRenewal). Se libera en onDestroy.
    if (wakeLock == null) {
      val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
      wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "NIDO:P2PServer").apply {
        acquire(WAKE_LOCK_TIMEOUT_MS)
      }
    }
    wakeLockHandler.removeCallbacks(wakeLockRenewal)
    wakeLockHandler.postDelayed(wakeLockRenewal, WAKE_LOCK_RENEW_INTERVAL_MS)

    // El canal se (re)crea con el nombre vigente: createNotificationChannel
    // sobre un id existente actualiza su nombre y descripción.
    createNotificationChannel()
    val notification = buildNotification()

    // Android 14+ requiere declarar el tipo de foreground service.
    // CONNECTED_DEVICE es el tipo correcto para Bluetooth.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val serviceType = if (Build.VERSION.SDK_INT >= 30) {
        // API 30+: CONNECTED_DEVICE disponible
        ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
      } else {
        0
      }
      if (serviceType != 0) {
        startForeground(NOTIFICATION_ID, notification, serviceType)
      } else {
        @Suppress("DEPRECATION")
        startForeground(NOTIFICATION_ID, notification)
      }
    } else {
      @Suppress("DEPRECATION")
      startForeground(NOTIFICATION_ID, notification)
    }
    running = true

    // El manager del módulo (NidoP2PModule) sigue siendo el dueño del
    // server socket y el accept loop. Este servicio existe únicamente
    // para mantener el proceso vivo (exento del freezer de Android)
    // mientras el servidor está activo. Sin foreground service, Android
    // congela el proceso ~30s después del background y accept() nunca
    // responde aunque el kernel tenga conexiones en el backlog.
  }

  private fun stopForegroundService() {
    running = false
    wakeLockHandler.removeCallbacks(wakeLockRenewal)
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onDestroy() {
    running = false
    wakeLockHandler.removeCallbacks(wakeLockRenewal)
    wakeLock?.let {
      if (it.isHeld) it.release()
    }
    wakeLock = null
    super.onDestroy()
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        CHANNEL_ID,
        channelName,
        NotificationManager.IMPORTANCE_LOW,
      ).apply {
        description = channelDescription
        setShowBadge(false)
      }
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.createNotificationChannel(channel)
    }
  }

  private fun buildNotification(): Notification {
    // Intent para abrir la app al tocar la notificación.
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pendingIntent = launchIntent?.let {
      PendingIntent.getActivity(
        this, 0, it,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }

    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(noticeTitle)
      .setContentText(noticeText)
      // FIX 2026-10-09: ícono propio de NIDO (letra N). Antes usaba
      // android.R.drawable.stat_sys_data_bluetooth que se veía genérico.
      .setSmallIcon(R.drawable.ic_stat_nido)
      .setContentIntent(pendingIntent)
      .setOngoing(true)
      .setShowWhen(false)
      .build()
  }
}
