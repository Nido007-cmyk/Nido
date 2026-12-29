// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

package expo.modules.nidolaunch

import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * NIDO desde fuera de la app (0.1.10):
 *  - "Compartir → NIDO": texto, fotos y PDF (declarado en app.json);
 *  - el texto seleccionado en otra app (ACTION_PROCESS_TEXT);
 *  - NIDO como asistente del teléfono (ACTION_ASSIST);
 *  - el widget de la pantalla de inicio (NidoWidget);
 *  - atajos al mantener pulsado el icono (dinámicos, ShortcutManager);
 *  - el acceso rápido de la barra de ajustes (AskNidoTileService).
 *
 * Todo llega aquí como una "acción pendiente" que la app recoge cuando el
 * chat está visible (después del bloqueo/bóveda). Lo compartido es contenido
 * NO confiable: la app solo lo pone en el campo de texto o pregunta qué hacer
 * con ello, nunca lo envía sola. Nada de esto toca la red.
 */
class NidoLaunchModule : Module() {
  companion object {
    const val EXTRA_ACTION = "nido_action"
    /** Lo que se puede poner de atajo del icono. */
    private val SHORTCUTS = setOf("new_chat", "p2p")
    private val ALLOWED = SHORTCUTS + setOf("paper", "emergency")
    /** Abre el micrófono: solo si lo pide el propio NIDO (ver VoiceEntry). */
    private const val VOICE = "voice"
    private const val VOICE_ENTRY = ".VoiceEntry"
    private const val MAX_SHARED_CHARS = 4000

    @Volatile
    private var pending: Map<String, String>? = null

    /** Lo compartido, sin copiar todavía: se copia al recogerlo, fuera del hilo de la pantalla. */
    @Volatile
    private var pendingFiles: List<Uri> = emptyList()

    /**
     * Lee la intención y la marca como consumida (así un giro de pantalla o
     * una recreación de la actividad no la entrega dos veces).
     */
    fun capture(intent: Intent?, context: Context?): Boolean {
      if (intent == null) return false
      // Reabierta desde Recientes con el proceso ya muerto, Android entrega otra
      // vez la intención original: lo compartido ayer volvía a entrar hoy.
      if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return false
      val action = intent.action
      if (action == Intent.ACTION_SEND || action == Intent.ACTION_SEND_MULTIPLE) {
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.takeCodePoints(MAX_SHARED_CHARS)?.trim()
        val files = if (SharedFiles.accepts(intent.type)) sharedUris(intent) else emptyList()
        intent.action = Intent.ACTION_MAIN
        intent.removeExtra(Intent.EXTRA_TEXT)
        intent.removeExtra(Intent.EXTRA_STREAM)
        if (files.isNotEmpty()) {
          pendingFiles = files
          pending = mapOf("action" to "files")
          return true
        }
        if (text.isNullOrEmpty()) return false
        pending = mapOf("action" to "share", "text" to text)
        return true
      }
      if (action == Intent.ACTION_PROCESS_TEXT) {
        val text = intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString()?.takeCodePoints(MAX_SHARED_CHARS)?.trim()
        intent.action = Intent.ACTION_MAIN
        intent.removeExtra(Intent.EXTRA_PROCESS_TEXT)
        if (text.isNullOrEmpty()) return false
        pending = mapOf("action" to "selection", "text" to text)
        return true
      }
      if (action == Intent.ACTION_ASSIST) {
        intent.action = Intent.ACTION_MAIN
        // Cualquier app puede mandar esta intención. Solo se escucha si la
        // persona puso a NIDO de asistente; si no, se abre un chat y ya.
        pending = mapOf("action" to if (context != null && Assistant.isNido(context) == true) VOICE else "new_chat")
        return true
      }
      val own = intent.getStringExtra(EXTRA_ACTION) ?: return false
      intent.removeExtra(EXTRA_ACTION)
      val fromNido = intent.component?.className?.endsWith(VOICE_ENTRY) == true
      if (own !in ALLOWED && !(own == VOICE && fromNido)) return false
      pending = mapOf("action" to own)
      return true
    }

    @Suppress("DEPRECATION")
    private fun sharedUris(intent: Intent): List<Uri> = try {
      if (intent.action == Intent.ACTION_SEND_MULTIPLE) {
        intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty().filterNotNull()
      } else {
        listOfNotNull(intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
      }
    } catch (_: RuntimeException) {
      // Un paquete de otra app que no se puede leer: es como si no trajera nada.
      emptyList()
    }

    fun launchIntent(context: Context, action: String): Intent? =
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
        // Los atajos exigen una acción explícita.
        this.action = Intent.ACTION_VIEW
        putExtra(EXTRA_ACTION, action)
        // Por una puerta que solo NIDO puede abrir (exported=false): así ninguna
        // otra app enciende el micrófono de NIDO.
        if (action == VOICE) component = ComponentName(context.packageName, "expo.modules.nidolaunch$VOICE_ENTRY")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      }
  }

  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("React context no disponible")

  override fun definition() = ModuleDefinition {
    Name("NidoLaunch")
    Events("onLaunchAction")

    OnNewIntent { intent ->
      if (capture(intent, appContext.reactContext)) sendEvent("onLaunchAction", mapOf<String, Any>())
    }

    /** Devuelve y borra la acción pendiente (null si no hay). */
    Function("getPendingAction") {
      if (pending == null) capture(appContext.currentActivity?.intent, appContext.reactContext)
      val p = pending
      pending = null
      p
    }

    /**
     * La emergencia no espera al desbloqueo: si es lo pendiente, la recoge y
     * dice true. Lo demás se queda para el chat.
     */
    Function("takeEmergency") {
      if (pending == null) capture(appContext.currentActivity?.intent, appContext.reactContext)
      val yes = pending?.get("action") == "emergency"
      if (yes) pending = null
      yes
    }

    /** Copia lo compartido a la caché de NIDO y lo suelta. {files: [{uri, name, mime}], failed}. */
    AsyncFunction("takeSharedFiles") {
      val uris = pendingFiles
      pendingFiles = emptyList()
      SharedFiles.copy(context, uris)
    }

    /** ¿Es NIDO el asistente del teléfono? null: Android no deja saberlo. */
    Function("isAssistant") { Assistant.isNido(context) }

    /** Abre la pantalla de Android donde se elige el asistente. */
    Function("openAssistantSettings") {
      val activity = appContext.currentActivity ?: throw NoActivityException()
      if (!Assistant.SCREENS.any { screen ->
          try {
            activity.startActivity(Intent(screen))
            true
          } catch (_: ActivityNotFoundException) {
            false
          }
        }) throw NoAssistantScreenException()
    }

    /** ¿Deja esta pantalla de inicio que una app ofrezca su widget? */
    Function("canPinWidget") { NidoWidget.canPin(context) }

    /** Le pide a la pantalla de inicio que ofrezca el widget. false: no quiso. */
    Function("pinWidget") { NidoWidget.pin(context) }

    /**
     * Cierra NIDO del todo y lo abre como recién tocado el icono, tras borrar
     * todo o restaurar un respaldo: nada de lo de antes sigue en memoria. Si se
     * pudo, este proceso acaba aquí; si no, devuelve false.
     */
    Function("restart") {
      val launcher = context.packageManager.getLaunchIntentForPackage(context.packageName)?.component
      if (launcher == null) {
        false
      } else {
        context.startActivity(Intent.makeRestartActivityTask(launcher).setPackage(context.packageName))
        // exit y no killProcess: Android lo apunta como salida propia, no como caída.
        Runtime.getRuntime().exit(0)
        true
      }
    }

    /** Atajos del icono, con los textos ya traducidos por la app. */
    Function("setShortcuts") { items: List<Map<String, String>> ->
      try {
        val icon = IconCompat.createWithResource(context, context.applicationInfo.icon)
        val shortcuts = items.mapNotNull { item ->
          val id = item["id"] ?: return@mapNotNull null
          val label = item["label"] ?: return@mapNotNull null
          if (id !in SHORTCUTS) return@mapNotNull null
          val intent = launchIntent(context, id) ?: return@mapNotNull null
          ShortcutInfoCompat.Builder(context, id)
            .setShortLabel(label.takeCodePoints(25))
            .setLongLabel(label.takeCodePoints(45))
            .setIcon(icon)
            .setIntent(intent)
            .build()
        }
        ShortcutManagerCompat.setDynamicShortcuts(context, shortcuts)
        true
      } catch (_: Exception) {
        false
      }
    }
  }
}

private class NoActivityException : CodedException("NO_ACTIVITY", "NIDO no está en pantalla", null)
private class NoAssistantScreenException : CodedException("NO_SCREEN", "Este teléfono no tiene pantalla para elegir asistente", null)

/**
 * I-13: corta por PUNTOS DE CÓDIGO, no por unidades UTF-16:
 * `take(n)` podía partir un emoji y dejar un sustituto suelto
 * en la etiqueta del atajo o en el texto compartido.
 */
private fun String.takeCodePoints(n: Int): String {
  if (codePointCount(0, length) <= n) return this
  return substring(0, offsetByCodePoints(0, n))
}
