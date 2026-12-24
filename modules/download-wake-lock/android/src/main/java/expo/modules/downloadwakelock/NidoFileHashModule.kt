/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.downloadwakelock

import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel

/**
 * La huella SHA-256 de un fichero, fuera del hilo de JavaScript y de la cola
 * común de los módulos: comprobar un modelo de 4 GB no retrasa a nadie.
 */
class NidoFileHashModule : Module() {
  private companion object {
    const val EVENT_PROGRESS = "onHashProgress"
    const val PROGRESS_EVERY_MS = 150L
  }

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val cancelled = ConcurrentHashMap.newKeySet<String>()

  override fun definition() = ModuleDefinition {
    Name("NidoFileHash")

    Events(EVENT_PROGRESS)

    /** El digest en hexadecimal; "" si se canceló con cancel(id). */
    AsyncFunction("sha256") { id: String, uri: String ->
      var lastAt = 0L
      try {
        FileHashCore.sha256Hex(fileOf(uri), { cancelled.contains(id) }) { done, total ->
          val now = System.nanoTime() / 1_000_000L
          if (now - lastAt >= PROGRESS_EVERY_MS || done == total) {
            lastAt = now
            sendEvent(EVENT_PROGRESS, mapOf("id" to id, "done" to done.toDouble(), "total" to total.toDouble()))
          }
        }
      } catch (e: FileHashCore.Cancelled) {
        ""
      } finally {
        cancelled.remove(id)
      }
    }.runOnQueue(scope)

    /** DN-1: recorta el fichero a [size] bytes; devuelve el tamaño final. */
    AsyncFunction("truncate") { uri: String, size: Double ->
      FileHashCore.truncateTo(fileOf(uri), size.toLong()).toDouble()
    }.runOnQueue(scope)

    Function("cancel") { id: String ->
      cancelled.add(id)
      true
    }

    OnDestroy {
      scope.cancel()
    }
  }

  /** Acepta `file://…` (con sus %20) y una ruta tal cual. */
  private fun fileOf(uri: String): File =
    if (uri.startsWith("file:")) File(requireNotNull(Uri.parse(uri).path) { "bad uri" }) else File(uri)
}
