// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

package expo.modules.nidolaunch

import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import java.io.File
import java.io.IOException

/**
 * Fotos y PDF que otra app comparte con NIDO: se copian a la misma carpeta de
 * la caché que usa el selector de ficheros, para que los borre quien ya borra
 * esas copias (al leerlas y en cada arranque).
 */
internal object SharedFiles {
  private const val MAX_FILES = 12
  /** Lo mismo que cabe por el selector sin llenar un teléfono modesto. */
  private const val MAX_BYTES = 100L * 1024 * 1024
  private const val DIR = "DocumentPicker"
  private val EXTENSIONS = mapOf(
    "application/pdf" to "pdf", "image/jpeg" to "jpg", "image/png" to "png",
    "image/webp" to "webp", "image/heic" to "heic", "image/heif" to "heif",
  )

  fun accepts(type: String?): Boolean =
    type != null && (type.startsWith("image/") || type == "application/pdf" || type == "*/*" || type == "application/*")

  fun copy(context: Context, uris: List<Uri>): Map<String, Any> {
    val done = mutableListOf<Map<String, String>>()
    val dir = File(context.cacheDir, DIR).apply { mkdirs() }
    val stamp = System.currentTimeMillis()
    for ((i, uri) in uris.take(MAX_FILES).withIndex()) {
      // Solo contenido que otra app presta de verdad. Con file:// o con los
      // propios ficheros de NIDO, otra app podría hacerle abrir lo suyo.
      if (uri.scheme != ContentResolver.SCHEME_CONTENT || ownAuthority(uri.authority.orEmpty(), context.packageName)) continue
      val target = File(dir, "compartido-$stamp-$i")
      try {
        val mime = context.contentResolver.getType(uri).orEmpty().lowercase()
        if (mime != "application/pdf" && !mime.startsWith("image/")) continue
        val file = File(dir, "${target.name}.${EXTENSIONS[mime] ?: "jpg"}")
        context.contentResolver.openInputStream(uri).use { input ->
          if (input == null) throw IOException("vacío")
          target.outputStream().use { out ->
            val buffer = ByteArray(64 * 1024)
            var total = 0L
            while (true) {
              val n = input.read(buffer)
              if (n < 0) break
              total += n
              if (total > MAX_BYTES) throw IOException("demasiado grande")
              out.write(buffer, 0, n)
            }
          }
        }
        if (!target.renameTo(file)) throw IOException("no se pudo guardar")
        done += mapOf("uri" to Uri.fromFile(file).toString(), "name" to nameOf(context, uri), "mime" to mime)
      } catch (_: Exception) {
        // La cuenta de los que faltan (failed) se lo dice a la persona.
        target.delete()
      }
    }
    return mapOf("files" to done, "failed" to (uris.size - done.size))
  }

  /**
   * ¿Es de NIDO? Android admite el usuario delante («0@team.nido.app.files») y abre
   * el mismo proveedor: se mira lo que va detrás de la última arroba.
   */
  internal fun ownAuthority(authority: String, own: String): Boolean =
    authority.isBlank() || authority.substringAfterLast('@').trim().startsWith(own, ignoreCase = true)

  private fun nameOf(context: Context, uri: Uri): String = try {
    context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    }.orEmpty().filter { c -> !c.isISOControl() && c != '/' }.take(120)
  } catch (_: Exception) {
    "" // sin nombre se lee igual
  }
}
