/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.bundledassets

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.URI

/**
 * Copia a disco un fichero que viaja dentro del APK. Sin nada de Android, para
 * que se pruebe en la JVM (jvm-check/BundledAssetsCheck.kt).
 */
object BundledAssetsCore {
  private const val CHUNK_BYTES = 1 shl 20

  /**
   * El destino llega como lo da Expo: `file:///data/user/0/...`. `File` no
   * entiende una URI: la tomaba por una ruta relativa y la copia fallaba en
   * todos los teléfonos (probado en una tablet emulada, 2026-12-21). También
   * acepta una ruta normal.
   */
  fun fileOf(dest: String): File {
    if (!dest.startsWith("file:")) return File(dest)
    return try {
      File(URI(dest))
    } catch (_: Exception) {
      // Una URI sin codificar (con espacios o acentos) no pasa por java.net.URI.
      File(dest.removePrefix("file:").replace(Regex("^/{2,}"), "/"))
    }
  }

  /**
   * Escribe en `<destino>.part`, lo asienta en el disco y solo entonces lo
   * pone en su sitio: si el teléfono se apaga a mitad no queda un fichero a
   * medias con el nombre bueno. Devuelve los bytes copiados.
   */
  fun copy(input: InputStream, dest: File): Long {
    val dir = requireNotNull(dest.absoluteFile.parentFile) { "no parent directory" }
    if (!dir.isDirectory && !dir.mkdirs() && !dir.isDirectory) throw IOException("cannot create ${dir.path}")
    val part = File(dir, "${dest.name}.part")
    try {
      FileOutputStream(part).use { out ->
        val buffer = ByteArray(CHUNK_BYTES)
        while (true) {
          val read = input.read(buffer)
          if (read == -1) break
          out.write(buffer, 0, read)
        }
        out.flush()
        out.fd.sync()
      }
      if (dest.exists() && !dest.delete()) throw IOException("cannot replace ${dest.path}")
      if (!part.renameTo(dest)) throw IOException("cannot finalize ${dest.path}")
    } catch (e: Exception) {
      part.delete()
      throw e
    }
    return dest.length()
  }
}
