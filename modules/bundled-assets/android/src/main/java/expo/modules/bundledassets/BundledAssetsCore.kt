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
import java.security.MessageDigest

/**
 * Copia a disco un fichero que viaja dentro del APK, o que llegó por USB
 * (UsbImportModule.kt). Sin nada de Android, para que se pruebe en la JVM
 * (jvm-check/BundledAssetsCheck.kt).
 */
object BundledAssetsCore {
  private const val CHUNK_BYTES = 1 shl 20
  private const val REPORT_EVERY = 8L shl 20

  /** Lo que se copió no es lo que se esperaba. */
  class Mismatch(name: String) : IOException("$name does not match its SHA-256")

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
   *
   * Con [sha256], la huella se calcula mientras se copia y el fichero solo se
   * pone en su sitio si es esa; [onBytes] recibe cuánto va.
   */
  fun copy(input: InputStream, dest: File, sha256: String? = null, onBytes: ((Long) -> Unit)? = null): Long {
    val dir = requireNotNull(dest.absoluteFile.parentFile) { "no parent directory" }
    if (!dir.isDirectory && !dir.mkdirs() && !dir.isDirectory) throw IOException("cannot create ${dir.path}")
    val part = partOf(dest)
    val digest = sha256?.let { MessageDigest.getInstance("SHA-256") }
    var done = 0L
    var told = 0L
    try {
      // DN-5: el `.part` de una copia que murió a mitad (la app cerrada) se
      // va antes de empezar, no se reescribe encima.
      // AN-1 (auditoría 2026-12-29): con java.io y no con java.nio.file, que
      // existe desde Android 8. NIDO se instala desde Android 7, y ahí las
      // guías que vienen con la app no se habrían podido copiar.
      if (!part.delete() && part.exists()) throw IOException("cannot remove ${part.path}")
      FileOutputStream(part).use { out ->
        val buffer = ByteArray(CHUNK_BYTES)
        while (true) {
          val read = input.read(buffer)
          if (read == -1) break
          out.write(buffer, 0, read)
          digest?.update(buffer, 0, read)
          done += read
          if (onBytes != null && done - told >= REPORT_EVERY) {
            told = done
            onBytes(done)
          }
        }
        out.flush()
        out.fd.sync()
      }
      if (digest != null && !digest.digest().joinToString("") { "%02x".format(it) }.equals(sha256, ignoreCase = true)) throw Mismatch(dest.name)
      // DN-5: rename(2) reemplaza el anterior de una vez. Borrarlo antes
      // dejaba un rato sin fichero (y sin nada si el renombrado fallaba).
      // En Android, File.renameTo es rename(2).
      if (!part.renameTo(dest)) throw IOException("cannot finalize ${dest.path}")
    } catch (e: Exception) {
      part.delete()
      throw e
    }
    onBytes?.invoke(done)
    return dest.length()
  }

  /** Un nombre de fichero, y nada más: ni carpetas ni «..». */
  fun plainName(name: String): Boolean = Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,150}").matches(name) && ".." !in name

  /** El `.part` que deja [copy] junto a [dest] mientras copia. */
  fun partOf(dest: File): File = File(requireNotNull(dest.absoluteFile.parentFile) { "no parent directory" }, "${dest.name}.part")

  /** ¿[file] queda dentro de [dir], también después de seguir los enlaces? */
  fun inside(dir: File, file: File): Boolean = file.canonicalPath.startsWith(dir.canonicalPath + File.separator)
}
